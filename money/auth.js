// Only Charlie and Karla get in. The database rules enforce the same two emails.
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

const OWNERS = ["charliecayno@gmail.com", "kasromantico@gmail.com"];

function gate(auth) {
  let el = document.getElementById("signin-gate");
  if (el) return el;
  el = document.createElement("div");
  el.id = "signin-gate";
  el.style.cssText = "position:fixed;inset:0;z-index:200;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:#0F1012;color:#F2EFEA;font:400 15px/1.4 Inter,system-ui,sans-serif;text-align:center";
  el.innerHTML = `<h1 style="font-size:38px;font-weight:800;line-height:1;margin:0">Money</h1>
    <p id="signin-msg" style="margin:0 0 8px">For Charlie and Karla only.</p>
    <button type="button" style="height:48px;padding:0 24px;border:0;border-radius:13px;background:#3DD9F0;color:#0F1012;font:700 15px Inter,system-ui,sans-serif">Sign in with Google</button>`;
  el.querySelector("button").onclick = () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    signInWithPopup(auth, provider).catch((e) => {
      console.error(e);
      el.querySelector("#signin-msg").textContent = "Sign-in did not finish. Try again.";
    });
  };
  document.body.appendChild(el);
  return el;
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
    if (user) {
      el.querySelector("#signin-msg").textContent = `${user.email} has no access.`;
      signOut(auth);
    }
  });
}
