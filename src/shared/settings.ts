// Impostazioni della sfida: valori predefiniti ripresi dal vecchio config.txt
// e salvataggio nel browser (localStorage), condiviso tra regia e display.

export type ModeId = 'articolo' | 'back2back' | 'improvvisazione' | 'intervista';

export const MODES: { id: ModeId; label: string; icon: string; hint: string }[] = [
  { id: 'articolo', label: 'Articolo', icon: 'fa-newspaper', hint: 'Esponi un testo sopra un tappeto musicale' },
  { id: 'back2back', label: 'Back2Back', icon: 'fa-shuffle', hint: 'Parla nel passaggio tra due brani' },
  { id: 'improvvisazione', label: 'Improvvisazione', icon: 'fa-bolt', hint: 'Reagisci a una notizia lampo' },
  { id: 'intervista', label: 'Intervista', icon: 'fa-microphone-lines', hint: 'Tempi e ritmo da talk show' },
];

export interface Settings {
  /** volume del tappeto durante la preparazione e i brani (0-1) */
  volMax: number;
  /** volume del tappeto mentre lo speaker parla (0-1) */
  volMin: number;
  /** secondi di preparazione prima della prova */
  prepSec: number;
  /** durata delle dissolvenze in secondi */
  fadeSec: number;
  articolo: { min: number; max: number };
  intervista: { tot: number };
  improvvisazione: { tot: number; newsMin: number; newsMax: number };
  back2back: { tot: number; lowMin: number; lowMax: number };
  /** notizie lampo per l'improvvisazione, una per voce */
  news: string[];
  /** toglie dall'elenco le notizie già usate, come faceva la versione Python */
  removeUsedNews: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  volMax: 1,
  volMin: 0.05,
  prepSec: 15,
  fadeSec: 1.5,
  articolo: { min: 90, max: 120 },
  intervista: { tot: 180 },
  improvvisazione: { tot: 120, newsMin: 55, newsMax: 65 },
  back2back: { tot: 90, lowMin: 45, lowMax: 60 },
  news: [],
  removeUsedNews: true,
};

const KEY = 'sc-settings-v2';

/** Unisce i valori salvati con i predefiniti, scartando quelli non validi. */
export function normalizeSettings(raw: unknown): Settings {
  const s = structuredClone(DEFAULT_SETTINGS);
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, def: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
  s.volMax = num(r.volMax, s.volMax, 0, 1);
  s.volMin = num(r.volMin, s.volMin, 0, 1);
  s.prepSec = Math.round(num(r.prepSec, s.prepSec, 0, 600));
  s.fadeSec = num(r.fadeSec, s.fadeSec, 0, 10);
  const pick = <T extends object>(key: string, def: T): T => {
    const v = r[key];
    if (!v || typeof v !== 'object') return def;
    const out = { ...def } as Record<string, number>;
    for (const k of Object.keys(def)) out[k] = Math.round(num((v as Record<string, unknown>)[k], out[k], 1, 3600));
    return out as T;
  };
  s.articolo = pick('articolo', s.articolo);
  s.intervista = pick('intervista', s.intervista);
  s.improvvisazione = pick('improvvisazione', s.improvvisazione);
  s.back2back = pick('back2back', s.back2back);
  if (Array.isArray(r.news)) s.news = r.news.filter((n): n is string => typeof n === 'string' && n.trim() !== '').map((n) => n.trim());
  if (typeof r.removeUsedNews === 'boolean') s.removeUsedNews = r.removeUsedNews;
  // intervalli coerenti anche se l'utente inverte min e max
  if (s.articolo.min > s.articolo.max) [s.articolo.min, s.articolo.max] = [s.articolo.max, s.articolo.min];
  if (s.improvvisazione.newsMin > s.improvvisazione.newsMax)
    [s.improvvisazione.newsMin, s.improvvisazione.newsMax] = [s.improvvisazione.newsMax, s.improvvisazione.newsMin];
  if (s.back2back.lowMin > s.back2back.lowMax) [s.back2back.lowMin, s.back2back.lowMax] = [s.back2back.lowMax, s.back2back.lowMin];
  return s;
}

export function loadSettings(): Settings {
  try {
    return normalizeSettings(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage pieno o non disponibile: le impostazioni restano solo in memoria */
  }
}

/** Le notizie iniziali arrivano da public/news.txt (stesso file della versione Python). */
export function parseNews(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}
