// Waga Bluetooth – tryb testowy: łączy się z wagą (Web Bluetooth w Chrome na Androidzie), wypisuje jej usługi
// i każdy pakiet danych. Dziennik do skopiowania służy do rozpoznania protokołu (Fitdays / iComon nie mają opisu).
import { toast } from './ui.js';
import { toHex, shortUuid, parseWeightMeasurement, weightCandidates, candidateText, decodeAaa, AAA_NAMES } from './scale-bt-calc.js';
import { chooseDevice, watchScale, NO_WATCH_TEXT } from './scale-bt-read.js';

// Usługi, do których prosimy o dostęp (Web Bluetooth pokaże tylko te z listy). Typowe dla tanich wag BLE.
const SERVICES = [0x181d, 0x181b, 0xffb0, 0xfff0, 0xffe0, 0xffe5, 0xffa0, 0xffc0, 0xffd0, 0xfee7, 0x1530, 0x180a, 0x180f];

export function renderScaleBt(view) {
  const lines = [];
  const seen = new Map(); // ostatnia wartość danego źródła – pomijamy powtórki
  let device = null;
  let stopWatch = null;
  const supported = !!navigator.bluetooth;

  view.innerHTML = `
    <section class="card">
      <h2>📶 Waga Bluetooth – test</h2>
      <p>Sprawdzamy, co wysyła Twoja waga. Na tej podstawie dopiszę odczyt masy do ekranu Waga.</p>
      ${supported ? '' : `<p class="hint warn-hint">Ta przeglądarka nie obsługuje Bluetooth. Otwórz aplikację w <b>Chrome</b>
        (Samsung Internet i Firefox nie mają Web Bluetooth).</p>`}
      <ol class="help-steps">
        <li>Zamknij aplikację Fitdays (waga łączy się tylko z jednym telefonem naraz). Włącz Bluetooth i lokalizację.</li>
        <li>Wpisz, ile zwykle ważysz – pomoże znaleźć masę w danych (nie jest zapisywane).</li>
        <li>Stań na wadze, żeby się obudziła, i naciśnij „Znajdź wagę”. Wybierz ją z listy.</li>
        <li>Zejdź i stań jeszcze raz, poczekaj na końcowy wynik. Potem „📋 Kopiuj dziennik” i wklej mi go w rozmowie,
          razem z tym, ile pokazał wyświetlacz.</li>
      </ol>
      <label class="field"><span>Masa na wyświetlaczu (kg, opcjonalnie)</span>
        <input type="number" id="btKg" step="0.1" min="20" max="250" inputmode="decimal" placeholder="np. 72.4"></label>
      <div class="row">
        <button class="btn primary" id="btFind" ${supported ? '' : 'disabled'}>🔍 Znajdź wagę</button>
        <button class="btn" id="btStop" hidden>Rozłącz</button>
      </div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Dziennik</h2><button class="btn small" id="btCopy">📋 Kopiuj dziennik</button></div>
      <p class="muted" id="btState">Nie połączono.</p>
      <pre class="bt-log" id="btLog"></pre>
    </section>`;

  const $ = (id) => view.querySelector(`#${id}`);
  const t0 = Date.now();
  const kg = () => Number(String($('btKg').value).replace(',', '.')) || 0;

  function log(text) {
    const s = ((Date.now() - t0) / 1000).toFixed(1).padStart(6);
    lines.push(`${s}s ${text}`);
    $('btLog').textContent = lines.slice(-200).join('\n');
  }
  // Pakiet danych: wypisz tylko, gdy różni się od poprzedniego z tego samego źródła.
  function packet(source, bytes) {
    const hex = toHex(bytes);
    if (seen.get(source) === hex) return;
    seen.set(source, hex);
    let note = '';
    if (source.endsWith('0x2a9d')) note = `  → ${parseWeightMeasurement(bytes)} kg (standard)`;
    const company = /firma=0x([0-9a-f]{4})/.exec(source);
    const aaa = company && decodeAaa(parseInt(company[1], 16), bytes);
    if (aaa) note += aaa.kind === 'weight' ? `  → ${aaa.kg} kg${aaa.final ? ' ✔ końcowy' : ''}` : `  → impedancja? p0–p3: ${toHex(aaa.bytes)} = ${aaa.raw} (18 bit: ${aaa.low}; 16 bit: ${aaa.raw & 0xffff})`;
    const c = weightCandidates(bytes, kg(), 0.25);
    if (c.length) note += `  ← możliwa masa: ${c.map(candidateText).join('; ')}`;
    log(`${source} [${bytes.length}] ${hex}${note}`);
  }
  const state = (text) => { $('btState').textContent = text; };

  async function find() {
    try {
      device = await chooseDevice({ optionalServices: SERVICES });
    } catch (e) {
      if (e.name !== 'NotFoundError') log(`Wybór urządzenia: ${e.name} ${e.message}`);
      return;
    }
    log(`Urządzenie: „${device.name || 'bez nazwy'}” id=${device.id}`);
    $('btStop').hidden = false;
    device.addEventListener('gattserverdisconnected', () => { log('Rozłączono.'); state('Rozłączono.'); });

    // Część wag nie pozwala się połączyć, a masę rozgłasza w reklamie Bluetooth.
    try {
      stopWatch = await watchScale(device, {
        onRaw: (company, bytes) => packet(`reklama firma=0x${company.toString(16).padStart(4, '0')}`, bytes),
      });
      log('Nasłuch reklam: włączony.');
    } catch (e) {
      log(e.name === 'NO_WATCH' ? `Nasłuch reklam: brak. ${NO_WATCH_TEXT}` : `Nasłuch reklam: ${e.name} ${e.message}`);
    }
    if (AAA_NAMES.includes(device.name)) {
      log('Waga AAA rozgłasza wynik – bez łączenia. Stań na wadze.');
      state(`Nasłuch: ${device.name}. Stań na wadze.`);
      return;
    }

    try {
      state('Łączenie…');
      const server = await device.gatt.connect();
      state(`Połączono: ${device.name || 'waga'}. Stań na wadze.`);
      const services = await server.getPrimaryServices();
      if (!services.length) log('Brak dostępnych usług (spoza listy).');
      for (const svc of services) {
        log(`Usługa ${shortUuid(svc.uuid)}`);
        let chars = [];
        try { chars = await svc.getCharacteristics(); } catch (e) { log(`  cechy: ${e.name}`); }
        for (const ch of chars) {
          const p = ch.properties;
          const props = ['read', 'write', 'writeWithoutResponse', 'notify', 'indicate'].filter((k) => p[k]).join(',');
          const name = `${shortUuid(svc.uuid)}/${shortUuid(ch.uuid)}`;
          log(`  cecha ${shortUuid(ch.uuid)} (${props})`);
          if (p.read) {
            try { packet(`odczyt ${name}`, new Uint8Array((await ch.readValue()).buffer)); }
            catch (e) { log(`  odczyt ${name}: ${e.name}`); }
          }
          if (p.notify || p.indicate) {
            ch.addEventListener('characteristicvaluechanged', (ev) => packet(name, new Uint8Array(ev.target.value.buffer)));
            try { await ch.startNotifications(); } catch (e) { log(`  powiadomienia ${name}: ${e.name}`); }
          }
        }
      }
      log('Gotowe – stań na wadze i poczekaj na wynik.');
    } catch (e) {
      log(`Połączenie: ${e.name} ${e.message}`);
      state('Nie udało się połączyć – jeśli są pakiety „reklama”, to też wystarczy.');
    }
  }

  function stop() {
    stopWatch?.();
    if (device?.gatt?.connected) device.gatt.disconnect();
  }

  $('btFind').addEventListener('click', find);
  $('btStop').addEventListener('click', stop);
  $('btCopy').addEventListener('click', async () => {
    const text = [`Waga BT, ${navigator.userAgent}`, `Wyświetlacz: ${kg() || '?'} kg`, ...lines].join('\n');
    try { await navigator.clipboard.writeText(text); toast('Skopiowano dziennik'); }
    catch { toast('Nie udało się skopiować – zaznacz tekst ręcznie'); }
  });
  return stop;
}
