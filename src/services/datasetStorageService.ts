import type { TrackedAction } from '@/recommendations';
import type { DatasetKey, EcoScoreConfig, SavedScenario } from '@/types';

const IDB_NAME = 'ecopulse-datasets-v1';
const IDB_STORE = 'csvFiles';
const IDB_VERSION = 1;
const PREFS_KEY = 'ecopulse-prefs-v1';

export interface StorageResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface PersistedUserPreferences {
  electricityTariffInrPerKwh: number;
  factorOverrides: Record<string, number>;
  factorOverrideReasons: Record<string, string>;
  ecoScoreConfig: EcoScoreConfig;
  sensitivityPct: number;
  savedScenarios: SavedScenario[];
  trackedActions?: TrackedAction[];
  campusDisplayName: string;
}

function openDatasetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function saveImportedDatasetCsv(
  key: DatasetKey,
  rawCsv: string,
  fileName: string,
): Promise<StorageResult> {
  try {
    const db = await openDatasetDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({ rawCsv, fileName, savedAt: new Date().toISOString() }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('Storage quota exceeded or write aborted.'));
    });
    db.close();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to persist imported dataset in IndexedDB.',
    };
  }
}

export async function loadImportedDatasetCsvMap(): Promise<
  StorageResult<Partial<Record<DatasetKey, { rawCsv: string; fileName: string }>>>
> {
  try {
    const db = await openDatasetDb();
    const keys: DatasetKey[] = ['electricity', 'transportation', 'waste', 'emissionFactors'];
    const result: Partial<Record<DatasetKey, { rawCsv: string; fileName: string }>> = {};

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      let remaining = keys.length;

      for (const k of keys) {
        const req = store.get(k);
        req.onsuccess = () => {
          if (req.result && typeof req.result.rawCsv === 'string') {
            result[k] = {
              rawCsv: req.result.rawCsv,
              fileName: String(req.result.fileName ?? `${k}.csv`),
            };
          }
          remaining--;
          if (remaining === 0) resolve();
        };
        req.onerror = () => {
          remaining--;
          if (remaining === 0) reject(req.error ?? new Error('IndexedDB read failed.'));
        };
      }
    });

    db.close();
    return { ok: true, data: result };
  } catch (err) {
    return {
      ok: false,
      data: {},
      error: err instanceof Error ? err.message : 'IndexedDB read unavailable.',
    };
  }
}

export async function clearImportedDatasets(): Promise<StorageResult> {
  try {
    const db = await openDatasetDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear IndexedDB.'));
    });
    db.close();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to clear stored datasets.',
    };
  }
}

export function saveUserPreferences(prefs: PersistedUserPreferences): StorageResult {
  try {
    if (typeof localStorage === 'undefined') {
      return { ok: false, error: 'localStorage is unavailable.' };
    }
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Browser storage error: ${err.message}`
          : 'Unable to save preferences due to browser storage quota.',
    };
  }
}

export function loadUserPreferences(): StorageResult<Partial<PersistedUserPreferences>> {
  try {
    if (typeof localStorage === 'undefined') {
      return { ok: false, error: 'localStorage is unavailable.' };
    }
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ok: true, data: {} };
    const parsed = JSON.parse(raw) as Partial<PersistedUserPreferences>;
    return { ok: true, data: parsed && typeof parsed === 'object' ? parsed : {} };
  } catch (err) {
    return {
      ok: false,
      data: {},
      error:
        err instanceof Error
          ? `Could not parse saved preferences: ${err.message}`
          : 'Failed to read browser preferences.',
    };
  }
}
