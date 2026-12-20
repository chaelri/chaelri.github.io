// Proof for the proxy that Charlie or Karla is the one asking. Shares the sign-in used by the money app.
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { ownerGate } from "./owner-gate.js";

export async function ownerIdToken() {
  const app = getApps()[0] || initializeApp({
    apiKey: "AIzaSyB1HXxCj1074MQG3EidwlVCLL0hu_efia4",
    authDomain: "chaelri-hub-2612.firebaseapp.com",
    projectId: "chaelri-hub-2612",
  });
  const auth = getAuth(app);
  await auth.authStateReady();
  const user = await ownerGate({
    watch: (cb) => onAuthStateChanged(auth, cb),
    google: () => signInWithPopup(auth, new GoogleAuthProvider()),
    signOut: () => signOut(auth),
  }, { title: "Drive upload", line: "Sign in to save into our Drive." });
  return user.getIdToken();
}
