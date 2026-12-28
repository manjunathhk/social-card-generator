// History: exported cards, saved to this browser's own IndexedDB — never to
// the server. Whoever else can reach this page (there's no auth) must not
// be able to see what another visitor exported, so nothing here is shared.
interface ExportRecord {
  id: string;
  createdAt: string;
  blob: Blob;
  _objectUrl?: string;
}
export const HistoryStore = (() => {
  let dbPromise: Promise<IDBDatabase> | undefined;
  function idb() {
    dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('social-card-sandbox', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('cards', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }
  function idbRun<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return idb().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const tx = db.transaction('cards', mode);
          const result = run(tx.objectStore('cards'));
          tx.oncomplete = () => resolve(result.result);
          tx.onerror = () => reject(tx.error);
        }),
    );
  }

  return {
    async list() {
      const all: ExportRecord[] = await idbRun('readonly', (store) => store.getAll());
      return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async save(meta: Record<string, unknown>, blob: Blob) {
      const record = { ...meta, id: crypto.randomUUID(), createdAt: new Date().toISOString(), blob };
      await idbRun('readwrite', (store) => store.put(record));
      return record;
    },
    async get(id: string) {
      return idbRun('readonly', (store) => store.get(id));
    },
    async remove(id: string) {
      await idbRun('readwrite', (store) => store.delete(id));
    },
    imageUrl(record: ExportRecord) {
      record._objectUrl ??= URL.createObjectURL(record.blob);
      return record._objectUrl;
    },
  };
})();
