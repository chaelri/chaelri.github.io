// Only Charlie and Karla get in. The database rules enforce the same two emails.
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

const OWNERS = ["charliecayno@gmail.com", "kasromantico@gmail.com"];

const asset = (name) => new URL(`./assets/${name}`, import.meta.url).href;
const G = `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.5 13.7 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.9 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-8-6.2C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l8-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.8-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.1 2.3-6.2 0-11.5-4.2-13.4-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>`;

function gate(auth) {
  let el = document.getElementById("signin-gate");
  if (el) return el;
  el = document.createElement("div");
  el.id = "signin-gate";
  el.style.cssText = "position:fixed;inset:0;z-index:200;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;background:#0F1012;color:#F2EFEA;font:400 15px/1.4 Inter,system-ui,sans-serif;text-align:center";
  const face = (name, extra) => `<img src="${asset(name)}" alt="" style="width:88px;height:88px;border-radius:50%;object-fit:cover;border:3px solid #0F1012;${extra}">`;
  el.innerHTML = `<div style="display:flex;margin-bottom:24px">${face("avatar-charlie.jpg", "")}${face("avatar-karla.jpg", "margin-left:-16px")}</div>
    <h1 style="font-size:38px;font-weight:800;line-height:1;margin:0 0 8px">Money</h1>
    <p id="signin-msg" role="status" style="margin:0 0 32px;max-width:272px;min-height:42px;text-wrap:balance"></p>
    <button type="button" style="display:flex;align-items:center;gap:12px;height:56px;padding:0 24px;border:0;border-radius:13px;background:#F2EFEA;color:#0F1012;font:700 15px Inter,system-ui,sans-serif;cursor:pointer">${G}<span>Sign in with Google</span></button>`;
  say(el, "Sign in to see our money.");
  el.querySelector("button").onclick = () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    say(el, "Waiting for Google...");
    signInWithPopup(auth, provider).catch((e) => {
      console.error(e);
      say(el, "Sign-in did not finish. Please try again.", true);
    });
  };
  document.body.appendChild(el);
  return el;
}

function say(el, text, warn) {
  const msg = el.querySelector("#signin-msg");
  msg.textContent = text;
  msg.style.color = warn ? "#FFB938" : "#F2EFEA";
}

export function requireOwner(app, start) {
  const auth = getAuth(app);
  let started = false;
  onAuthStateChanged(auth, (user) => {
    if (user && user.emailVerified && OWNERS.includes(user.email)) {
      document.getElementById("signin-gate")?.remove();
      if (!started) { started = true; start(); }
      return;
    }
    const el = gate(auth);
    // A guest session (no email) left by another app on this site is just "not signed in".
    if (user?.email) {
      say(el, `${user.email} can't open this. Use Charlie's or Karla's account.`, true);
      signOut(auth);
    }
  });
}
