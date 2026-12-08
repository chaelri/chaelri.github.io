// Only Charlie and Karla get in. The database rules enforce the same two emails.
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { ownerGate } from "./owner-gate.js";

export function requireOwner(app, start) {
  const auth = getAuth(app);
  ownerGate({
    watch: (cb) => onAuthStateChanged(auth, cb),
    google: () => {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      return signInWithPopup(auth, provider);
    },
    signOut: () => signOut(auth),
  }).then(() => start());
}
