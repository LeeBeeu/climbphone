// Ćwiczenia fizjo i zestawy (własne opisy). Rysunek ćwiczenia: FIGS[id] w physio-figs.js.
//
// dose: { sets, hold } – trzymanie (s); { sets, reps } – powtórzenia; { parts: [{ label, secs }] } – odcinki czasu.
// side: 'noga' | 'ręka' – ćwiczenie na każdą stronę osobno. tag: rodzaj ćwiczenia (kolor plakietki).

export const TAGS = {
  stretch: 'Rozciąganie',
  strength: 'Wzmacnianie',
  gait: 'Chód',
  mobility: 'Mobilność',
};

export const EXERCISES = {
  // ---------- Łydki ----------
  'sciana-proste': {
    name: 'Ściana – proste kolano',
    tag: 'stretch',
    steps: [
      'Stań przodem do ściany, dłonie oprzyj o ścianę.',
      'Jedna noga z przodu, druga daleko z tyłu – tylne kolano całkiem proste.',
      'Tylna stopa prosto do przodu, pięta cały czas na podłodze.',
      'Powoli przesuń biodra do ściany, aż poczujesz ciągnięcie w łydce.',
    ],
    dose: { sets: 3, hold: 30 }, side: 'noga', sideNote: 'z tyłu',
  },
  'sciana-ugiete': {
    name: 'Ściana – ugięte kolano',
    tag: 'stretch',
    steps: [
      'Ustaw się jak wyżej, ale tylną nogę postaw bliżej.',
      'Ugnij lekko oba kolana i obniż biodra.',
      'Pięta tylnej nogi zostaje na podłodze.',
      'Ciągnięcie poczujesz nisko – nad piętą (ścięgno Achillesa).',
    ],
    dose: { sets: 3, hold: 30 }, side: 'noga', sideNote: 'z tyłu',
  },
  schodek: {
    name: 'Pięty na schodku',
    tag: 'stretch',
    steps: [
      'Stań przodem stóp na krawędzi stopnia, trzymaj się poręczy.',
      'Pięty wystają za krawędź.',
      'Powoli opuść pięty w dół, poniżej stopnia – i trzymaj.',
      'Bez bujania i podskakiwania.',
    ],
    dose: { sets: 3, hold: 25 },
  },
  recznik: {
    name: 'Ręcznik w siadzie',
    tag: 'stretch',
    steps: [
      'Usiądź na podłodze, nogi proste przed sobą.',
      'Załóż ręcznik (albo pasek) na przód stopy, końce trzymaj w dłoniach.',
      'Kolano zostaje proste – przyciągnij palce stopy do siebie.',
      'Plecy proste, nie garb się.',
    ],
    dose: { sets: 3, hold: 25 }, side: 'noga',
  },
  'palce-sciana': {
    name: 'Unoszenie palców',
    tag: 'strength',
    steps: [
      'Oprzyj plecy i pośladki o ścianę.',
      'Pięty ok. 15–20 cm od ściany.',
      'Unieś przód stóp jak najwyżej, pięty zostają na podłodze.',
      'Zatrzymaj na 2 sekundy i powoli opuść.',
    ],
    dose: { sets: 3, reps: 15 },
  },
  'guma-stopa': {
    name: 'Stopa do siebie z gumą',
    tag: 'strength',
    steps: [
      'Siad, nogi proste. Gumę (mini band) zaczep o nogę stołu albo drugą stopę.',
      'Drugi koniec gumy załóż na grzbiet stopy.',
      'Przyciągnij palce do siebie, pokonując opór gumy.',
      'Powoli wróć. Bez gumy: sam ruch też działa.',
    ],
    dose: { sets: 3, reps: 12 }, side: 'noga',
  },
  'chod-pietach': {
    name: 'Chód na piętach i przetaczanie',
    tag: 'gait',
    steps: [
      'Najpierw idź na samych piętach – palce wysoko w górze.',
      'Potem idź wolno, przetaczając stopę: pięta → środek stopy → odbicie z palców.',
      'Patrz przed siebie, nie na stopy.',
    ],
    dose: { parts: [{ label: 'Chód na piętach', secs: 60 }, { label: 'Pięta → palce', secs: 60 }] },
  },

  // ---------- Palce i przedramiona ----------
  'gumka-palce': {
    name: 'Rozwieranie palców z gumką',
    tag: 'strength',
    steps: [
      'Załóż gumkę (recepturkę albo grubszą gumę) na wszystkie palce i kciuk.',
      'Rozsuń palce szeroko, jak najdalej od siebie.',
      'Zatrzymaj na chwilę i powoli zsuń palce z powrotem.',
      'Ćwiczy mięśnie przeciwne do chwytania – równowaga dla palców wspinacza.',
    ],
    dose: { sets: 3, reps: 15 }, side: 'ręka',
  },
  'rozc-zginacze': {
    name: 'Rozciąganie wewnętrznej strony przedramienia',
    tag: 'stretch',
    steps: [
      'Wyciągnij prostą rękę przed siebie, dłonią do przodu, palcami w dół.',
      'Drugą ręką delikatnie przyciągnij palce do siebie.',
      'Łokieć prosty. Ciągnięcie od dłoni do łokcia, od spodu.',
    ],
    dose: { sets: 2, hold: 30 }, side: 'ręka',
  },
  'rozc-prostowniki': {
    name: 'Rozciąganie wierzchu przedramienia',
    tag: 'stretch',
    steps: [
      'Wyciągnij prostą rękę przed siebie, dłonią w dół.',
      'Zegnij nadgarstek – palce w dół, dłoń zwrócona do ciebie.',
      'Drugą ręką delikatnie dociśnij grzbiet dłoni.',
      'Ciągnięcie poczujesz na wierzchu przedramienia.',
    ],
    dose: { sets: 2, hold: 30 }, side: 'ręka',
  },
  pronacja: {
    name: 'Obroty przedramienia z młotkiem',
    tag: 'strength',
    steps: [
      'Oprzyj przedramię na stole, dłoń za krawędzią.',
      'Trzymaj młotek (albo butelkę) za koniec rączki.',
      'Powoli przechylaj go na jedną i drugą stronę – samym obrotem przedramienia.',
      'Łokieć i przedramię leżą nieruchomo. Za ciężko? Chwyć bliżej główki.',
    ],
    dose: { sets: 3, reps: 12 }, side: 'ręka',
  },

  // ---------- Łokcie ----------
  'eks-prostowniki': {
    name: 'Opuszczanie nadgarstka – dłoń w dół',
    tag: 'strength',
    steps: [
      'Przedramię na stole albo udzie, dłoń w dół, wystaje za krawędź.',
      'W dłoni lekki ciężar – np. butelka wody 0,5 l.',
      'Drugą ręką pomóż podnieść dłoń do góry.',
      'Opuszczaj ją sam(a), bardzo wolno: 3–4 sekundy w dół.',
    ],
    dose: { sets: 3, reps: 15 }, side: 'ręka',
  },
  'eks-zginacze': {
    name: 'Opuszczanie nadgarstka – dłoń do góry',
    tag: 'strength',
    steps: [
      'Jak wyżej, ale dłoń zwrócona do góry.',
      'Podnieś dłoń z ciężarkiem z pomocą drugiej ręki.',
      'Opuszczaj bardzo wolno: 3–4 sekundy w dół.',
      'Lekki ból mięśnia jest w porządku, ostry ból w łokciu – przerwij.',
    ],
    dose: { sets: 3, reps: 15 }, side: 'ręka',
  },

  // ---------- Barki i łopatki ----------
  'rotacja-zewn': {
    name: 'Rotacja na zewnątrz z gumą',
    tag: 'strength',
    steps: [
      'Stań prosto, łokcie przy tułowiu, zgięte pod kątem prostym.',
      'Gumę trzymaj w obu dłoniach przed brzuchem.',
      'Rozsuń dłonie na boki – łokcie cały czas przyklejone do boków.',
      'Ściągnij łopatki lekko do tyłu. Powoli wróć.',
    ],
    dose: { sets: 3, reps: 15 },
  },
  'pompki-lopatkowe': {
    name: 'Pompki łopatkowe',
    tag: 'strength',
    steps: [
      'Podpór na prostych rękach (na kolanach albo na stopach).',
      'Ręce zostają proste przez cały czas.',
      'Opuść klatkę między ramiona – łopatki zbliżają się do siebie.',
      'Odepchnij podłogę – łopatki się rozsuwają, plecy lekko okrągłe.',
    ],
    dose: { sets: 3, reps: 12 },
  },
  'y-lezenie': {
    name: 'Unoszenie rąk w literę Y',
    tag: 'strength',
    steps: [
      'Połóż się na brzuchu, czoło nisko nad podłogą.',
      'Wyciągnij ręce przed siebie w kształt litery Y, kciuki do góry.',
      'Unieś ręce kilka centymetrów, ściągając łopatki w dół i do tyłu.',
      'Zatrzymaj 2 sekundy, powoli opuść.',
    ],
    dose: { sets: 3, reps: 10 },
  },
  drzwi: {
    name: 'Rozciąganie klatki w drzwiach',
    tag: 'stretch',
    steps: [
      'Stań w drzwiach, przedramię oprzyj o framugę – łokieć na wysokości barku.',
      'Zrób mały krok do przodu.',
      'Poczujesz ciągnięcie z przodu barku i klatki.',
      'Nie wypychaj głowy do przodu, brzuch napięty.',
    ],
    dose: { sets: 2, hold: 30 }, side: 'ręka',
  },

  // ---------- Biodra i mobilność ----------
  'zginacz-biodra': {
    name: 'Klęk – rozciąganie przodu biodra',
    tag: 'stretch',
    steps: [
      'Klęknij na jedno kolano (podłóż ręcznik), druga stopa z przodu.',
      'Tułów prosto, napnij lekko pośladek tylnej nogi.',
      'Przesuń biodra do przodu – ciągnięcie z przodu biodra tylnej nogi.',
      'Nie wyginaj pleców w łuk.',
    ],
    dose: { sets: 2, hold: 30 }, side: 'noga', sideNote: 'z tyłu',
  },
  motyl: {
    name: 'Motyl',
    tag: 'stretch',
    steps: [
      'Usiądź, złącz podeszwy stóp, kolana na boki.',
      'Trzymaj stopy dłońmi, plecy proste.',
      'Pozwól kolanom powoli opadać w dół – bez dociskania na siłę.',
      'Przydaje się przy „żabie” i stopniach blisko ściany.',
    ],
    dose: { sets: 3, hold: 30 },
  },
  przysiad: {
    name: 'Głęboki przysiad',
    tag: 'mobility',
    steps: [
      'Stopy na szerokość bioder, palce lekko na zewnątrz.',
      'Zejdź do głębokiego przysiadu – pięty zostają na podłodze.',
      'Łokciami delikatnie rozsuwaj kolana na boki.',
      'Trudno? Trzymaj się framugi albo podłóż coś pod pięty.',
    ],
    dose: { sets: 3, hold: 30 },
  },
  'wysoki-stopien': {
    name: 'Wysoki stopień przy ścianie',
    tag: 'mobility',
    steps: [
      'Stań przodem do ściany, dłonie na ścianie albo na chwytach.',
      'Unieś jedną stopę jak najwyżej i postaw ją na chwycie lub stopniu – blisko ściany.',
      'Biodra blisko ściany, zatrzymaj 3 sekundy.',
      'Wróć i powtórz. Uczy wysokich stopni bez odchylania się.',
    ],
    dose: { sets: 2, reps: 8 }, side: 'noga',
  },
};

export const SETS = [
  {
    id: 'lydki',
    name: 'Łydki – rozciąganie i wzmacnianie',
    short: 'Łydki',
    icon: '🦶',
    desc: 'Luźniejsze łydki i lepszy krok. Codziennie – najlepiej wieczorem albo po treningu.',
    exercises: ['sciana-proste', 'sciana-ugiete', 'schodek', 'recznik', 'palce-sciana', 'guma-stopa', 'chod-pietach'],
    goal: 6, // dni w tygodniu
    rules: [
      'Rozciąganie ma ciągnąć wyraźnie, ale przyjemnie – nigdy ostry, kłujący ból.',
      'Bez bujania i sprężynowania. Spokojny oddech.',
      'Najlepiej po ciepłym prysznicu albo po rozgrzewce.',
      'Na co dzień buty z zapiętkiem – luźne klapki utrwalają szuranie.',
      'Połącz ćwiczenia ze stałym nawykiem, np. zaraz po myciu zębów.',
    ],
    doctor: [
      'po 3–4 tygodniach regularnych ćwiczeń nie ma żadnej poprawy,',
      'boli pięta, kolano, drętwieje stopa albo zdarza się potykanie na płaskim,',
      'sztywna jest tylko jedna noga, pojawia się utykanie, obrzęk albo ból w nocy.',
    ],
  },
  {
    id: 'palce',
    name: 'Palce i przedramiona',
    short: 'Palce',
    icon: '✋',
    desc: 'Mięśnie przeciwne do chwytania i rozciąganie przedramion. Po treningu.',
    exercises: ['gumka-palce', 'rozc-zginacze', 'rozc-prostowniki', 'pronacja'],
    goal: 3,
    rules: ['Ćwiczenia z gumką i młotkiem – powoli i pod kontrolą.', 'Rozciąganie bez bólu, tylko ciągnięcie.'],
  },
  {
    id: 'lokcie',
    name: 'Łokcie – profilaktyka',
    short: 'Łokcie',
    icon: '💪',
    desc: 'Powolne opuszczanie ciężarka wzmacnia ścięgna przy łokciu. 3 razy w tygodniu.',
    exercises: ['eks-prostowniki', 'eks-zginacze', 'pronacja', 'rozc-prostowniki'],
    goal: 3,
    rules: [
      'Liczy się powolne opuszczanie (3–4 s) – podnosisz z pomocą drugiej ręki.',
      'Mały ciężar wystarczy. Lekki ból mięśnia jest OK, ostry ból w łokciu – przerwij.',
      'Ból łokcia trwa dłużej niż 2 tygodnie? Pokaż go fizjoterapeucie.',
    ],
  },
  {
    id: 'barki',
    name: 'Barki i łopatki',
    short: 'Barki',
    icon: '🏋️',
    desc: 'Przeciwwaga dla podciągania: stabilne łopatki i otwarta klatka. 2–3 razy w tygodniu.',
    exercises: ['rotacja-zewn', 'pompki-lopatkowe', 'y-lezenie', 'drzwi'],
    goal: 3,
    rules: ['Ruchy wolne, łopatki pracują świadomie.', 'Ból w barku przy ruchu – zmniejsz zakres albo przerwij.'],
  },
  {
    id: 'biodra',
    name: 'Biodra i mobilność',
    short: 'Biodra',
    icon: '🧘',
    desc: 'Wysokie stopnie, „żaba” i biodra blisko ściany. Po wspinaniu albo w dzień wolny.',
    exercises: ['zginacz-biodra', 'motyl', 'przysiad', 'wysoki-stopien'],
    goal: 3,
    rules: ['Rozciągaj po rozgrzewce albo po wspinaniu.', 'Bez dociskania na siłę – zakres rośnie z czasem.'],
  },
];

export const setById = (id) => SETS.find((s) => s.id === id) || null;
