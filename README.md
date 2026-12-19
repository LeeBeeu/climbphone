# ClimbPhone

Aplikacja PWA do treningów wspinaczkowych: timer chwytotablicy, dziennik treningów,
log przejść dróg i boulderów oraz plany treningowe. Czysty HTML/CSS/JavaScript,
bez frameworków i bez kroku budowania.

## Uruchomienie na komputerze

Wymagany Node.js (bez instalowania pakietów).

```bash
npm start
```

Otwórz http://localhost:5173 w przeglądarce.

Testy obliczeń (trend, tempo, prognoza, CSV):

```bash
npm test
```

Specyfikacja funkcjonalna i plan etapów: [docs/specyfikacja.md](docs/specyfikacja.md).

## Struktura

```
app/                  ← cała aplikacja (to wgrywasz na hosting)
  index.html
  manifest.webmanifest  ← nazwa, ikony, tryb pełnoekranowy
  sw.js                 ← service worker (praca offline)
  css/styles.css
  js/app.js             ← nawigacja: 5 zakładek (Dziś, Trening, Dziennik, Postępy, Plany) i pasek sekcji (mapa SECTIONS)
  js/nav-calc.js        ← przycisk Wstecz: płytka historia (na dole Dziś)
  js/today.js           ← ekran Dziś: liczby (waga, tydzień, plan), przycisk treningu na dziś, kafelki akcji (obliczenia: today-calc.js)
  js/weight.js          ← Postępy → Waga (wpis, trend, cel, wykres, lista, CSV)
  js/records.js         ← Postępy → Rekordy wycen
  js/scale-bt*.js       ← waga Bluetooth AAA002 (Fitdays/Raven): odczyt (-read), dekoder (-calc), ekran testu
  js/scale-weigher.js   ← ważenie z wagi BT z zapisem i „Cofnij” (Dziś i Waga), % tłuszczu z impedancji
  js/body-fat-calc.js   ← % tłuszczu z impedancji wagi (wzór dopasowany do Fitdays)
  js/weight-chart-calc.js ← wykres wagi: wskaźniki tłuszczu, dzień pod palcem, podsumowanie zakresu
  js/weight-list-calc.js ← lista pomiarów wagi w stylu Libry (lata, miesiące, kolor dnia)
  js/physio*.js         ← Trening → Fizjo: zestawy, animowane rysunki, „Ćwicz ze mną”, przypomnienia
  js/moonboard*.js      ← Trening → MoonBoard: wpis sesji
  js/journal-calc.js    ← przejścia przy treningach w dzienniku
  js/weight-calc.js     ← obliczenia wagi: trend, tempo, prognoza, zastój
  js/weight-csv.js      ← import CSV z Libry i eksport CSV
  js/load-calc.js       ← obciążenie chwytotablicy w kg i % masy ciała
  js/exercises.js       ← ćwiczenia poza timerem (podciąganie, dipy, martwy ciąg…)
  js/tests.js           ← ekran testów siły (wynik, rekordy, wykres, historia)
  js/tests-calc.js      ← definicje testów siły i obliczenia
  js/plan-calc.js       ← tygodnie, fazy i objętość planów
  js/backup.js          ← eksport kopii i przypomnienie (obliczenia: backup-calc.js)
  js/checkin.js         ← tygodniowy check-in (reguły: checkin-calc.js)
  js/analytics.js       ← ekran Analityka (obliczenia: analytics-calc.js)
  js/library.js         ← biblioteka: ćwiczenia (wbudowane i własne) oraz treningi (dane: library-data.js, typ i cel: library-tags.js, obliczenia: library-calc.js)
  js/attempts.js        ← próby na ścianie: stoper próby i odpoczynku (obliczenia: attempts-calc.js)
  js/calendar-calc.js   ← kalendarz treningów w dzienniku
  js/profile-calc.js    ← profil: najlepsze wyceny, historia rekordów, BMI
  js/weight-stats.js    ← waga: statystyki, zmiany miesięczne, okresy, utrzymanie
  js/store.js           ← zapis danych w localStorage
  js/timer.js           ← timer chwytotablicy
  js/journal.js         ← dziennik treningów
  js/ascents.js         ← przejścia + statystyki
  js/grades.js          ← skale wycen, style, charakter drogi
  js/import8a.js        ← import przejść z 8a.nu
  js/plans.js           ← plany treningowe
  js/settings.js        ← ustawienia, eksport/import
  js/help.js            ← pomoc: jak korzystać z aplikacji (ikona ❓)
  js/session.js         ← najbliższy trening: checklista do odhaczania w trakcie
  js/session-calc.js    ← logika checklisty (plan → pozycje, podsumowanie do dziennika)
  js/plan-import.js     ← plan z tekstu (format PLAN/SZABLON/TYDZIEŃ) → plan w aplikacji
  js/sync.js            ← synchronizacja z Firebase (logowanie Google, wysyłanie/pobieranie) – docs/firebase.md
  js/sync-calc.js       ← rekordy, wykrywanie zmian i łączenie (bez Firebase, testowane)
  js/firebase-config.js ← klucze projektu Firebase (null = synchronizacja wyłączona)
server.cjs            ← lokalny serwer do podglądu
functions/            ← konektor dla Claude (serwer MCP w Firebase Cloud Functions) – docs/konektor-claude.md
firebase.json         ← konfiguracja wdrożenia funkcji (firebase deploy --only functions)
docs/specyfikacja.md  ← specyfikacja funkcjonalna i etapy
tests/                ← testy obliczeń (npm test)
data/8a-ascents.json  ← Twoje przejścia pobrane z 8a.nu (nie trafia na hosting)
tools/8a-export.js    ← skrypt do pobrania aktualnych przejść z 8a.nu
```

## Instalacja na telefonie Samsung

Android pozwala zainstalować PWA tylko z adresu **HTTPS**, więc folder `app/`
trzeba wystawić w internecie (kod źródłowy dalej trzymasz lokalnie). Najprościej:

- **Netlify Drop**: wejdź na https://app.netlify.com/drop i przeciągnij folder `app`.
  Dostaniesz adres `https://…netlify.app`.
- **GitHub Pages**: wrzuć repozytorium na GitHub i włącz Pages dla folderu z aplikacją.

Na telefonie otwórz ten adres w Chrome albo Samsung Internet, potem
menu ⋮ → **Dodaj do ekranu głównego / Zainstaluj aplikację**.

Szybki test bez instalacji: telefon i komputer w tej samej sieci Wi-Fi, `npm start`,
a na telefonie adres „w sieci Wi-Fi” wypisany w konsoli. Uwaga: przez zwykły `http`
aplikacja działa, ale nie da się jej zainstalować ani używać offline.

## Import z 8a.nu

Dziennik przejść używa modelu danych z 8a.nu: rejon i sektor, styl OS/Flash/RP/wędka/próba (go),
liczba prób, ocena gwiazdkowa, soft/hard, FA, powtórzenie, charakter drogi.
Domyślne skale to francuska (drogi) i Font (bouldery), tak jak na 8a.nu.

Twoje przejścia (582, stan na 3.11.2026) są w pliku `data/8a-ascents.json`.
Wczytujesz je w aplikacji: **Ustawienia → Import z 8a.nu**. Ponowny import niczego nie dubluje:
przejścia już zaimportowane są aktualizowane, a nowe dopisywane.

Aktualny plik z 8a.nu pobierzesz tak:
1. Zaloguj się na www.8a.nu i otwórz swój profil (`https://www.8a.nu/user/leszek-bedrejczuk`).
2. Naciśnij F12 i otwórz zakładkę **Console**.
3. Wklej zawartość pliku `tools/8a-export.js` i naciśnij Enter. Pobierze się plik `8a-ascents-RRRR-MM-DD.json`.

8a.nu nie ma oficjalnego API ani eksportu. Skrypt korzysta z tego samego adresu, którego używa
strona profilu, więc po zmianach na 8a.nu może wymagać poprawki.

## Dane

Dane są zapisywane tylko na danym urządzeniu (localStorage przeglądarki).
Komputer i telefon mają osobne dane. Do przenoszenia i kopii zapasowej służy
**Ustawienia → Eksportuj / Importuj** (plik JSON).
