# ClimbPhone – instrukcja dla Claude

Polska aplikacja PWA do treningów wspinaczkowych (waga, timer chwytotablicy, dziennik, testy siły, przejścia,
plany, biblioteka ćwiczeń, synchronizacja). Opublikowana na https://leebeeu.github.io/climbphone/ (GitHub Pages
z publicznego repozytorium LeeBeeu/climbphone), zainstalowana na telefonie (Samsung, Android) użytkownika.

Pełna lista funkcji i ich stan: [docs/specyfikacja.md](docs/specyfikacja.md). Struktura plików: [README.md](README.md).
Synchronizacja: [docs/firebase.md](docs/firebase.md).

## Współpraca z użytkownikiem

- Rozmowa i cały interfejs aplikacji **po polsku**; teksty w aplikacji krótkie, konkretne, bez żargonu.
- Użytkownik testuje na telefonie i potwierdza („Działa na telefonie”). Kolejność pracy: zmiana → testy →
  sprawdzenie w podglądzie (także szerokość 375 px, bez poziomego przewijania) → pytanie o publikację →
  publikacja dopiero po zgodzie („Tak, opublikuj”) → sprawdzenie, że strona ma nową wersję.
- Nigdy nie wpisujemy haseł ani nie logujemy się za użytkownika (Google, Firebase, GitHub) – robi to sam.

## Technika

- Czysty JavaScript (moduły ES), **bez kroku budowania**. Kod w `app/`, testy w `tests/`.
- Router na `location.hash` (`app/js/app.js`, mapa `routes`; `tab` = zakładka dolnego paska: dzis / trening /
  dziennik / postepy / plany; sekcje zakładki w mapie `SECTIONS`). Nowa funkcja = nowa sekcja, nie nowa zakładka.
- Cały stan w jednym obiekcie w localStorage `climbphone.v1` (`app/js/store.js`): `getState()`, `update(mutator)`,
  `normalize()` uzupełnia brakujące pola domyślnymi. Nowa kolekcja = dopisz ją do `defaults()` w store.js
  **i** do `COLLECTIONS`/`MAPS`/`SINGLES` w `app/js/sync-calc.js`, inaczej nie będzie synchronizowana.
- Logika obliczeń w czystych modułach `*-calc.js` (bez DOM) z testami; ekrany w modułach bez `-calc`.
- Testy: `npm test` (= `node --test "tests/*.test.mjs"`; samo `node --test tests/` nie działa). Ok. 163 testy.
- Podgląd: `npm start` (= `node server.cjs`, port 5173); konfiguracja podglądu w `.claude/launch.json`.
- Biblioteka ćwiczeń (`app/js/library-data.js`, ok. 91 ćwiczeń) – opisy **własnymi słowami**; nie kopiujemy
  treści Crimpd ani innych aplikacji (są chronione, a repozytorium jest publiczne).

## Publikacja (GitHub Pages)

1. W `app/sw.js` podbij `VERSION` (np. `'v25'` → `'v26'`) – bez tego telefon nie pobierze nowych plików.
   Każdy nowy plik JS dopisz do listy `ASSETS` w tym samym pliku.
2. Commit z autorem `LeeBeeu <LeeBeeu@users.noreply.github.com>` (adres prywatny nie może trafić do repozytorium):
   `git -c user.name=LeeBeeu -c user.email=LeeBeeu@users.noreply.github.com commit …`
3. `git push` na `main` → workflow `.github/workflows/pages.yml` publikuje folder `app/` (ok. 1 min).
   Bywa błąd GitHuba „No artifacts named github-pages” – workflow sam czeka 30 s i ponawia wdrożenie.
4. Sprawdź, że https://leebeeu.github.io/climbphone/sw.js zawiera nowe `VERSION`. GitHub Pages wysyła
   `Cache-Control: max-age=600`, dlatego service worker pobiera pliki z `cache: 'no-cache'`, a aplikacja
   pokazuje pasek „Jest nowa wersja – Odśwież”.

## Twarde zasady

- **`data/` nigdy nie trafia do repozytorium** (jest w `.gitignore`): prywatne dane użytkownika – eksport
  przejść z 8a.nu, eksport wagi z Libry, plan treningowy w formacie do wklejenia. Nie wpisuj ich treści do plików w repo.
- Repozytorium jest **publiczne**: żadnych adresów e-mail, nazwisk, danych osobowych ani ścieżek z komputera użytkownika.
- **Osobne repozytorium, ale wspólna domena z inną aplikacją użytkownika (Rachunki)**: Rachunki mają własne
  repozytorium (`LeeBeeu/rachunki`), lecz GitHub Pages publikuje oba projekty pod tą samą domeną
  `leebeeu.github.io` (`/climbphone/` i `/rachunki/`). Przeglądarka rozróżnia aplikacje po domenie, nie po
  podkatalogu, więc localStorage i pamięci podręczne service workera są wspólne. Zasada przestanie obowiązywać
  dopiero, gdy któraś aplikacja dostanie własną domenę. Dlatego ClimbPhone rusza wyłącznie
  własne pamięci podręczne (`climbphone-…`, usuwane w `activate` service workera) i własne klucze localStorage
  (`climbphone.*`). Nigdy `localStorage.clear()` ani kasowania cudzych cache'y. Firebase inicjalizujemy z nazwą
  aplikacji `'climbphone'`.

## Synchronizacja (Firebase)

- Projekt Firebase `climbphone-93114` (konfiguracja w `app/js/firebase-config.js` – wartości nie są tajne,
  dostęp chronią reguły `firestore.rules`: każdy widzi tylko `users/{swój uid}/…`).
- Model **local-first**: localStorage jest głównym magazynem, chmura to kopia i most między urządzeniami.
  Rekord = jeden wpis (klucz `kolekcja~id`), wykrywanie zmian po skrócie treści, kolejka niewysłanych zmian
  w `climbphone.sync`, konflikt: wygrywa nowsza zmiana (czas z urządzenia), usunięcia jako znacznik `deleted`.
- **Wysyłanie czeka na pierwsze pełne pobranie z chmury** (`pulled` w `app/js/sync.js`). Bez tego przy
  „Połącz” lokalna wersja wpisu nadpisywała nowszą z chmury – błąd znaleziony i naprawiony w testach.
- Pierwsze logowanie na urządzeniu z danymi, gdy chmura nie jest pusta: okno „Połącz” / „Zastąp danymi z chmury”.
- Zdjęcia (Etap 4) wymagałyby Firebase Storage = płatny plan Blaze – na razie poza zakresem.

## Sposób pracy w tym projekcie (sprawdzone)

- Testy w podglądzie: przed wstawieniem danych testowych zapisz kopię `localStorage['climbphone.v1']`
  (np. pod kluczem `cp.testbackup`) i przywróć ją po teście; dane testowe w chmurze też usuń.
- Edycje plików przez narzędzie Edit albo skrypt Pythona zapisany jako plik. Heredoki w bashu wielokrotnie
  psuły się na wyrażeniach regularnych, backtickach i cudzysłowach (a na Windows także na kodowaniu znaków).
- Pliki docx czytamy skryptem Pythona (zipfile + `word/document.xml`), bez dodatkowych bibliotek.

## Stan i otwarte sprawy (grudzień 2026)

- Wersja v58 (24.12.2026): panel wyboru ćwiczeń (wariant A z gwiazdkami z C). „+ Dodaj ćwiczenie…” w Dzienniku
  (zamiast listy rozwijanej `#exPick`; obsługa w `addPick(val)` – te same wartości lib:/name:/tool:/physio:/__new)
  i w Trening → Najbliższy trening (`#openPicker`; stary wybierak wielokrotny `picker` w session.js nieużywany).
  `picker.js` (panel od dołu, `openPicker({entries, sessions, onPick})`, dodaje od razu, „Gotowe” zamyka),
  `picker-calc.js` (`pickerEntries`, `filterEntries` – bez polskich znaków i myślników, `CHIPS`, `topEntries` –
  5 najczęstszych z 120 dni bez ulubionych, `toggleFav`); ulubione w `settings.pickerFavs` (synchronizowane).
  No-hangi: nazwy zaczynają się od „No-hang –” (jedna ręka, obie ręce – nowe `noHang_two`, szczypanie).
- Wersja v57 (24.12.2026, potwierdzona na telefonie): bloki zwisów w treningu. Dziennik: grupa „⏱ Zwisy z timerem” w wyborze ćwiczeń
  (dowolny protokół albo konkretny – wbudowany/własny), można dodać wiele razy (bez blokady powtórzeń); pozycja
  `{ text: '⏱ nazwa', tool: 'timer', preset: id }` (`timerItem` w journal-calc.js, `preset` zachowuje `cleanItems`;
  z biblioteki `preset: 'lib-<id>'`). ▶ Timer (`data-runtimer`, `runTimerFor`) wybiera protokół i otwiera timer.
  `autoTarget`: najpierw blok z tym samym protokołem (`preset_id` sesji), potem pierwszy otwarty wg `ord`.
  Ikony wpisu w Dzienniku w prawym górnym rogu (`.jl-item`, `--acts`), pozycje na pełną szerokość, mały ▶ Timer.
  Trening → Najbliższy trening: „⏱ Blok zwisów z timerem” w „Dzień z planu, gotowy trening albo blok zwisów”
  (`tm:id`, pozycja z `preset`), w checkliście przycisk „▶ Timer” zamiast ikony ⏱.
- Wersja v56 (19.12.2026, opublikowana; konektor czeka na wdrożenie przez użytkownika): konektor dla Claude (serwer MCP) w `functions/`
  (Firebase Cloud Functions, region europe-central2, wymaga planu Blaze; instrukcja `docs/konektor-claude.md`).
  Narzędzia: get_profile, list_trainings, list_ascents, get_weight, list_strength_tests, list_checkins, get_plans,
  plan_training, update/delete_planned_training (tylko przyszłe, bez odhaczeń). Czyta/zapisuje `users/{uid}/records`
  jak synchronizacja (`device: 'claude-connector'`, trening `source: 'claude'` → w Dzienniku „🤖 Claude”).
  Autoryzacja: stały token w nagłówku `Authorization: Bearer` (sekrety MCP_TOKEN, MCP_UID w Secret Manager – nigdy w repo).
  Logika w `functions/calc.js` (testy `tests/mcp-calc.test.mjs`), serwer `functions/server.js` (test z klientem MCP
  `tests/mcp-server.test.mjs`, pomijany bez `functions/node_modules`). Wdraża użytkownik z Cloud Shell
  (`npx firebase-tools deploy --only functions`). Następnie: wejście REST w formacie Muse na tej samej logice.
- Wersja v55 (18.12.2026): waga bez codziennego wybierania – `rememberedDevice` szuka po id, a gdy Chrome nada wadze
  nowe id, po nazwie (jedno urządzenie o tej nazwie) i zapamiętuje nowe id. Gdy mimo to trzeba wybrać z listy,
  `getScale.hint` mówi dlaczego (brak getDevices → flaga „Web Bluetooth new permissions backend”; pusta lista →
  Chrome nie zapamiętał zgody) i podpowiedź zostaje przy komunikatach ważenia (`hint` w scale-weigher.js).
- Wersja v54 (15.12.2026): przycisk na Dziś = najbliższy trening z kalendarza Dziennika (`todayHero(sessions, today,
  checklistStatus)`: dzisiejszy z pozycjami do odhaczenia albo najwcześniejszy zaplanowany; bez niego – „Brak
  zaplanowanego treningu”, obrys zamiast pomarańczu, link do Dziennika). Najbliższy trening z zakładki Trening
  i dni planu tygodnia nie są już brane pod uwagę.
- Wersja v53 (15.12.2026, potwierdzona na telefonie): Dziś mieści się na ekranie – logo, nazwa i data w górnym pasku zamiast napisu „Dziś”
  (`titleHtml` w mapie `routes`, `todayTitleHtml` w today.js); kafelki niższe, ikona obok tekstu.
- Wersja v52 (15.12.2026, potwierdzona na telefonie): nowy ekran Dziś (wariant B z tablicy projektowej): nagłówek z logo i datą, trzy liczby
  (waga – trend i zmiana 7 dni, tydzień – zrobione treningi i czas, plan – dni zrobione / wszystkie; `planDaysTotal`,
  `weekTotals` w `today-calc.js`), duży przycisk `todayHero` (najbliższy trening → dzisiejszy wpis z pozycjami
  do odhaczenia → następny dzień planu → „Zaplanuj trening”) i 6 kafelków: Zważ się (waga BT od razu), Timer,
  Dopisz trening (`openJournalWith({})`), Dodaj przejście (`openAscentForm` w ascents.js), Fizjo, MoonBoard.
  Karta Fizjo z przyciskami osób zniknęła z Dziś (jest kafelek; przyciski osób są w sekcji Fizjo).
- Wersja v51 – ikona „Szczyt i postęp” (15.12.2026): góra z linią wykresu i zieloną kropką (`app/icons/icon.svg`;
  PNG 192/512 i maskowana 512 – znak w 70% na pełnym tle – wygenerowane z SVG Playwrightem). Inne propozycje logo
  na tablicy projektowej użytkownika (claude.ai). Android podmienia ikonę zainstalowanej aplikacji z opóźnieniem.
- Wersja v50 (13.12.2026, potwierdzona na telefonie): drogi i bouldery w treningu – w formularzu „🧗 Dodaj drogę / boulder” (trudność w skali z ustawień,
  styl OS/FL/RP/TR/GO, nazwa i miejsce opcjonalnie). Pozycja `{ text, done, asc: { id, kind, system, grade, style, name, crag } }`;
  `syncSessionAscents` (journal-calc.js) przy zapisie, odhaczeniu i usunięciu treningu dopisuje / poprawia / usuwa przejście
  o tym samym id z `session: idTreningu` (w Przejściach tag „z treningu”; linia „🧗 Przejścia” w Dzienniku pomija je).
  Pozycje o tej samej nazwie dozwolone (`cleanItems` bez usuwania powtórzeń, formularz bez blokady).
- Wersja v49 (11.12.2026, potwierdzona na telefonie): lista pomiarów wagi w stylu Libry (`listHtml` w `weight.js`, `weight-list-calc.js`: `yearsOf`,
  `monthsWithData`, `monthTrendChange`, `devLevel`, `spanText`): paski lat/miesięcy (`listYear`, skok do `#wm-RRRR-MM`),
  nagłówek miesiąca ze zmianą trendu kg i %, kółko dnia w kolorze odchylenia od trendu (±0,2 kg), „Trend x (±d)”,
  dotknięcie wiersza = edycja, stopka z liczbą pomiarów i czasem prowadzenia. Bez stronicowania (cały rok).
- Wersja v48 (11.12.2026, potwierdzona na telefonie): zbliżanie wykresu wagi dwoma palcami (i kółkiem myszy) – `zoomWin` {start, end} w `weight.js`
  zastąpił `panDays`; `bindPan(el, redraw, onTap, bounds)` śledzi palce (pointer events), okno 5 dni – 12 lat, granice
  od pierwszego pomiaru do dziś/prognozy; przyciski zakresu i „Dziś” zerują `zoomWin`. Na pełnym ekranie `touch-action: none`.
- Wersja v47 (11.12.2026, potwierdzona na telefonie): wykres wagi na cały ekran (⛶, `full` w `weight.js`, klasa `.chart-full`): `requestFullscreen`
  + `screen.orientation.lock('landscape')` (manifest ma `orientation: portrait`, obrót możliwy tylko na pełnym ekranie),
  ↻ poziomo/pionowo, ✕ albo Wstecz (`fullscreenchange`) zamyka; wysokość SVG = wysokość `.chart`. Toast i pasek
  aktualizacji mają z-index ponad nakładką.
- Wersja v46 (10.12.2026, potwierdzona na telefonie): czytelniejszy wykres wagi (wzór Libra/Fitdays). `weight-chart-calc.js`: `METRICS` (waga, % tł.,
  tł. kg, beztł. kg – trend tą samą `buildSeries` na `metricEntries`), `nearestPoint`, `rangeSummary`. W `weight.js`:
  kropki z kreską do trendu (zielone pod / czerwone ponad; dla beztł. odwrotnie), pole pod trendem, dotknięcie = dzień
  (`selDay`, `geo`, `bindPan(el, redraw, onTap)`), pod wykresem podgląd dnia albo podsumowanie zakresu, zakres „Mies.”.
- Wersja v45 (9.12.2026, potwierdzona na telefonie): sesja zapisana osobno (timer, próby, MoonBoard) jako część treningu. Zostaje osobnym wpisem
  z `partOf: idTreningu`; w treningu pozycja `{ text, done: true, part: idSesji }` (`added: true` = dopisana przy dołączaniu).
  `journal-calc.js`: `topSessions` (lista, kalendarz, statystyki Dziennika/Analityki/Dziś liczą tylko główne), `attachSession`/
  `detachSession`, `autoTarget`/`autoAttach` (po zapisie w timerze/próbach/MoonBoard – pozycja z `tool` albo tekst „zwis…”,
  tylko gdy jednoznacznie), `TOOLS`. Dziennik: 🔗 „Dołącz do treningu”, „Odłącz”, grupa „⏱ Zapisze się samo” w wyborze, ▶ Timer.
- Wersja v44 (9.12.2026, opublikowana): % tłuszczu z wagi BT. Ramka impedancji AAA (typ 0xA6): p0–p1 = omy (`decodeAaa` → `ohm`), przychodzi
  1–2 s po wyniku końcowym. `bodyFat` w `body-fat-calc.js`: FFM = 0,485·H²/R + 0,338·W + 5,32 − 1,17 (poprawka do Fitdays,
  potwierdzona dwoma porównaniami przy różnym wzroście). `createWeigher` po zapisie czeka do 8 s na impedancję i dopisuje
  `body_fat_pct`; wymaga `settings.height_cm`. Fitdays liczy też wodę ≈ 0,687·FFM i mięśnie ≈ 0,937·FFM (niewdrożone).
- Wersja v43 (7.12.2026, potwierdzona na telefonie): kopia zapasowa tylko w Ustawieniach (decyzja użytkownika) – bez karty przypomnienia na
  ekranie Dziś i bez ustawienia „Przypominaj o kopii” (`backupReminderHtml` usunięte; `backupStatus` zostaje do daty).
- Wersja v42 (7.12.2026, potwierdzona na telefonie): przebudowa nawigacji, etap 3 z 3 (koniec). Dziennik: przy treningu linia „🧗 Przejścia (n): …”
  z przejściami z tego dnia (`ascentsByDate`/`ascentsSummary` w `journal-calc.js`, kolejność wg `gradeIndex`), także
  w kalendarzu dla dnia bez treningu; bez linków Biblioteka/Analityka (są w Planach/Postępach). Pomoc („Gdzie co jest”),
  napisy w aplikacji, README i specyfikacja opisują nowy układ 5 zakładek.
- Wersja v41 (7.12.2026, potwierdzona na telefonie): przebudowa nawigacji, etap 2 z 3. Ekran „Dziś” (`today.js`, start): karta Waga (dzisiejszy pomiar/trend, waga BT bez dotykania), najbliższy trening, dzisiejsze wpisy dziennika i plan
  tygodnia w kafelkach (`weekPlanStatus` w `today-calc.js`), karta Fizjo (zestawy z przypomnieniem, ✓/▶ osoba; baner
  fizjo nie pokazuje się na Dziś). Postępy = waga | testy | analityka | rekordy (`records.js`, wyjęte z profilu
  w Ustawieniach). Wspólne ważenie BT z zapisem i „Cofnij”: `scale-weigher.js` (`createWeigher`) – Dziś i Waga.
- Wersja v40 (7.12.2026, potwierdzona na telefonie): przebudowa nawigacji, etap 1 z 3. Dolny pasek: Dziś · Trening · Dziennik · Postępy · Plany
  (`tab` w `routes`, app.js). Pasek sekcji nad ekranem (`#subnav`, mapa `SECTIONS`): Trening = trening (najbliższy) |
  timer | proby | moonboard | fizjo; Dziennik = dziennik | przejscia; Postępy = testy | analityka; Plany = plany |
  biblioteka. Sekcja podmienia wpis historii; zakładka pamięta ostatnią sekcję (`lastSection`), drugie dotknięcie →
  pierwsza sekcja. `HOME = 'dzis'` (nav-calc); od v41 `waga` = Postępy → Waga, `ALIASES` puste (miejsce na stare adresy).
  Nowe funkcje = nowa sekcja w istniejącej zakładce, nie nowa zakładka.
- Wersja v39 (7.12.2026, zakończone w v44): ekran testowy wagi pokazuje surowe liczby z ramki impedancji (typ 0xA6; `decodeAaa` zwraca
  `raw`/`low`/`bytes`). W toku: % tłuszczu – użytkownik zbiera 2–3 pomiary boso (dziennik testu + wyniki Fitdays,
  płeć/wiek/wzrost), potem rozpoznanie pola impedancji i własny wzór BIA dopasowany do Fitdays (dane tylko w telefonie).
- Wersja v38 (7.12.2026, potwierdzona na telefonie): ważenie bez dotykania – ekran Waga sam nasłuchuje zapamiętanej wagi (`autoBt` przy otwarciu
  i powrocie z tła, do 5 min) i zapisuje wynik końcowy (`source: 'bluetooth'`) z „Cofnij”; wynik daleko od trendu
  (`validateWeight` – np. syn) tylko do pola. Timer: „📶 Zważ się z obciążeniem” – dociążenie = wynik − dzisiejsza
  masa (`todayWeight`, `addedFromScale` w `scale-bt-calc.js`); bez dzisiejszego pomiaru najpierw ważenie bez
  obciążenia (zapis w Wadze). `bodyWeight()` w timerze bierze dzisiejszy pomiar przed trendem.
- Wersja v37 (7.12.2026, potwierdzona na telefonie): zapamiętana waga – po pierwszym wyborze `climbphone.scaleDevice` ({id, name}),
  potem `navigator.bluetooth.getDevices()` bez okna wyboru (`rememberedDevice` w `scale-bt-read.js`); link „wybierz inną”.
  Bez getDevices (flaga chrome://flags „Web Bluetooth new permissions backend”) – lista jak wcześniej i podpowiedź.
- Wersja v36 (7.12.2026, potwierdzona na telefonie): przycisk „📶 Odczytaj z wagi” na ekranie Waga (`scale-bt-read.js`). Waga użytkownika to
  „AAA002” (Fitdays/iComon): nie przyjmuje połączeń GATT, masę rozgłasza w danych producenta reklamy BLE –
  `decodeAaa` w `scale-bt-calc.js` (bajty 6–11 XOR starszy bajt ID firmy, suma kontrolna, bit końcowego wyniku,
  gramy 18 bitów; opis wg openScale AAAxHandler, kod własny). Wymaga `watchAdvertisements` = w Chrome na Androidzie
  flaga chrome://flags „Experimental Web Platform features”; `optionalManufacturerData` = wszystkie ID firm
  (ID zmienia się, bo jest kluczem XOR). Wynik tylko wpisuje się w pole – zapis przyciskiem „Zapisz wagę”.
- Wersja v35 (7.12.2026): „📶 Waga Bluetooth – test” (`#/wagabt`, Ustawienia → Masa ciała; `scale-bt.js`,
  `scale-bt-calc.js`). Waga Raven z aplikacją Fitdays (iComon) – protokół nieopisany, więc najpierw tryb testowy:
  Web Bluetooth (tylko Chrome), lista usług/cech, powiadomienia i reklamy BLE jako hex, podpowiedź pozycji masy
  (`weightCandidates`), „Kopiuj dziennik”.
- Wersja v34 (7.12.2026, potwierdzona na telefonie): przypomnienie fizjo (np. łydki o 20:00) – karta „⏰ Przypomnienie” w zestawie,
  `settings.physioReminders = {setId: {time}}`. Baner „⏰ Ćwiczenia na dziś” (`showReminderBanner` w app.js,
  `remindersDue` w physio-calc.js) od tej godziny na Waga/Dziennik/Timer/Fizjo dla osób, które dziś nie ćwiczyły;
  przycisk „▶ osoba” = `#/fizjo?zestaw=ID&cw=1&kto=personId`; ✕ ukrywa do jutra (`climbphone.reminderHidden`).
  PWA nie zaplanuje powiadomienia – robi to kalendarz: plik .ics (`reminderIcs`, codziennie, alarm) albo link Google.
- Wersja v33 (6.12.2026, potwierdzona na telefonie): Dziennik – kolejność pozycji ↑↓ (ćwiczenia i pozycje bez serii w jednej liście,
  pole `ord`; `entryOrder`/`moveEntry`/`nextOrd` w `exercises.js`, bez `ord` stary układ). Nowe pozycje zawsze
  nieodhaczone (`done: false`), przycisk „✓ Odhacz wszystko”. Zestaw Fizjo jako punkt treningu (pozycja
  z `physio: setId`, na liście „▶ Ćwicz”); po „Ćwicz ze mną” odhacza się sam (`tickPhysioItem`).
- Wersja v32 (6.12.2026, potwierdzona na telefonie): w Dzienniku po zapisaniu dzisiejszego treningu karta „🩺 Fizjo po treningu”
  (`physioCta` w `journal.js`) – zestawy od razu w trybie „Ćwicz ze mną”; „Dopisz do dziennika” dodaje
  pozycję do najnowszego dzisiejszego treningu. Ikonka 🩺 przy dzisiejszych wpisach na liście.
- Wersja v31 (6.12.2026, potwierdzona na telefonie): sekcja „Fizjo” (Timer → Zwisy | Próby | Fizjo; `#/fizjo`, `#/fizjo?zestaw=ID`,
  `&cw=1` = „Ćwicz ze mną”). Router obsługuje parametry po „?” (`routeName()` w app.js). Zestawy i opisy
  w `physio-data.js` (łydki, palce, łokcie, barki, biodra – własne słowa), animowane rysunki SVG/SMIL
  w `physio-figs.js` (pozy A/B, kinematyka; czerwony = rozciąganie, zielony = wzmacnianie), kroki prowadzenia
  i tracker w `physio-calc.js`. Kolekcja `physioLogs` (dzień zrobiony: osoba + zestaw + data), osoby
  w `settings.physioPeople`, wybrana osoba w `climbphone.physioPerson`, przerwane prowadzenie w
  `climbphone.physioRun`. W repo bez danych zdrowotnych i imion (repo publiczne).
- Wersja v30 (4.12.2026, potwierdzona na telefonie): „Sesja MoonBoard” (`#/moonboard`, przycisk 🌙 w Przejściach; `moonboard.js`,
  `moonboard-calc.js`). Aplikacja MoonBoard nie ma eksportu ani API – wpis ręczny po sesji: problemy (nazwa,
  wycena, Flash/Przejście/Projekt = FL/RP/GO, próby) → Przejścia (rejon „MoonBoard”, sektor „2016 40°”,
  powtórzenie wykrywane po nazwie) + jeden trening „Bouldering” w Dzienniku. Szkic w `climbphone.moonboard`,
  ostatnie ustawienie w `settings.mbSetup`/`mbAngle`.
- Wersja v29 (3.12.2026, potwierdzona na telefonie): przycisk Wstecz na Androidzie – historia płytka (`nav-calc.js`, `history.state.d`):
  na dole zawsze Waga, zakładki dolnego paska podmieniają ekran, podstrony (Biblioteka, Ustawienia…) dokładają
  krok. Z zakładki: Wstecz → Waga → wyjście z aplikacji. Aplikacja nie może sama się zamknąć (`window.close()`).
- Wersja v28 (3.12.2026, potwierdzona na telefonie): kalendarz w dzienniku pokazuje stan treningu
  (`sessionStatus` w `exercises.js`): kropka pełna – zrobiony, połówka – częściowo, pusta – zaplanowany
  albo nieodhaczony; żółta kropka w rogu dnia – do odhaczenia; w widoku tygodnia ✓ / ◐ 1/3 / ○ 0/2 / 📅.
- Wersja v27 (potwierdzona na telefonie): odhaczanie w dzienniku odhacza też plan tygodnia. Pozycje dodane
  z planu mają `src: { planId, week, key }` (zachowywane w `cleanItems`/`cleanExercises`, także we wpisach
  z „Zakończ i zapisz”); `syncPlanChecks(planChecks, prev, next)` przy zapisie, odhaczeniu na liście
  i usunięciu wpisu (usunięcie odznacza). Starsze wpisy bez `src` planu nie ruszają.
- Wersja v26 (potwierdzona na telefonie): w dzienniku pole „📋 Dodaj dzień z planu” – dni planu
  z tygodnia daty treningu; ćwiczenia z seriami do listy ćwiczeń (serie z tekstu „3 × 8”), reszta bez serii
  (`journalFromPlan` w `session-calc.js`).
- Wersja v25: synchronizacja Firebase opublikowana. Domena `leebeeu.github.io` jest już dodana w Firebase
  (Authentication → Authorized domains). Do zrobienia przez użytkownika: pierwsze logowanie na **telefonie**
  (wyśle wszystkie dane do pustej chmury), potem na komputerze z wyborem **„Zastąp danymi z chmury”**.
- Plan treningowy grudzień 2026 – luty 2027 jest w `data/plan-grudzien-luty.txt` (format „Wklej plan z tekstu”).
  Wersja z sesją C (czwartek) i testami boulderowymi na Moonboardzie: `data/plan-grudzien-luty-moonboard.txt`
  (wczytuje się bez błędów; użytkownik wkleja ją sam w Plany → Wklej plan z tekstu).
- Etap 4 (odłożony przez użytkownika): tensjometr Tindeq, sesja wspinania na żywo, GPS, zdjęcia przy drogach.
- Otwarta decyzja: masa mięśniowa z Libry.
