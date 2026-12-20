// Firebase-backed state persistence for the collaterals studio.
// Replaces shared/state.js's localStorage-only layer with a Firebase RTDB
// path so settings (positions, locks, configs) sync across devices and
// between Charlie + Karla.
//
// Project: chaelri-hub-2612 (same as weddingbar/, autoclicker/, aircon/).
// Path:    /collaterals/<templateId>  → JSON state
// Path:    /collaterals/_global       → reserved for cross-template settings
//
// API mirrors shared/state.js:
//   await fbInit()              one-time on page load
//   await fbGet(templateId)     read latest snapshot
//   await fbSet(templateId, s)  write whole state
//   fbSubscribe(templateId, cb) live updates from other tabs/devices
//
// Auth is anonymous — same project rules as weddingbar where /.read & /.write
// are open. Acceptable risk: collaterals folder is per-template state, easily
// wipe-able if abuse happens.

import { initializeApp } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-app.js";
import {
  getDatabase, ref, get, set, onValue, child,
} from "https://www.gstatic.com/firebasejs/9.6.1/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyB1HXxCj1074MQG3EidwlVCLL0hu_efia4",
  authDomain: "chaelri-hub-2612.firebaseapp.com",
  databaseURL: "https://chaelri-hub-2612-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "chaelri-hub-2612",
  storageBucket: "chaelri-hub-2612.firebasestorage.app",
  messagingSenderId: "368435613492",
  appId: "1:368435613492:web:014bc9781fafedd7c99f61",
  measurementId: "G-1LSTC0N3NJ",
};

let _app = null;
let _db = null;

function ensureInit() {
  if (_db) return _db;
  _app = initializeApp(firebaseConfig);
  _db = getDatabase(_app);
  return _db;
}

// Shared by sibling modules (e.g. firebase-storage.js) so we don't double-init.
export function getFbApp() {
  ensureInit();
  return _app;
}

const ROOT = "collaterals";

export async function fbGet(templateId) {
  const db = ensureInit();
  const snap = await get(child(ref(db), `${ROOT}/${templateId}`));
  return snap.exists() ? snap.val() : null;
}

let _writeTimer = null;
let _pendingWrites = new Map();
export function fbSet(templateId, state) {
  // Debounced batched write: rapid drag updates would otherwise hammer RTDB.
  const db = ensureInit();
  _pendingWrites.set(templateId, state);
  clearTimeout(_writeTimer);
  _writeTimer = setTimeout(async () => {
    const writes = Array.from(_pendingWrites.entries());
    _pendingWrites.clear();
    for (const [id, s] of writes) {
      try {
        await set(ref(db, `${ROOT}/${id}`), s);
      } catch (e) {
        console.warn("fbSet failed for", id, e);
      }
    }
  }, 350);
}

export function fbSubscribe(templateId, cb) {
  const db = ensureInit();
  return onValue(ref(db, `${ROOT}/${templateId}`), (snap) => {
    if (snap.exists()) cb(snap.val());
  });
}

// Asset-URL index: maps an asset key (e.g. "name-cards:bg") to its Firebase
// Storage download URL so any device can fetch the same uploaded image.
// Path: /collaterals/_assets/<key> → { url, path, savedAt }
export async function fbAssetGet(key) {
  const db = ensureInit();
  const safe = key.replace(/[.#$/\[\]]/g, "_");
  const snap = await get(child(ref(db), `${ROOT}/_assets/${safe}`));
  return snap.exists() ? snap.val() : null;
}

export async function fbAssetSet(key, meta) {
  const db = ensureInit();
  const safe = key.replace(/[.#$/\[\]]/g, "_");
  await set(ref(db, `${ROOT}/_assets/${safe}`), meta);
}

export async function fbAssetClear(key) {
  const db = ensureInit();
  const safe = key.replace(/[.#$/\[\]]/g, "_");
  await set(ref(db, `${ROOT}/_assets/${safe}`), null);
}
