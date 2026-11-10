// Libreria dei brani per ogni modalità.
// - Web: i file caricati restano salvati nel browser (IndexedDB), così non vanno ricaricati.
// - Desktop: in più si può collegare una cartella del disco, come faceva config.txt in Python.
import type { ModeId } from './settings';
import { log } from './log';

export interface Track {
  id: string;
  name: string;
  source: 'browser' | 'cartella';
  /** restituisce un URL riproducibile; da revocare con release() */
  open: () => Promise<string>;
  release?: (url: string) => void;
}

export interface DesktopApi {
  isDesktop: true;
  version: string;
  pickFolder: () => Promise<string | null>;
  listAudio: (folder: string) => Promise<{ name: string; path: string }[]>;
  mediaUrl: (path: string) => string;
  openDisplay: () => Promise<void>;
}

declare global {
  interface Window { desktop?: DesktopApi }
}

export const desktop: DesktopApi | undefined = window.desktop;

const AUDIO_RE = /\.(mp3|wav|ogg|m4a|aac|flac|opus|webm)$/i;
export const stripExt = (n: string) => n.replace(/\.[^/.]+$/, '');

/* ---------------- IndexedDB ---------------- */
interface StoredTrack { id: string; mode: ModeId; name: string; blob: Blob; added: number }
const DB_NAME = 'speaker-challenge';
const STORE = 'tracks';

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const s = req.result.createObjectStore(STORE, { keyPath: 'id' });
      s.createIndex('mode', 'mode');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then((d) => new Promise<T>((resolve, reject) => {
    const r = fn(d.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}

export async function addFiles(mode: ModeId, files: FileList | File[]): Promise<number> {
  let n = 0;
  for (const f of Array.from(files)) {
    if (!f.type.startsWith('audio/') && !AUDIO_RE.test(f.name)) {
      log.warn('libreria', `File ignorato (non audio): ${f.name}`);
      continue;
    }
    const rec: StoredTrack = { id: `${mode}:${f.name}:${f.size}`, mode, name: stripExt(f.name), blob: f, added: Date.now() };
    try {
      await tx('readwrite', (s) => s.put(rec));
      n++;
    } catch (err) {
      log.error('libreria', `Salvataggio di ${f.name} fallito (spazio pieno?): ${(err as Error).message}`);
      throw new Error(`Non riesco a salvare ${f.name} nel browser: lo spazio potrebbe essere pieno.`);
    }
  }
  log.info('libreria', `${n} brani aggiunti a ${mode}`);
  return n;
}

export async function removeTrack(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id));
}

async function browserTracks(mode: ModeId): Promise<Track[]> {
  try {
    const all = await tx<StoredTrack[]>('readonly', (s) => s.index('mode').getAll(mode));
    return all.sort((a, b) => a.name.localeCompare(b.name)).map((t) => ({
      id: t.id,
      name: t.name,
      source: 'browser' as const,
      open: async () => URL.createObjectURL(t.blob),
      release: (url: string) => URL.revokeObjectURL(url),
    }));
  } catch (err) {
    log.error('libreria', `Lettura dei brani salvati fallita: ${(err as Error).message}`);
    return [];
  }
}

/* ---------------- Cartelle (solo desktop) ---------------- */
const FOLDERS_KEY = 'sc-folders-v1';

export function getFolders(): Partial<Record<ModeId, string>> {
  try { return JSON.parse(localStorage.getItem(FOLDERS_KEY) ?? '{}'); } catch { return {}; }
}

export function setFolder(mode: ModeId, folder: string | null): void {
  const f = getFolders();
  if (folder) f[mode] = folder; else delete f[mode];
  localStorage.setItem(FOLDERS_KEY, JSON.stringify(f));
}

async function folderTracks(mode: ModeId): Promise<Track[]> {
  const folder = getFolders()[mode];
  if (!desktop || !folder) return [];
  try {
    const files = await desktop.listAudio(folder);
    return files.map((f) => ({
      id: `cartella:${f.path}`,
      name: stripExt(f.name),
      source: 'cartella' as const,
      open: async () => desktop!.mediaUrl(f.path),
    }));
  } catch (err) {
    log.warn('libreria', `Cartella ${folder} non leggibile: ${(err as Error).message}`);
    return [];
  }
}

export async function getTracks(mode: ModeId): Promise<Track[]> {
  const [a, b] = await Promise.all([browserTracks(mode), folderTracks(mode)]);
  return [...a, ...b];
}
