// Ważenie z wagi Bluetooth z zapisem – wspólne dla ekranów Dziś i Waga.
// Nasłuch zapamiętanej wagi (auto – bez okna wyboru) albo po przycisku; wynik końcowy zapisuje się od razu
// z możliwością cofnięcia. Wynik daleki od trendu (np. waży się syn) nie jest zapisywany – tylko pokazany.
import { getState, update, uid } from './store.js';
import { btSupported, getScale, watchScale, rememberedInfo, NO_WATCH_TEXT } from './scale-bt-read.js';
import { buildSeries, validateWeight, toLocalISO } from './weight-calc.js';

const fmt = (x) => x.toFixed(1).replace('.', ',');
const trendNow = () => {
  const st = getState();
  return st.weightEntries.length ? buildSeries(st.weightEntries, st.settings).at(-1)?.trend ?? null : null;
};

/**
 * @param {object} o
 * @param {(msg: {text: string, undoId?: string}|null) => void} o.onStatus – komunikat pod przyciskiem
 * @param {(kg: number) => void} [o.onValue] – każda odczytana wartość (np. do pola z masą)
 * @param {() => boolean} [o.canSave] – false = tylko pokaż wynik (np. w trakcie edycji pomiaru)
 * @param {() => void} [o.onChange] – zapisano albo cofnięto: przerysuj ekran
 */
export function createWeigher({ onStatus, onValue, canSave = () => true, onChange }) {
  let stop = null;
  let timer = null;
  let lastSaved = null; // waga powtarza wynik końcowy kilka razy – zapisujemy raz
  const status = (text, undoId) => onStatus(text ? { text, undoId } : null);

  function end() {
    stop?.();
    stop = null;
    clearTimeout(timer);
  }

  function save(value) {
    onValue?.(value);
    navigator.vibrate?.(80);
    if (!canSave()) return status(`✔ Odczytano ${fmt(value)} kg – sprawdź i zapisz.`);
    if (lastSaved && lastSaved.kg === value && Date.now() - lastSaved.at < 5 * 60_000) return;
    const check = validateWeight(value, trendNow());
    if (check.error || check.warning) {
      return status(`Odczytano ${fmt(value)} kg – daleko od trendu, nie zapisałem. Jeśli to Twój pomiar, wpisz go ręcznie w Postępy → Waga.`);
    }
    const now = toLocalISO(new Date());
    const id = uid();
    update((s) => s.weightEntries.push({
      id, measured_at: now, weight_kg: value, body_fat_pct: null, note: '', source: 'bluetooth', created_at: now, updated_at: now,
    }));
    lastSaved = { kg: value, at: Date.now() };
    status(`✔ Zapisano ${fmt(value)} kg z wagi.`, id);
    onChange?.();
  }

  async function start({ auto = false } = {}) {
    if (stop) { if (!auto) status('Stań na wadze…'); return; }
    let device;
    try {
      device = await getScale({ allowPick: !auto });
    } catch (e) {
      if (e.name !== 'NotFoundError') status(`Bluetooth: ${e.message}`);
      return;
    }
    if (!device) return;
    if (!auto) onChange?.(); // pierwsza waga zapamiętana – ekran może pokazać „Waga: … · wybierz inną”
    try {
      stop = await watchScale(device, {
        onReading: ({ kg, final }) => {
          if (!final) { onValue?.(kg); return status(`⏳ ${fmt(kg)} kg…`); }
          end();
          save(kg);
        },
      });
      status(auto ? '📶 Czekam na wagę – stań na niej.' : 'Stań na wadze…');
      timer = setTimeout(() => {
        end();
        status(auto ? '' : 'Nie dostałem wyniku z wagi. Spróbuj jeszcze raz.');
      }, auto ? 5 * 60_000 : 90_000);
    } catch (e) {
      if (!auto) status(e.name === 'NO_WATCH' ? NO_WATCH_TEXT : `Bluetooth: ${e.message}`);
    }
  }

  function undo(id) {
    update((s) => { s.weightEntries = s.weightEntries.filter((x) => x.id !== id); });
    lastSaved = null;
    status('Cofnięto zapis z wagi.');
    onChange?.();
  }

  // Nasłuch bez dotykania: przy otwarciu ekranu i powrocie aplikacji z tła.
  const auto = () => { if (btSupported() && rememberedInfo()) start({ auto: true }); };
  const onVisible = () => { if (document.visibilityState === 'visible') auto(); else end(); };
  document.addEventListener('visibilitychange', onVisible);

  return {
    start, undo, auto,
    destroy() { end(); document.removeEventListener('visibilitychange', onVisible); },
  };
}

/** Komunikat wagi jako HTML (z przyciskiem „Cofnij”). */
export function weighMsgHtml(msg, esc) {
  if (!msg?.text) return '';
  return `${esc(msg.text)}${msg.undoId ? ` <button type="button" class="link" data-undo="${esc(msg.undoId)}">Cofnij</button>` : ''}`;
}
