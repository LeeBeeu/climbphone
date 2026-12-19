# Konektor ClimbPhone dla Claude

Konektor pozwala Claude (claude.ai, aplikacja na telefonie i komputerze) czytać Twoje dane treningowe
i zapisywać zaplanowane treningi prosto do kalendarza Dziennika. Działa na danych z synchronizacji Firebase,
więc telefon musi być zalogowany w ClimbPhone (Ustawienia → Synchronizacja).

## Co Claude może

| Narzędzie | Co robi |
|---|---|
| `get_profile` | dzisiejsza data, wzrost, skale wycen, cel wagi, rodzaje treningu |
| `list_trainings` | treningi z Dziennika: stan, czas, RPE, notatki, ćwiczenia z seriami, pozycje, drogi/bouldery, sesje timera |
| `list_ascents` | przejścia (wycena, styl, próby, rejon), także te wpisane w treningu |
| `get_weight` | pomiary wagi i % tłuszczu |
| `list_strength_tests` | wyniki testów siły |
| `list_checkins` | tygodniowe check-iny (obciążenie, samopoczucie, motywacja, gotowość) |
| `get_plans` | plany treningowe i ich odhaczenia |
| `plan_training` | zapisuje zaplanowany trening (dziś lub później) – pojawia się w Dzienniku z dopiskiem „🤖 Claude” |
| `update_planned_training`, `delete_planned_training` | zmiana / usunięcie zaplanowanego treningu, tylko przyszłego i bez odhaczonych pozycji |

Konektor nie zmienia ani nie usuwa niczego innego (zrobionych treningów, przejść, wagi).

## Jak to działa

- Kod: [`functions/`](../functions) – Firebase Cloud Functions w projekcie `climbphone-93114`, region `europe-central2` (Warszawa).
  `calc.js` (logika, testy `tests/mcp-calc.test.mjs`), `server.js` (serwer MCP, test `tests/mcp-server.test.mjs`),
  `store.js` (Firestore), `index.js` (funkcja `mcp`).
- Dane czyta i zapisuje w tym samym miejscu co synchronizacja: `users/{uid}/records/{kolekcja~id}`.
  Nowy trening ma `device: 'claude-connector'` i `source: 'claude'`; aplikacja pobiera go przy następnym otwarciu.
- Dostęp chroni token w nagłówku `Authorization: Bearer …`. Token i uid są sekretami w Google Secret Manager,
  nie ma ich w repozytorium. Bez tokenu serwer odpowiada 401.

## Wdrożenie (jednorazowo, ok. 20 minut)

Wszystkie logowania i płatności robisz sam – Claude ich nie wykonuje.

### 1. Plan Blaze

Cloud Functions wymagają planu Blaze. Przy kilku rozmowach dziennie koszt mieści się w darmowych limitach (0 zł).

1. https://console.firebase.google.com → projekt **climbphone-93114** → na dole po lewej **Upgrade** → **Blaze**.
2. Podepnij kartę (np. wirtualną z niskim limitem).
3. Ustaw alert budżetu, np. 5 zł (Google Cloud → Billing → Budgets & alerts). Alert tylko ostrzega e-mailem.

### 2. Twoje uid

Firebase → **Authentication → Users** → skopiuj **User UID** swojego konta Google (to, którym logujesz się w ClimbPhone).

### 3. Wdrożenie z Cloud Shell (przeglądarka, nic nie instalujesz)

1. https://console.cloud.google.com → u góry wybierz projekt **climbphone-93114** → ikona terminala **Activate Cloud Shell** (`>_`).
2. Wklej po kolei:

```bash
git clone https://github.com/LeeBeeu/climbphone.git && cd climbphone
cd functions && npm ci && cd ..
npx firebase-tools login --no-localhost
```

Polecenie logowania pokaże link – otwórz go, zaloguj się kontem Google i wklej kod z powrotem do terminala.

3. Sekrety – token generuje się losowo, uid wklejasz, gdy terminal o nie zapyta:

```bash
openssl rand -hex 32 | npx firebase-tools functions:secrets:set MCP_TOKEN --data-file=-
npx firebase-tools functions:secrets:set MCP_UID
```

4. Wdrożenie (pierwsze trwa kilka minut; jeśli zapyta o włączenie usług Google – potwierdź; jeśli zapyta, ile dni
   trzymać obrazy kontenerów – wpisz `1`):

```bash
npx firebase-tools deploy --only functions
```

Na końcu pojawi się adres funkcji, np. `https://europe-central2-climbphone-93114.cloudfunctions.net/mcp`.

5. Token do wklejenia w Claude:

```bash
npx firebase-tools functions:secrets:access MCP_TOKEN
```

### 4. Dodanie konektora w Claude

1. claude.ai → **Ustawienia → Konektory** (https://claude.ai/customize/connectors) → **Dodaj → Dodaj własny konektor**.
2. Nazwa: `ClimbPhone`, adres: adres funkcji z kroku 3.4 → **Continue**.
3. Sposób logowania: **API key** → wklej token, **Send as: Authorization: Bearer** (sam token, bez słowa Bearer).
   Jeśli okno nie ma „API key”: **No sign-in** → **Request headers** → nazwa `authorization`,
   wartość `Bearer ` + token (ze spacją).
4. **Add**. Konektor działa też w aplikacji Claude na telefonie (to samo konto).

Sprawdzenie: w nowej rozmowie napisz „Jaki był mój ostatni trening w ClimbPhone?”.

## Aktualizacja i bezpieczeństwo

- Nowa wersja kodu: w Cloud Shell `cd climbphone && git pull && cd functions && npm ci && cd .. && npx firebase-tools deploy --only functions`.
- Nowy token (np. gdy wyciekł): `openssl rand -hex 32 | npx firebase-tools functions:secrets:set MCP_TOKEN --data-file=- --force`,
  potem w Claude usuń konektor i dodaj go z nowym tokenem (ustawień konektora nie da się edytować).
- Wyłączenie: `npx firebase-tools functions:delete mcp --region europe-central2`.
- W Claude możesz zablokować pojedyncze narzędzia (np. zapis): Konektory → ClimbPhone → uprawnienia narzędzi → **Blocked**.
