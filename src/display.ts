// Display per lo speaker: mostra a tutto schermo timer, fase, brani e notizia lampo
// ricevuti dalla regia.
import './mf-theme.css';
import './style.css';
import { openChannel, type LiveState } from './shared/channel';
import { formatTime } from './shared/plan';
import { log } from './shared/log';

const $ = (id: string) => document.getElementById(id)!;
let lastNews: string | null = null;

function render(s: LiveState): void {
  const stage = $('stage');
  stage.dataset.kind = s.status === 'running' ? (s.phaseKind ?? 'idle') : s.status;
  stage.classList.toggle('last10', s.status === 'running' && s.phaseKind !== 'prep' && s.remaining <= 10 && s.remaining > 0);
  $('dMode').textContent = s.modeLabel || 'Speaker Challenge';
  $('dPhase').textContent = s.phaseLabel;
  $('dTimer').textContent = formatTime(s.remaining);
  ($('dBar') as HTMLElement).style.width = s.phaseSec ? `${(1 - s.remaining / s.phaseSec) * 100}%` : '0';
  $('dTrack').textContent = s.track ? `♪ ${s.track}` : '';
  $('dNext').textContent = s.nextTrack ? `Poi: ${s.nextTrack}` : '';
  const news = $('dNews');
  if (s.news !== lastNews) {
    lastNews = s.news;
    news.classList.toggle('hidden', !s.news);
    $('dNewsText').textContent = s.news ?? '';
    if (s.news) log.info('display', 'Notizia lampo ricevuta');
  }
  document.title = s.status === 'running' ? `${formatTime(s.remaining)} · ${s.phaseLabel}` : 'Speaker Challenge · Display';
}

const channel = openChannel((m) => {
  if (m.type === 'state') render(m.state);
});
// chiede alla regia lo stato attuale (utile se il display viene aperto a prova iniziata)
channel.send({ type: 'hello' });
log.info('display', 'Display pronto, in ascolto della regia');

function toggleFs(): void {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen().catch((e) => log.warn('display', `Schermo intero negato: ${e.message}`));
}
$('btnFs').addEventListener('click', toggleFs);
document.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'f') toggleFs(); });
