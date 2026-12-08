// One sign-in screen for every locked app. No Firebase import here: each app passes in its own SDK calls,
// so it works with any SDK version. The database rules are what actually enforce access.
const asset = (name) => new URL(`./assets/${name}`, import.meta.url).href;
const G = `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.5 13.7 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.9 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-8-6.2C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l8-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.8-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.1 2.3-6.2 0-11.5-4.2-13.4-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>`;

export const OWNERS = ["charliecayno@gmail.com", "kasromantico@gmail.com"];
const FONT = "Inter,system-ui,sans-serif";

// sdk: { watch(cb), google(), signOut(), password?(email, pass) }
// Resolves with the user once an allowed account is signed in.
export function ownerGate(sdk, { title = "Money", line = "Sign in to see our money.", allow = OWNERS, skippable = false } = {}) {
  let el = null, root = null, skipped = false;
  const say = (text, warn) => {
    const msg = root.querySelector("[role=status]");
    msg.textContent = text;
    msg.style.color = warn ? "#FFB938" : "#F2EFEA";
  };
  const attempt = (run) => {
    say("Signing in...");
    run().catch((e) => { console.error(e); say("Sign-in did not finish. Please try again.", true); });
  };
  const link = "background:none;border:0;color:#F2EFEA;text-decoration:underline;font:400 15px " + FONT + ";height:44px;margin-top:8px;cursor:pointer";
  const field = "width:100%;height:48px;padding:0 16px;margin-bottom:8px;border-radius:13px;border:1px solid #6B6E76;background:#17181B;color:#F2EFEA;font:400 16px " + FONT;
  function build() {
    el = document.createElement("div");
    el.id = "signin-gate";
    // A shadow root keeps each app's own button and heading styles out of this screen.
    root = el.attachShadow({ mode: "open" });
    const box = document.createElement("div");
    el.style.cssText = "all:initial;position:fixed;inset:0;z-index:100000";
    box.style.cssText = "box-sizing:border-box;height:100%;inset:0;z-index:100000;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:max(24px,env(safe-area-inset-top)) max(24px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(24px,env(safe-area-inset-left));overflow:auto;background:#0F1012;color:#F2EFEA;text-align:center;font:400 15px/1.4 " + FONT;
    const face = (name, extra) => `<img src="${asset(name)}" alt="" style="width:88px;height:88px;border-radius:50%;object-fit:cover;border:3px solid #0F1012;${extra}">`;
    box.innerHTML = `<style>*{box-sizing:border-box;flex-shrink:0}[hidden]{display:none!important}</style><div style="display:flex;margin-bottom:24px">${allow === OWNERS ? face("avatar-charlie.jpg", "") + face("avatar-karla.jpg", "margin-left:-16px") : ""}</div>
      <h1 style="font:800 38px/1 ${FONT};color:#F2EFEA;margin:0 0 8px">${title}</h1>
      <p role="status" style="margin:0 0 32px;max-width:272px;min-height:42px;text-wrap:balance"></p>
      <button type="button" data-google style="display:flex;align-items:center;gap:12px;height:56px;padding:0 24px;border:0;border-radius:13px;background:#F2EFEA;color:#0F1012;font:700 15px ${FONT};cursor:pointer">${G}<span>Sign in with Google</span></button>
      ${sdk.password ? `<button type="button" data-pw style="${link}">Use email and password</button>
      <form hidden style="width:100%;max-width:272px;margin-top:8px">
        <input name="email" type="email" placeholder="Email" autocomplete="username" required style="${field}">
        <input name="pass" type="password" placeholder="Password" autocomplete="current-password" required style="${field}">
        <button style="height:48px;padding:0 24px;border:0;border-radius:13px;background:#F2EFEA;color:#0F1012;font:700 15px ${FONT}">Sign in</button>
      </form>` : ""}
      ${skippable ? `<button type="button" data-skip style="${link}">Not now</button>` : ""}`;
    root.appendChild(box);
    root.querySelector("[data-google]").onclick = () => attempt(sdk.google);
    const pw = root.querySelector("[data-pw]"), form = root.querySelector("form");
    if (pw) {
      pw.onclick = () => { form.hidden = false; pw.hidden = true; };
      form.onsubmit = (e) => { e.preventDefault(); attempt(() => sdk.password(form.email.value.trim(), form.pass.value)); };
    }
    const skip = root.querySelector("[data-skip]");
    if (skip) skip.onclick = () => { skipped = true; el.remove(); };
    document.body.appendChild(el);
    say(line);
  }
  return new Promise((resolve) => {
    let done = false;
    sdk.watch((user) => {
      if (done) return;
      if (user && user.emailVerified && allow.includes(user.email)) {
        done = true;
        el?.remove();
        resolve(user);
        return;
      }
      if (skipped) return;
      if (!el) build();
      // A guest session (no email) left by another app on this site is just "not signed in".
      if (user?.email) {
        say(`${user.email} can't open this. Use an allowed account.`, true);
        sdk.signOut();
      }
    });
  });
}
