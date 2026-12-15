export interface PublicBackupEnvelope {
  payloadJson: string;
  sig: string;
  updatedAt: string;
  hasUserData: boolean;
}

export interface AdminFullBackupEnvelope {
  updatedAt: string;
  data: {
    site_settings: Array<{ key: string; value: string }>;
    venues: Array<Record<string, unknown>>;
    events: Array<Record<string, unknown>>;
    announcements: Array<Record<string, unknown>>;
    students: Array<Record<string, unknown>>;
    teams: Array<Record<string, unknown>>;
    team_members: Array<Record<string, unknown>>;
    registrations: Array<Record<string, unknown>>;
    waiting_list: Array<Record<string, unknown>>;
    attendance: Array<Record<string, unknown>>;
    certificates: Array<Record<string, unknown>>;
    feedback: Array<Record<string, unknown>>;
    notifications: Array<Record<string, unknown>>;
  };
}

const DB_NAME = 'amc_campus_hub_vault';
const STORE_NAME = 'backups';
const PUBLIC_KEY = 'public_campus_backup';
const ADMIN_KEY = 'admin_full_backup';

function openVaultDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof window === 'undefined' || !window.indexedDB) {
        resolve(null);
        return;
      }
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as T) ?? null);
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

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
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

async function idbDelete(key: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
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

export async function savePublicBackup(envelope: PublicBackupEnvelope): Promise<void> {
  await idbSet(PUBLIC_KEY, envelope);
}

export async function loadPublicBackup(): Promise<PublicBackupEnvelope | null> {
  return idbGet<PublicBackupEnvelope>(PUBLIC_KEY);
}

export async function saveAdminFullBackup(envelope: AdminFullBackupEnvelope): Promise<void> {
  await idbSet(ADMIN_KEY, envelope);
}

export async function loadAdminFullBackup(): Promise<AdminFullBackupEnvelope | null> {
  return idbGet<AdminFullBackupEnvelope>(ADMIN_KEY);
}

export async function clearAdminFullBackup(): Promise<void> {
  await idbDelete(ADMIN_KEY);
}
