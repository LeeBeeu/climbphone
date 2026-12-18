// Ważenie z wagi Bluetooth z zapisem – wspólne dla ekranów Dziś i Waga.
// Nasłuch zapamiętanej wagi (auto – bez okna wyboru) albo po przycisku; wynik końcowy zapisuje się od razu
// z możliwością cofnięcia. Wynik daleki od trendu (np. waży się syn) nie jest zapisywany – tylko pokazany.
import { getState, update, uid } from './store.js';
import { btSupported, getScale, watchScale, rememberedInfo, NO_WATCH_TEXT } from './scale-bt-read.js';
import { buildSeries, validateWeight, toLocalISO } from './weight-calc.js';
import { bodyFat } from './body-fat-calc.js';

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
  let pendingFat = null; // { id, kg } – zapisany pomiar czeka na ramkę impedancji
  let hint = ''; // dlaczego trzeba było wybrać wagę z listy – zostaje przy komunikatach do końca ważenia
  const status = (text, undoId) => onStatus(text ? { text: hint && !text.startsWith('Cofnięto') ? `${text} ${hint}` : text, undoId } : null);

  function end() {
    stop?.();
    stop = null;
    pendingFat = null;
    clearTimeout(timer);
  }

  /** Zapisuje pomiar; zwraca id wpisu albo null (nie zapisano). */
  function save(value) {
    onValue?.(value);
    navigator.vibrate?.(80);
    if (!canSave()) { status(`✔ Odczytano ${fmt(value)} kg – sprawdź i zapisz.`); return null; }
    if (lastSaved && lastSaved.kg === value && Date.now() - lastSaved.at < 5 * 60_000) return null;
    const check = validateWeight(value, trendNow());
    if (check.error || check.warning) {
      status(`Odczytano ${fmt(value)} kg – daleko od trendu, nie zapisałem. Jeśli to Twój pomiar, wpisz go ręcznie w Postępy → Waga.`);
      return null;
    }
    const now = toLocalISO(new Date());
    const id = uid();
    update((s) => s.weightEntries.push({
      id, measured_at: now, weight_kg: value, body_fat_pct: null, note: '', source: 'bluetooth', created_at: now, updated_at: now,
    }));
    lastSaved = { kg: value, at: Date.now() };
    status(getState().settings.height_cm
      ? `✔ Zapisano ${fmt(value)} kg z wagi. Stój chwilę – mierzę tłuszcz…`
      : `✔ Zapisano ${fmt(value)} kg z wagi. Wpisz wzrost w Ustawieniach → Profil, a policzę też % tłuszczu.`, id);
    onChange?.();
    return id;
  }

  // Ramka impedancji przychodzi 1–2 s po wyniku końcowym: dopisujemy % tłuszczu do zapisanego pomiaru.
  function addFat(ohm) {
    const p = pendingFat;
    end();
    const r = bodyFat({ kg: p.kg, ohm, heightCm: getState().settings.height_cm });
    if (!r) { status(`✔ Zapisano ${fmt(p.kg)} kg z wagi.`, p.id); return; }
    update((s) => {
      const e = s.weightEntries.find((x) => x.id === p.id);
      if (e) { e.body_fat_pct = r.fatPct; e.updated_at = toLocalISO(new Date()); }
    });
    status(`✔ Zapisano ${fmt(p.kg)} kg · tłuszcz ${fmt(r.fatPct)} %`, p.id);
    onChange?.();
  }

  async function start({ auto = false } = {}) {
    if (stop) { if (!auto) status('Stań na wadze…'); return; }
    let device;
    try {
      device = await getScale({ allowPick: !auto });
      hint = getScale.hint ? `ℹ️ ${getScale.hint}` : '';
    } catch (e) {
      if (e.name !== 'NotFoundError') status(`Bluetooth: ${e.message}`);
      return;
    }
    if (!device) return;
    if (!auto) onChange?.(); // pierwsza waga zapamiętana – ekran może pokazać „Waga: … · wybierz inną”
    try {
      stop = await watchScale(device, {
        onReading: ({ kg, final }) => {
          if (pendingFat) return; // po wyniku końcowym czekamy już tylko na impedancję
          if (!final) { onValue?.(kg); return status(`⏳ ${fmt(kg)} kg…`); }
          const id = save(kg);
          if (!id || !getState().settings.height_cm) { end(); return; }
          clearTimeout(timer);
          pendingFat = { id, kg };
          timer = setTimeout(() => { // bez impedancji (np. w skarpetach) – zostaje sama masa
            const p = pendingFat;
            end();
            if (p) status(`✔ Zapisano ${fmt(p.kg)} kg z wagi (bez % tłuszczu – stań boso).`, p.id);
          }, 8000);
        },
        onImpedance: ({ ohm }) => { if (pendingFat) addFat(ohm); },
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
    if (pendingFat?.id === id) end();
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
