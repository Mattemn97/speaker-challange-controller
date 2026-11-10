// Regia: sceglie la modalità, gestisce brani, tempi e notizie, avvia la prova
// e invia lo stato al display.
import './mf-theme.css';
import './style.css';
import { openChannel, type LiveState, IDLE_STATE } from './shared/channel';
import { buildPlan, drawNews, formatTime, pickDistinct } from './shared/plan';
import { MODES, type ModeId, type Settings, DEFAULT_SETTINGS, loadSettings, normalizeSettings, parseNews, saveSettings } from './shared/settings';
import { addFiles, desktop, getFolders, getTracks, removeTrack, setFolder, type Track } from './shared/library';
import { Runner } from './shared/runner';
import { log } from './shared/log';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

let settings: Settings = loadSettings();
const runner = new Runner();
const counts: Partial<Record<ModeId, number>> = {};

if (desktop) document.body.classList.add('desktop');
$('#footVersion').textContent = desktop ? `App desktop v${desktop.version}` : 'Versione web';

/* ---------------- Canale col display ---------------- */
const channel = openChannel((m) => {
  if (m.type === 'hello') channel.send({ type: 'state', state: runner.state });
});
function publish(s: LiveState): void {
  renderLive(s);
  channel.send({ type: 'state', state: s });
}

/* ---------------- Pannello "In onda" ---------------- */
const RING = 2 * Math.PI * 52;
function renderLive(s: LiveState): void {
  $('#liveTimer').textContent = formatTime(s.remaining);
  $('#livePhase').textContent = s.phaseLabel;
  $('#liveMode').textContent = s.modeLabel || '—';
  $('#liveTrack').textContent = s.track || '—';
  $('#liveNext').textContent = s.nextTrack || '—';
  $('#liveTotal').textContent = s.status === 'running' ? formatTime(s.totalRemaining) : '—';
  const status = $('#liveStatus');
  status.dataset.status = s.status;
  status.textContent = { idle: 'In attesa', running: `In onda · fase ${s.phaseIndex + 1}/${s.phaseCount}`, done: 'Completata', stopped: 'Fermata' }[s.status];
  const ring = $('#ring');
  ring.dataset.kind = s.phaseKind ?? '';
  const frac = s.phaseSec ? s.remaining / s.phaseSec : 0;
  ($('#ringFg') as unknown as SVGCircleElement).style.strokeDashoffset = String(RING * (1 - frac));
  const news = $('#liveNews');
  news.classList.toggle('hidden', !s.news);
  news.querySelector('span')!.textContent = s.news ?? '';
  ($('#btnStop') as HTMLButtonElement).disabled = s.status !== 'running';
  document.querySelectorAll('.mode').forEach((el) => el.classList.toggle('active', s.status === 'running' && (el as HTMLElement).dataset.mode === s.mode));
}

function showError(msg: string | null): void {
  const el = $('#liveError');
  el.textContent = msg ?? '';
  el.classList.toggle('hidden', !msg);
}

/* ---------------- Modalità ---------------- */
function modeSummary(id: ModeId): string {
  switch (id) {
    case 'articolo': return `${settings.prepSec}s prep · ${settings.articolo.min}–${settings.articolo.max}s`;
    case 'intervista': return `${settings.prepSec}s prep · ${settings.intervista.tot}s`;
    case 'improvvisazione': return `${settings.prepSec}s prep · ${settings.improvvisazione.tot}s · notizia a ${settings.improvvisazione.newsMin}–${settings.improvvisazione.newsMax}s`;
    case 'back2back': return `${settings.back2back.tot}s · 2 brani`;
  }
}

function renderModes(): void {
  $('#modes').innerHTML = MODES.map((m) => {
    const n = counts[m.id] ?? 0;
    const need = m.id === 'back2back' ? 2 : 1;
    return `<article class="mf-card mode" data-mode="${m.id}">
      <div class="mode-head"><span class="mode-ic"><i class="fa-solid ${m.icon}"></i></span><div><h3>${m.label}</h3><p>${m.hint}</p></div></div>
      <div class="meta"><span class="mf-pill"><i class="fa-regular fa-clock"></i> ${modeSummary(m.id)}</span>
      <span class="mf-pill"><i class="fa-solid fa-music"></i> ${n} ${n === 1 ? 'brano' : 'brani'}</span></div>
      <button class="mf-btn ${n >= need ? 'mf-btn-primary' : ''}" data-start="${m.id}" type="button" ${n >= need ? '' : 'title="Aggiungi i brani nella scheda Brani"'}>
        <i class="fa-solid fa-play"></i> ${n >= need ? 'Avvia' : `Servono ${need === 2 ? 'almeno 2 brani' : 'dei brani'}`}</button>
    </article>`;
  }).join('');
}

async function start(mode: ModeId): Promise<void> {
  showError(null);
  const all = await getTracks(mode);
  const plan = buildPlan(mode, settings);
  if (all.length < plan.tracks) {
    showError(plan.tracks === 2 ? 'La Back2Back ha bisogno di almeno due brani: aggiungili nella scheda Brani.' : 'Aggiungi almeno un brano per questa modalità nella scheda Brani.');
    selectTab('brani');
    return;
  }
  const tracks = pickDistinct(all, plan.tracks);
  let news: string | null = null;
  if (mode === 'improvvisazione') {
    const d = drawNews(settings.news);
    if (d) {
      news = d.news;
      if (settings.removeUsedNews) {
        settings.news = d.rest;
        saveSettings(settings);
        renderNews();
      }
    } else {
      log.warn('prova', 'Nessuna notizia disponibile per l\'improvvisazione');
      showError('Non ci sono notizie lampo: aggiungine qualcuna nella scheda Notizie lampo.');
    }
  }
  try {
    await runner.start({ plan, tracks, settings, news, onState: publish });
  } catch (err) {
    showError((err as Error).message);
  }
}

$('#modes').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-start]');
  if (b) void start(b.dataset.start as ModeId);
});
$('#btnStop').addEventListener('click', () => runner.stop(true, publish));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && runner.running) runner.stop(true, publish);
});

/* ---------------- Display ---------------- */
$('#btnDisplay').addEventListener('click', () => {
  if (desktop) { void desktop.openDisplay(); return; }
  const w = window.open('display.html', 'speaker-display', 'popup,width=1280,height=760');
  if (!w) showError('Il browser ha bloccato la finestra del display: consenti i popup per questo sito.');
});

/* ---------------- Schede ---------------- */
function selectTab(name: string): void {
  document.querySelectorAll<HTMLElement>('.tabs [data-tab]').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== name));
}
document.querySelectorAll<HTMLElement>('.tabs [data-tab]').forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.tab!)));

/* ---------------- Brani ---------------- */
async function renderLibs(): Promise<void> {
  const lists = await Promise.all(MODES.map((m) => getTracks(m.id)));
  const folders = getFolders();
  $('#libs').innerHTML = MODES.map((m, i) => {
    const tracks: Track[] = lists[i];
    counts[m.id] = tracks.length;
    const folder = folders[m.id];
    return `<div class="mf-card lib" data-lib="${m.id}">
      <h3><i class="fa-solid ${m.icon}"></i> ${m.label} <span class="mf-pill">${tracks.length}</span></h3>
      <label class="drop" data-drop="${m.id}"><i class="fa-solid fa-cloud-arrow-up"></i>
        Trascina qui i brani o <strong>clicca per sceglierli</strong>
        <input type="file" accept="audio/*" multiple hidden data-input="${m.id}"></label>
      ${desktop ? `<div class="folder"><i class="fa-regular fa-folder-open"></i>${folder ? `<code title="${esc(folder)}">${esc(folder)}</code><button class="mf-btn mf-btn-sm" data-unfolder="${m.id}" type="button">Scollega</button>` : '<span class="muted">Nessuna cartella</span>'}
        <button class="mf-btn mf-btn-sm" data-folder="${m.id}" type="button">${folder ? 'Cambia' : 'Collega cartella'}</button></div>` : ''}
      <ul class="tracklist">${tracks.map((t) => `<li><i class="src fa-solid ${t.source === 'cartella' ? 'fa-folder' : 'fa-floppy-disk'}" title="${t.source === 'cartella' ? 'Dalla cartella' : 'Salvato nel browser'}"></i><span title="${esc(t.name)}">${esc(t.name)}</span>
        ${t.source === 'browser' ? `<button type="button" data-remove="${esc(t.id)}" aria-label="Rimuovi ${esc(t.name)}"><i class="fa-solid fa-xmark"></i></button>` : ''}</li>`).join('') || '<li class="muted">Nessun brano</li>'}</ul>
    </div>`;
  }).join('');
  renderModes();
}

async function handleFiles(mode: ModeId, files: FileList | null): Promise<void> {
  if (!files?.length) return;
  try {
    await addFiles(mode, files);
    showError(null);
  } catch (err) {
    showError((err as Error).message);
  }
  await renderLibs();
}

const libs = $('#libs');
libs.addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  if (input.dataset.input) void handleFiles(input.dataset.input as ModeId, input.files);
});
libs.addEventListener('click', async (e) => {
  const t = e.target as HTMLElement;
  const rm = t.closest<HTMLElement>('[data-remove]');
  if (rm) { await removeTrack(rm.dataset.remove!); await renderLibs(); return; }
  const fo = t.closest<HTMLElement>('[data-folder]');
  if (fo && desktop) {
    const dir = await desktop.pickFolder();
    if (dir) { setFolder(fo.dataset.folder as ModeId, dir); log.info('libreria', `Cartella collegata a ${fo.dataset.folder}: ${dir}`); await renderLibs(); }
    return;
  }
  const un = t.closest<HTMLElement>('[data-unfolder]');
  if (un) { setFolder(un.dataset.unfolder as ModeId, null); await renderLibs(); }
});
libs.addEventListener('dragover', (e) => {
  const d = (e.target as HTMLElement).closest('.drop');
  if (d) { e.preventDefault(); d.classList.add('over'); }
});
libs.addEventListener('dragleave', (e) => (e.target as HTMLElement).closest('.drop')?.classList.remove('over'));
libs.addEventListener('drop', (e) => {
  const d = (e.target as HTMLElement).closest<HTMLElement>('.drop');
  if (!d) return;
  e.preventDefault();
  d.classList.remove('over');
  void handleFiles(d.dataset.drop as ModeId, e.dataTransfer?.files ?? null);
});

/* ---------------- Tempi e volumi ---------------- */
type Field = { path: string; label: string; min: number; max: number; step?: number; help?: string };
const GROUPS: { title: string; fields: Field[] }[] = [
  { title: 'Generali', fields: [
    { path: 'prepSec', label: 'Preparazione (s)', min: 0, max: 600 },
    { path: 'fadeSec', label: 'Dissolvenza (s)', min: 0, max: 10, step: 0.5 },
    { path: 'volMax', label: 'Volume brano (%)', min: 0, max: 100, help: 'Durante preparazione e brani.' },
    { path: 'volMin', label: 'Volume sottofondo (%)', min: 0, max: 100, help: 'Mentre lo speaker parla.' },
  ] },
  { title: 'Articolo', fields: [
    { path: 'articolo.min', label: 'Durata minima (s)', min: 5, max: 3600 },
    { path: 'articolo.max', label: 'Durata massima (s)', min: 5, max: 3600 },
  ] },
  { title: 'Intervista', fields: [{ path: 'intervista.tot', label: 'Durata (s)', min: 5, max: 3600 }] },
  { title: 'Improvvisazione', fields: [
    { path: 'improvvisazione.tot', label: 'Durata (s)', min: 10, max: 3600 },
    { path: 'improvvisazione.newsMin', label: 'Notizia dopo almeno (s)', min: 1, max: 3600 },
    { path: 'improvvisazione.newsMax', label: 'Notizia entro (s)', min: 1, max: 3600 },
  ] },
  { title: 'Back2Back', fields: [
    { path: 'back2back.tot', label: 'Durata totale (s)', min: 10, max: 3600 },
    { path: 'back2back.lowMin', label: 'Tempo basso minimo (s)', min: 2, max: 3600, help: 'Metà del tempo basso diventa la transizione in cui parli.' },
    { path: 'back2back.lowMax', label: 'Tempo basso massimo (s)', min: 2, max: 3600 },
  ] },
];
const isPct = (p: string) => p === 'volMax' || p === 'volMin';
const getPath = (o: Settings, p: string): number => p.split('.').reduce<unknown>((a, k) => (a as Record<string, unknown>)[k], o) as number;

function renderSettings(): void {
  $('#settingsForm').innerHTML = GROUPS.map((g) => `<fieldset><legend>${g.title}</legend>${g.fields.map((f) => {
    const v = getPath(settings, f.path);
    return `<label>${f.label}<input class="mf-input" type="number" name="${f.path}" min="${f.min}" max="${f.max}" step="${f.step ?? 1}" value="${isPct(f.path) ? Math.round(v * 100) : v}"></label>${f.help ? `<p class="help">${f.help}</p>` : ''}`;
  }).join('')}</fieldset>`).join('') +
    '<div class="settings-actions"><button class="mf-btn" type="button" id="btnReset"><i class="fa-solid fa-rotate-left"></i> Valori predefiniti</button></div>';
}

$('#settingsForm').addEventListener('input', (e) => {
  const input = e.target as HTMLInputElement;
  if (!input.name) return;
  const raw = structuredClone(settings) as unknown as Record<string, Record<string, number> | number>;
  const n = Number(input.value);
  if (!Number.isFinite(n)) return;
  const v = isPct(input.name) ? n / 100 : n;
  const [a, b] = input.name.split('.');
  if (b) (raw[a] as Record<string, number>)[b] = v; else raw[a] = v;
  settings = normalizeSettings(raw);
  saveSettings(settings);
  renderModes();
});
$('#settingsForm').addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('#btnReset')) {
    settings = { ...structuredClone(DEFAULT_SETTINGS), news: settings.news, removeUsedNews: settings.removeUsedNews };
    saveSettings(settings);
    renderSettings();
    renderModes();
  }
});

/* ---------------- Notizie ---------------- */
function renderNews(): void {
  ($('#newsText') as HTMLTextAreaElement).value = settings.news.join('\n');
  $('#newsCount').textContent = String(settings.news.length);
  ($('#removeUsed') as HTMLInputElement).checked = settings.removeUsedNews;
}
$('#newsText').addEventListener('input', (e) => {
  settings.news = parseNews((e.target as HTMLTextAreaElement).value);
  $('#newsCount').textContent = String(settings.news.length);
  saveSettings(settings);
});
$('#removeUsed').addEventListener('change', (e) => {
  settings.removeUsedNews = (e.target as HTMLInputElement).checked;
  saveSettings(settings);
});
async function defaultNews(): Promise<string[]> {
  try {
    const r = await fetch('./news.txt');
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return parseNews(await r.text());
  } catch (err) {
    log.warn('notizie', `news.txt non caricato: ${(err as Error).message}`);
    return [];
  }
}
$('#btnNewsDefault').addEventListener('click', async () => {
  settings.news = await defaultNews();
  saveSettings(settings);
  renderNews();
});

/* ---------------- Avvio ---------------- */
(async () => {
  // primo avvio: carica gli esempi della versione Python
  if (!localStorage.getItem('sc-settings-v2')) {
    settings.news = await defaultNews();
    saveSettings(settings);
  }
  renderNews();
  renderSettings();
  renderModes();
  renderLive({ ...IDLE_STATE });
  await renderLibs();
  log.info('avvio', `Regia pronta (${desktop ? 'desktop' : 'web'})`, counts);
})();
