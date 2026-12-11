/*
 * Dateien im Browser speichern (IndexedDB). Anders als localStorage fasst das auch 3D-Modelle mit vielen MB.
 * Ohne IndexedDB (sehr alte Browser, manche private Fenster) geben alle Funktionen still auf.
 */

export interface StoredFile {
  /** id des Bauwerks oder Modells */
  id: string;
  kind: 'structure' | 'mesh';
  fileName: string;
  bytes: Uint8Array;
  /** Bauwerke: eigener Name (umbenannt oder aus einer Figur gespeichert); sonst gilt der Name aus der Datei */
  name?: string;
  /** Bauwerke aus Figuren: Teil je Feld und Herkunft. Ältere Fassungen der Seite übergehen beides. */
  parts?: { names: string[]; data: Uint8Array };
  origin?: { figure: string; name: string };
}

const DB = 'wuerfelwerk', STORE = 'dateien';
/** so lange auf einen anderen Tab warten, der die Datenbank blockiert; danach geht es ohne IndexedDB weiter */
const BLOCKED_WAIT = 8000;
let db: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  if (db) return db;
  return db = new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB, 1);
      // Hält ein anderer Tab noch eine ältere Fassung offen, wartet das Öffnen kurz auf ihn, statt gleich aufzugeben
      let waiting: ReturnType<typeof setTimeout> | undefined;
      const done = (d: IDBDatabase | null) => { clearTimeout(waiting); resolve(d); };
      req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'id' }); };
      req.onsuccess = () => {
        const d = req.result;
        // Will eine neuere Fassung der Seite (anderer Tab) die Datenbank umbauen, geben wir sie frei; später wird neu geöffnet
        d.onversionchange = () => { d.close(); db = null; };
        done(d);
      };
      req.onerror = () => done(null);
      req.onblocked = () => { waiting ??= setTimeout(() => resolve(null), BLOCKED_WAIT); };
    } catch {
      resolve(null);
    }
  });
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return open().then(d => new Promise(resolve => {
    if (!d) return resolve(null);
    try {
      const tx = d.transaction(STORE, mode), req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));
}

export const idbAvailable = () => open().then(d => !!d);
export const idbAll = () => run<StoredFile[]>('readonly', s => s.getAll()).then(r => r ?? []);
/** true, wenn gespeichert */
export const idbPut = (f: StoredFile) => run('readwrite', s => s.put({ ...f, bytes: f.bytes.slice() })).then(r => r !== null);
export const idbDelete = (id: string) => run('readwrite', s => s.delete(id)).then(() => undefined);
