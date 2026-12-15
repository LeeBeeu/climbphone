import { renderWeight } from './weight.js';
import { renderTimer } from './timer.js';
import { renderJournal } from './journal.js';
import { renderAscents } from './ascents.js';
import { renderPlans } from './plans.js';
import { renderTests } from './tests.js';
import { renderAnalytics } from './analytics.js';
import { renderLibrary } from './library.js';
import { renderAttempts } from './attempts.js';
import { renderSettings } from './settings.js';
import { renderHelp } from './help.js';
import { renderSession } from './session.js';
import { renderMoonboard } from './moonboard.js';
import { renderPhysio } from './physio.js';
import { renderScaleBt } from './scale-bt.js';
import { renderToday, todayTitleHtml } from './today.js';
import { renderRecords } from './records.js';
import { setById as physioSet } from './physio-data.js';
import { peopleOf, remindersDue } from './physio-calc.js';
import { getState } from './store.js';
import { initSync } from './sync.js';
import { esc, today, pwa } from './ui.js';
import { RESUME_MAX_MS } from './timer.js';
import { HOME, tabAction } from './nav-calc.js';

// Ekrany. `tab` = zakładka dolnego paska (dzis / trening / dziennik / postepy / plany); ekrany jednej zakładki
// przełącza pasek sekcji nad ekranem (SECTIONS). Nowa funkcja = nowy ekran w istniejącej zakładce, nie nowa zakładka.
const routes = {
  dzis: { title: 'Dziś', titleHtml: todayTitleHtml, render: renderToday, tab: 'dzis' },
  trening: { title: 'Najbliższy trening', render: renderSession, tab: 'trening' },
  timer: { title: 'Timer chwytotablicy', render: renderTimer, tab: 'trening' },
  proby: { title: 'Próby na ścianie', render: renderAttempts, tab: 'trening' },
  moonboard: { title: 'Sesja MoonBoard', render: renderMoonboard, tab: 'trening' },
  fizjo: { title: 'Fizjo', render: renderPhysio, tab: 'trening' },
  dziennik: { title: 'Dziennik treningów', render: renderJournal, tab: 'dziennik' },
  przejscia: { title: 'Przejścia', render: renderAscents, wide: true, tab: 'dziennik' },
  waga: { title: 'Masa ciała', render: renderWeight, tab: 'postepy' },
  testy: { title: 'Testy siły', render: renderTests, tab: 'postepy' },
  analityka: { title: 'Analityka', render: renderAnalytics, tab: 'postepy' },
  rekordy: { title: 'Rekordy wycen', render: renderRecords, tab: 'postepy' },
  plany: { title: 'Plany treningowe', render: renderPlans, tab: 'plany' },
  biblioteka: { title: 'Biblioteka ćwiczeń', render: renderLibrary, tab: 'plany' },
  wagabt: { title: 'Waga Bluetooth', render: renderScaleBt, tab: 'postepy' },
  ustawienia: { title: 'Ustawienia', render: renderSettings },
  pomoc: { title: 'Pomoc', render: renderHelp, tab: 'pomoc' },
};
// Stare adresy (zakładki sprzed przebudowy, linki w kalendarzu) – dalej działają.
const ALIASES = {};

// Pasek sekcji w zakładce: [ekran, ikona, nazwa]. Pierwszy ekran = domyślny po dotknięciu zakładki.
const SECTIONS = {
  trening: [['trening', '📋', 'Trening'], ['timer', '⏱', 'Zwisy'], ['proby', '🔁', 'Próby'], ['moonboard', '🌙', 'MoonBoard'], ['fizjo', '🩺', 'Fizjo']],
  dziennik: [['dziennik', '📓', 'Treningi'], ['przejscia', '🧗', 'Przejścia']],
  postepy: [['waga', '⚖️', 'Waga'], ['testy', '📈', 'Testy'], ['analityka', '📊', 'Analityka'], ['rekordy', '🏆', 'Rekordy']],
  plany: [['plany', '📋', 'Plany'], ['biblioteka', '📚', 'Biblioteka']],
};
// Ostatnio otwarta sekcja każdej zakładki – zakładka wraca tam, gdzie skończyłeś.
const lastSection = {};

const view = document.getElementById('view');
// Nazwa ekranu z adresu; część po „?” to parametry ekranu (np. #/fizjo?zestaw=lydki).
const rawName = () => location.hash.replace(/^#\/?/, '').split('?')[0];
const routeName = () => ALIASES[rawName()] || rawName();
let cleanup = null;

function navigate() {
  const name = routeName();
  const key = routes[name] ? name : HOME;
  const route = routes[key];

  cleanup?.();
  view.innerHTML = '';
  view.classList.toggle('wide', !!route.wide);
  const titleEl = document.getElementById('title');
  if (route.titleHtml) titleEl.innerHTML = route.titleHtml(); else titleEl.textContent = route.title;
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === (route.tab || key)));
  renderSubnav(key, route);
  cleanup = route.render(view) || null;
  showReminderBanner();
  window.scrollTo(0, 0);
  try { localStorage.setItem(UI_KEY, JSON.stringify({ route: key, at: Date.now() })); } catch { /* brak pamięci */ }
}

// Pasek sekcji nad ekranem (np. Trening | Zwisy | Próby | MoonBoard | Fizjo). Przełączenie sekcji podmienia
// wpis historii – Wstecz nie przechodzi przez kolejne sekcje.
const subnav = document.getElementById('subnav');
function renderSubnav(key, route) {
  const list = SECTIONS[route.tab];
  const inList = list?.some(([k]) => k === key);
  if (inList) lastSection[route.tab] = key;
  subnav.hidden = !inList;
  subnav.classList.toggle('wide', !!route.wide);
  subnav.innerHTML = inList ? `<div class="seg subnav-seg">${list.map(([k, icon, label]) =>
    `<a href="#/${k}" data-sec="${k}" class="seg-link${k === key ? ' active' : ''}"><span>${icon}</span>${label}</a>`).join('')}</div>` : '';
}
subnav.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-sec]');
  if (!a) return;
  e.preventDefault();
  if (a.dataset.sec === routeName()) return;
  history.replaceState({ d: depth }, '', `#/${a.dataset.sec}`);
  navigate();
});

// Przypomnienie fizjo (np. łydki o 20:00): baner na ekranach startowych, gdy ktoś dziś jeszcze nie ćwiczył.
// Powiadomienie poza aplikacją daje wydarzenie w kalendarzu telefonu (physio.js).
const REM_HIDDEN_KEY = 'climbphone.reminderHidden';
const BANNER_ROUTES = ['dziennik', 'trening', 'timer', 'fizjo']; // Dziś ma własną kartę Fizjo
function showReminderBanner() {
  document.getElementById('remBanner')?.remove();
  const name = routeName() || HOME;
  if (!BANNER_ROUTES.includes(name) || location.hash.includes('?')) return;
  const st = getState();
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  let hidden = null;
  try { hidden = localStorage.getItem(REM_HIDDEN_KEY); } catch { /* brak pamięci */ }
  if (hidden === today()) return;
  const due = remindersDue(st.settings.physioReminders, st.physioLogs, peopleOf(st.settings), today(), hhmm)
    .filter((d) => physioSet(d.setId));
  if (!due.length) return;
  const el = document.createElement('section');
  el.id = 'remBanner';
  el.className = 'card rem-banner';
  el.innerHTML = `<div class="card-head"><strong>⏰ Ćwiczenia na dziś</strong>
      <button type="button" class="icon" aria-label="Ukryj do jutra">✕</button></div>
    ${due.map((d) => {
      const set = physioSet(d.setId);
      return `<p>${set.icon} <b>${esc(set.short)}</b> – jeszcze nie: ${d.missing.map((p) => esc(p.name)).join(', ')}</p>
        <div class="row">${d.missing.map((p) => `<a class="btn small primary" href="#/fizjo?zestaw=${set.id}&cw=1&kto=${encodeURIComponent(p.id)}">▶ ${esc(p.name)}</a>`).join('')}</div>`;
    }).join('')}`;
  el.querySelector('button').addEventListener('click', () => {
    try { localStorage.setItem(REM_HIDDEN_KEY, today()); } catch { /* brak pamięci */ }
    el.remove();
  });
  view.prepend(el);
}
// Aplikacja otwarta z tła po 20:00 – baner pojawia się bez przerysowania ekranu.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') showReminderBanner(); });

// NF-05: po ponownym otwarciu wracamy do ostatniego ekranu, jeśli od wyjścia minęło mniej niż 30 min,
// a do timera – gdy jest przerwany trening do wznowienia. Inaczej start na ekranie Waga (poranne ważenie).
const UI_KEY = 'climbphone.ui';
const RESTORE_MS = 30 * 60 * 1000;
function restoreRoute() {
  const hash = routeName();
  // Ktoś otworzył konkretny adres – zostaje razem z parametrami (np. fizjo?zestaw=lydki).
  if (hash && hash !== HOME) return routes[hash] ? location.hash.replace(/^#\/?/, '') : HOME;
  try {
    const run = JSON.parse(localStorage.getItem('climbphone.run') || 'null');
    if (run && Date.now() - run.savedAt < RESUME_MAX_MS) return 'timer';
    const att = JSON.parse(localStorage.getItem('climbphone.attempts') || 'null');
    if (att && !att.endedAt && Date.now() - att.savedAt < 6 * 60 * 60 * 1000) return 'proby';
    // Trening w toku (po „Zaczynam”) – checklista od razu po otwarciu, do 12 h.
    const ns = getState().nextSession;
    if (ns?.startedAt && Date.now() - ns.startedAt < 12 * 60 * 60 * 1000) return 'trening';
    const ui = JSON.parse(localStorage.getItem(UI_KEY) || 'null');
    if (ui && routes[ui.route] && Date.now() - ui.at < RESTORE_MS) return ui.route;
  } catch { /* brak pamięci – zostajemy na starcie */ }
  return HOME;
}

// Przycisk Wstecz (Android): na dole historii zawsze Dziś, zakładki podmieniają ekran zamiast dokładać kroki
// (zasady w nav-calc.js). Głębokość wpisu trzymamy w history.state.d – przeżywa przeładowanie strony.
let depth = 0;
let pendingTab = null; // zakładka do pokazania po cofnięciu historii
const currentKey = () => { const n = routeName(); return routes[n] ? n : HOME; };

function initHistory() {
  const d = history.state?.d;
  if (typeof d === 'number') { depth = d; return; } // przeładowanie – historia już ułożona
  const start = restoreRoute();
  history.replaceState({ d: 0 }, '', `#/${HOME}`);
  depth = 0;
  if (start !== HOME) { history.pushState({ d: 1 }, '', `#/${start}`); depth = 1; }
}

function onHashChange() {
  const d = history.state?.d;
  if (typeof d === 'number') depth = d; // Wstecz albo cofnięcie przez zakładkę
  else { depth += 1; history.replaceState({ d: depth }, ''); } // nowy krok (link w ekranie)
  if (pendingTab) {
    const t = pendingTab;
    pendingTab = null;
    if (currentKey() !== t) history.replaceState({ d: depth }, '', `#/${t}`);
  }
  navigate();
}

document.querySelector('.tabbar').addEventListener('click', (e) => {
  const a = e.target.closest('a[data-tab]');
  if (!a) return;
  e.preventDefault();
  // Zakładka z sekcjami otwiera ostatnio używaną sekcję (albo pierwszą).
  const tab = a.dataset.tab;
  const target = lastSection[tab] || SECTIONS[tab]?.[0][0] || tab;
  if (routes[routeName()]?.tab === tab && SECTIONS[tab] && routeName() !== SECTIONS[tab][0][0]) {
    // Już jesteś w tej zakładce – dotknięcie wraca do jej pierwszej sekcji.
    history.replaceState({ d: depth }, '', `#/${SECTIONS[tab][0][0]}`);
    return navigate();
  }
  const act = tabAction(depth, currentKey(), target);
  if (act.type === 'push') location.hash = `#/${target}`;
  else if (act.type === 'replace') { history.replaceState({ d: depth }, '', `#/${target}`); navigate(); }
  else if (act.type === 'back') { pendingTab = target; history.go(-act.steps); }
});

initHistory();
window.addEventListener('hashchange', onHashChange);
// Cofnięcie na wpis z tym samym adresem nie wywołuje hashchange – wtedy dokańczamy przejście tutaj.
window.addEventListener('popstate', () => setTimeout(() => { if (pendingTab) onHashChange(); }, 50));
navigate();

// Synchronizacja: łączymy się w tle (tylko gdy skonfigurowana i włączona na tym urządzeniu).
initSync();
// Dane przyszły z chmury – przerysuj ekran, chyba że ktoś właśnie coś wpisuje albo trwa timer / próby.
let staleView = false;
window.addEventListener('climbphone:remote', () => {
  const route = routeName();
  const typing = view.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (typing || ['timer', 'proby'].includes(route) || view.querySelector('form')) { staleView = true; return; }
  rerender();
});
// Przerysowanie bez skoku na górę strony.
function rerender() {
  const y = window.scrollY;
  navigate();
  window.scrollTo(0, y);
}
document.addEventListener('focusout', () => {
  if (!staleView) return;
  setTimeout(() => {
    if (staleView && !view.contains(document.activeElement) && !view.querySelector('form')) { staleView = false; rerender(); }
  }, 300);
});

// Czas ostatniej aktywności odświeżamy przy wyjściu z aplikacji (liczy się od zamknięcia, nie od wejścia na ekran).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return;
  try {
    const ui = JSON.parse(localStorage.getItem(UI_KEY) || 'null');
    if (ui) localStorage.setItem(UI_KEY, JSON.stringify({ ...ui, at: Date.now() }));
  } catch { /* brak pamięci */ }
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pwa.installPrompt = e;
});

// Aktualizacje: nowy service worker przejmuje stronę od razu (skipWaiting), ale otwarta strona dalej
// działa na starym kodzie. Zamiast przeładowywać bez pytania (np. w trakcie timera) pokazujemy pasek.
function showUpdateBar() {
  if (document.getElementById('updateBar')) return;
  const bar = document.createElement('div');
  bar.id = 'updateBar';
  bar.className = 'update-bar';
  bar.innerHTML = '<span>Jest nowa wersja aplikacji.</span><button class="btn small primary">Odśwież</button>';
  bar.querySelector('button').addEventListener('click', () => location.reload());
  document.body.append(bar);
}

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller; // przy pierwszej instalacji paska nie pokazujemy
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) showUpdateBar(); });
  navigator.serviceWorker.register('sw.js')
    .then((reg) => {
      pwa.registration = reg;
      // Zainstalowana aplikacja bywa tygodniami „otwarta” w tle – sprawdzamy aktualizację przy każdym powrocie.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    })
    .catch((err) => console.warn('Service worker:', err));
}
// Prośba, by przeglądarka nie czyściła danych przy braku miejsca.
navigator.storage?.persist?.();

