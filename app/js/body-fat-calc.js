// % tkanki tłuszczowej z impedancji wagi Bluetooth (BIA, pomiar stopa–stopa). Testy: tests/body-fat-calc.test.mjs.
//
// Beztłuszczowa masa ciała (FFM) ze wzoru typu Lukaski: FFM = 0,485·H²/R + 0,338·W + 5,32 [kg],
// H – wzrost [cm], R – impedancja [Ω], W – masa [kg]. Stała przesunięta o −1,17 kg tak, żeby wynik zgadzał się
// z aplikacją Fitdays dla tej samej wagi (dwa porównania przy różnym wzroście w profilu dały tę samą poprawkę,
// co potwierdza współczynnik przy H²/R). Tłuszcz = (W − FFM) / W.

const FFM_OFFSET = 5.32 - 1.17;

/** { fatPct, ffm } albo null, gdy brak danych albo wynik poza rozsądnym zakresem. */
export function bodyFat({ kg, ohm, heightCm }) {
  if (!(kg >= 30 && kg <= 250) || !(ohm >= 200 && ohm <= 1500) || !(heightCm >= 100 && heightCm <= 250)) return null;
  const ffm = 0.485 * (heightCm * heightCm) / ohm + 0.338 * kg + FFM_OFFSET;
  const fatPct = Math.round(((kg - ffm) / kg) * 1000) / 10;
  if (!(fatPct >= 3 && fatPct <= 60)) return null;
  return { fatPct, ffm: Math.round(ffm * 10) / 10 };
}
