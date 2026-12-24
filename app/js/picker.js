// Panel wyboru ćwiczeń (od dołu ekranu): szukaj, filtry, ★ ulubione, najczęściej wybierane.
// Dotknięcie pozycji dodaje ją od razu (onPick); panel zostaje otwarty, można dodać kolejne.
// Logika: picker-calc.js.
import { getState, update } from './store.js';
import { esc, today } from './ui.js';
import { CHIPS, filterEntries, topEntries, toggleFav } from './picker-calc.js';

const favsOf = () => getState().settings.pickerFavs || [];

export function openPicker({ entries, sessions = [], onPick, title = 'Dodaj do treningu' }) {
  document.querySelector('.picker')?.remove();
  let q = '';
  let chip = '';
  const added = [];
  const box = document.createElement('div');
  box.className = 'picker';
  box.innerHTML = `
    <div class="picker-dim" data-close></div>
    <div class="picker-sheet" role="dialog" aria-label="${esc(title)}">
      <div class="picker-head"><strong>${esc(title)}</strong><button type="button" class="btn small" data-close>Gotowe</button></div>
      <input class="picker-q" type="search" placeholder="🔍 Szukaj, np. no-hang, podciąganie…" autocomplete="off">
      <div class="picker-chips">${CHIPS.map((c) => `<button type="button" class="chip" data-chip="${c.id}">${esc(c.label)}</button>`).join('')}</div>
      <div class="picker-added muted" aria-live="polite"></div>
      <div class="picker-list"></div>
    </div>`;
  document.body.append(box);
  document.body.classList.add('picker-open');
  const list = box.querySelector('.picker-list');
  const input = box.querySelector('.picker-q');

  const row = (e, favs) => `
    <div class="picker-row">
      <button type="button" class="picker-pick" data-pick="${esc(e.value)}"><span>${esc(e.label)}</span><small>${esc(e.sub)}</small></button>
      ${e.value === '__new' ? '' : `<button type="button" class="picker-star ${favs.includes(e.value) ? 'on' : ''}" data-fav="${esc(e.value)}" aria-label="Ulubione">${favs.includes(e.value) ? '★' : '☆'}</button>`}
    </div>`;

  function draw() {
    const favs = favsOf();
    box.querySelectorAll('[data-chip]').forEach((b) => b.classList.toggle('on', b.dataset.chip === chip));
    let html = '';
    if (!q && !chip) {
      const byValue = new Map(entries.map((e) => [e.value, e]));
      const fav = favs.map((v) => byValue.get(v)).filter(Boolean);
      const top = topEntries(entries, sessions, { today: today(), favs });
      if (fav.length) html += `<p class="picker-sec">★ Ulubione</p>${fav.map((e) => row(e, favs)).join('')}`;
      if (top.length) html += `<p class="picker-sec">Najczęściej</p>${top.map((e) => row(e, favs)).join('')}`;
      if (!fav.length) html += '<p class="hint">Gwiazdką ☆ przypniesz ćwiczenie na górę listy.</p>';
      html += '<p class="picker-sec">Wszystkie</p>';
    }
    const found = filterEntries(entries, { q, chip, favs });
    html += found.map((e) => row(e, favs)).join('')
      || `<p class="hint">${chip === 'fav' ? 'Brak ulubionych – dotknij ☆ przy ćwiczeniu.' : 'Nic nie pasuje.'}</p>`;
    html += row({ value: '__new', label: '✏️ Inne ćwiczenie…', sub: 'wpisz własną nazwę' }, favs);
    list.innerHTML = html;
  }

  const close = () => { box.remove(); document.body.classList.remove('picker-open'); };
  box.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-close],[data-chip],[data-pick],[data-fav]');
    if (!t) return;
    if (t.dataset.close != null) return close();
    if (t.dataset.chip != null) { chip = chip === t.dataset.chip ? '' : t.dataset.chip; list.scrollTop = 0; return draw(); }
    if (t.dataset.fav) {
      update((s) => { s.settings.pickerFavs = toggleFav(s.settings.pickerFavs, t.dataset.fav); });
      return draw();
    }
    const e = entries.find((x) => x.value === t.dataset.pick) || { label: 'Inne ćwiczenie' };
    if (onPick(t.dataset.pick) === false) return;
    added.push(e.label);
    box.querySelector('.picker-added').textContent = `Dodano: ${added.join(', ')} ✓`;
  });
  input.addEventListener('input', () => { q = input.value; list.scrollTop = 0; draw(); });
  draw();
  return { close };
}
