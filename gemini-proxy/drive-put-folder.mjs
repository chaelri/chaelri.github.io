#!/usr/bin/env node
// Upload every file of a local folder to a Drive folder, on its own (nothing waits for it).
//   node drive-put-folder.mjs <localFolder> <driveFolderId> [label]
// Safe to run again: a file already on Drive with the same size and checksum is skipped.
// It only reads the local folder. Progress: ~/Library/Application Support/Comet/handoffs/<id>.json
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { open, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";

const [, , dir, folder, label = `Uploading ${basename(dir || "")}`] = process.argv;
if (!dir || !folder) { console.error("usage: drive-put-folder.mjs <localFolder> <driveFolderId> [label]"); process.exit(1); }
const HERE = new URL(".", import.meta.url).pathname, API = "https://www.googleapis.com";
const jobs = join(homedir(), "Library/Application Support/Comet/handoffs");
mkdirSync(jobs, { recursive: true });
const id = `upload-${basename(dir)}`.replace(/[^\w-]/g, "_"), file = join(jobs, `${id}.json`);
const job = { id, kind: "upload", label, to: "Google Drive", pid: process.pid, state: "running", started: Date.now(), doing: "Getting ready", done: 0, total: 0, sent: 0, bps: 0, files: [] };
const save = () => { job.updated = Date.now(); writeFileSync(file + ".tmp", JSON.stringify(job)); renameSync(file + ".tmp", file); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let tok = "", till = 0;
async function token() {
  if (Date.now() < till) return tok;
  const c = JSON.parse(readFileSync(`${HERE}.drive-client.json`, "utf8")), k = c.installed || c.web || c;
  const { refresh_token } = JSON.parse(readFileSync(`${HERE}.drive-creds.json`, "utf8"));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: k.client_id, client_secret: k.client_secret, refresh_token, grant_type: "refresh_token" }) });
  if (!r.ok) throw new Error(`sign-in failed: ${r.status}`);
  const j = await r.json(); tok = j.access_token; till = Date.now() + (j.expires_in - 300) * 1000; return tok;
}
const head = async () => ({ Authorization: `Bearer ${await token()}`, "x-goog-user-project": "gen-lang-client-0614956024" });
async function get(path) {
  for (let i = 0; ; i++) {
    const r = await fetch(API + path, { headers: await head() }).catch((e) => ({ ok: false, status: e.message }));
    if (r.ok) return r.json();
    if (i > 5) throw new Error(`Drive said ${r.status}`);
    await sleep(2000 * 2 ** i);
  }
}
async function onDrive() {
  const q = encodeURIComponent(`'${folder}' in parents and trashed=false`);
  return (await get(`/drive/v3/files?q=${q}&fields=files(id,name,size,md5Checksum)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true`)).files;
}
async function md5(path) {
  const h = createHash("md5"), fh = await open(path, "r");
  for await (const c of fh.createReadStream({ highWaterMark: 4 << 20 })) h.update(c);
  return h.digest("hex");
}

const marks = [];
function moved() {
  job.done = job.files.reduce((n, f) => n + f.done, 0);
  const now = Date.now(); marks.push([now, job.sent]);
  while (marks.length > 2 && now - marks[0][0] > 60000) marks.shift();
  const [t, b] = marks[0]; if (now - t > 1000) job.bps = Math.round(((job.sent - b) / (now - t)) * 1000);
  save();
}
async function put(f) {
  const r = await fetch(`${API}/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,md5Checksum`, {
    method: "POST", headers: { ...(await head()), "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Length": String(f.size) },
    body: JSON.stringify({ name: f.name, parents: [folder] }) });
  if (!r.ok) throw new Error(`start failed: ${r.status} ${(await r.text()).slice(0, 200)}`);
  const to = r.headers.get("location"), h = createHash("md5"), buf = Buffer.allocUnsafe(64 << 20), fh = await open(join(dir, f.name), "r");
  let hashed = 0, off = 0, bad = 0;
  try {
    for (;;) {
      const { bytesRead: n } = await fh.read(buf, 0, Math.min(buf.length, f.size - off), off), part = buf.subarray(0, n);
      if (!n && f.size) throw new Error("the card could not be read");
      if (off + n > hashed) { h.update(part.subarray(hashed - off)); hashed = off + n; }
      const a = await fetch(to, { method: "PUT", headers: { "Content-Range": f.size ? `bytes ${off}-${off + n - 1}/${f.size}` : "bytes */0" }, body: part }).catch((e) => ({ status: 0, why: e.message }));
      if (a.status === 200 || a.status === 201) {
        f.done = f.size; job.sent += n; moved();
        const j = await a.json().catch(() => onDrive().then((l) => l.find((d) => d.name === f.name && +d.size === f.size) || {}));
        if (j.md5Checksum && j.md5Checksum !== h.digest("hex")) throw new Error("the copy on Drive does not match");
        return;
      }
      if (a.status === 308) {
        a.arrayBuffer().catch(() => {});   // the reply is often cut off after its header; the header is all that counts
        const m = /-(\d+)$/.exec(a.headers.get("range") || ""), has = m ? +m[1] + 1 : 0;   // what Drive really kept
        if (has <= off) { if (++bad > 8) throw new Error("Drive kept nothing of it"); await sleep(1000 * bad); } else { bad = 0; job.sent += has - off; }
        off = Math.min(has, hashed); f.done = off; moved(); continue;
      }
      if (a.status >= 400 && a.status < 500 && a.status !== 429 && a.status !== 408) throw new Error(`Drive refused: ${a.status}`);
      if (++bad > 8) throw new Error(`the connection kept dropping (${a.status || a.why})`);
      await sleep(Math.min(60000, 1000 * 2 ** bad));
      // ask Drive how much of the file it really has, and go on from there
      const s = await fetch(to, { method: "PUT", headers: { "Content-Range": `bytes */${f.size}` } }).catch(() => null);
      if (s?.status === 308) { const m = /-(\d+)$/.exec(s.headers.get("range") || ""); const has = m ? +m[1] + 1 : 0; if (has <= hashed) off = has; }
      else if (s?.status === 200 || s?.status === 201) { f.done = f.size; moved(); return; }
    }
  } finally { await fh.close(); }
}

const stop = (state, error) => { job.state = state; job.bps = 0; if (error) job.error = error; job.ended = Date.now(); save(); };
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => { stop("stopped"); process.exit(0); });
try {
  for (const name of (await readdir(dir)).filter((n) => !n.startsWith(".")).sort()) {
    const s = await stat(join(dir, name)); if (s.isFile()) job.files.push({ name, size: s.size, done: 0, state: "waiting" });
  }
  job.total = job.files.reduce((n, f) => n + f.size, 0); save();
  const have = await onDrive(), { storageQuota: q } = await get("/drive/v3/about?fields=storageQuota");
  const need = job.files.filter((f) => !have.some((h) => h.name === f.name && +h.size === f.size)).reduce((n, f) => n + f.size, 0);
  console.log(`to send: ${(need / 1e9).toFixed(1)} GB, free on Drive: ${q.limit ? ((q.limit - q.usage) / 1e9).toFixed(1) + " GB" : "unlimited"}`);
  if (q.limit && q.limit - q.usage < need) throw new Error(`Drive is short by ${((need - (q.limit - q.usage)) / 1e9).toFixed(1)} GB`);
  for (const f of job.files) {
    const same = have.filter((h) => h.name === f.name && +h.size === f.size);
    if (same.length) {
      job.doing = `Checking ${f.name}`; f.state = "checking"; save();
      const sum = await md5(join(dir, f.name));
      if (same.some((h) => h.md5Checksum === sum)) { f.done = f.size; f.state = "done"; moved(); console.log("already there", f.name); continue; }
    }
    job.doing = `Uploading ${f.name}`; f.state = "sending"; save();
    for (let i = 1; ; i++) try { await put(f); break; } catch (e) { console.log(f.name, e.message); f.done = 0; if (i === 3) throw new Error(`${f.name}: ${e.message}`); await sleep(5000 * i); }
    f.state = "done"; moved(); console.log("uploaded", f.name);
  }
  job.doing = "All files are on Drive and match"; stop("done"); console.log("ALL DONE, every checksum matches");
} catch (e) { job.doing = "Stopped by a problem"; stop("failed", e.message); console.error("✗", e.message); process.exit(1); }
