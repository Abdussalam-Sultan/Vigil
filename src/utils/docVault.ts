const DB_NAME = 'vigil_doc_vault';
const DB_VERSION = 1;
const STORE_NAME = 'files';

interface StoredVaultEntry {
  id: string;
  blob: Blob;
  filename: string;
  mimeType: string;
  savedAt: number;
}

function openVault(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveDocBlob(
  docId: string,
  blob: Blob,
  filename: string,
  mimeType: string
): Promise<boolean> {
  const db = await openVault();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const entry: StoredVaultEntry = {
        id: docId,
        blob,
        filename,
        mimeType: mimeType || blob.type || 'application/octet-stream',
        savedAt: Date.now(),
      };
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function getDocBlob(
  docId: string
): Promise<{ blob: Blob; filename: string; mimeType: string } | null> {
  const db = await openVault();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(docId);
      req.onsuccess = () => {
        db.close();
        const entry = req.result as StoredVaultEntry | undefined;
        if (!entry?.blob) {
          resolve(null);
          return;
        }
        resolve({
          blob: entry.blob,
          filename: entry.filename,
          mimeType: entry.mimeType,
        });
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteDocBlob(docId: string): Promise<void> {
  const db = await openVault();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(docId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
