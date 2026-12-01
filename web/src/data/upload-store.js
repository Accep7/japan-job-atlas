// Keeps the last uploaded CSV and the saved value choices in this browser (IndexedDB), so they survive reloads.
// Nothing is sent anywhere. Every call fails soft: without IndexedDB (private mode,
// blocked storage) uploads still work for the current tab, they just aren't kept.

const DB_NAME = 'japan-job-atlas';
const STORE = 'uploads';
const KEY = 'current';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore(mode, action) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Save the upload: { text, name, subject, savedAt }. Returns true when it was stored. */
export async function saveUpload(upload) {
  try {
    await withStore('readwrite', (store) => store.put(upload, KEY));
    return true;
  } catch {
    return false;
  }
}

/** The saved upload, or null. */
export async function loadUpload() {
  try {
    return (await withStore('readonly', (store) => store.get(KEY))) || null;
  } catch {
    return null;
  }
}

/** Remove the saved upload. Returns true when storage was reachable. */
export async function clearUpload() {
  try {
    await withStore('readwrite', (store) => store.delete(KEY));
    return true;
  } catch {
    return false;
  }
}

// Saved value choices from the review screen: [{ column, original, mapped }], shared by every upload.
const MAPPINGS_KEY = 'mappings';

export async function loadMappings() {
  try {
    return (await withStore('readonly', (store) => store.get(MAPPINGS_KEY))) || [];
  } catch {
    return [];
  }
}

export async function saveMappings(entries) {
  try {
    await withStore('readwrite', (store) => store.put(entries, MAPPINGS_KEY));
    return true;
  } catch {
    return false;
  }
}

export async function clearMappings() {
  try {
    await withStore('readwrite', (store) => store.delete(MAPPINGS_KEY));
    return true;
  } catch {
    return false;
  }
}
