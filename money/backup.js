// Second copy of the money data, kept on every device that opens the app.
const KEY = "money.backup.v1";
const KEEP_DAYS = 30;

function days() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
}

function hasData(d) {
  const list = (v) => Object.values(v || {}).length;
  return !!d && (list(d.accounts) > 0 || ["charlie", "karla"].some((w) => list(d.items?.[w]?.income) + list(d.items?.[w]?.expenses) > 0));
}

// One copy per day, newest 30. Empty data never replaces a real copy.
export function keepBackup(data) {
  if (!hasData(data)) return;
  const all = days();
  all[new Date().toLocaleDateString("en-CA")] = { ts: Date.now(), data };
  const names = Object.keys(all).sort().slice(-KEEP_DAYS);
  while (names.length) {
    try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(names.map((n) => [n, all[n]])))); return; }
    catch (e) { names.shift(); } // storage full: drop the oldest day
  }
}

export function latestBackup() {
  const all = days(), day = Object.keys(all).sort().pop();
  return day ? all[day] : null;
}

export async function saveBackupFile() {
  const name = `money-backup-${new Date().toLocaleDateString("en-CA")}.json`;
  const file = new File([JSON.stringify(days(), null, 1)], name, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

navigator.storage?.persist?.();
