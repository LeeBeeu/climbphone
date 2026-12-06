// Animowane rysunki ćwiczeń fizjo (SVG + SMIL, bez bibliotek). Czyste funkcje zwracające tekst SVG – bez DOM.
//
// Postać to „szkielet” z odcinków: tułów, głowa, ręce i nogi (bliższe ciemniej, dalsze jaśniej). Każdy rysunek ma
// dwie pozy: A (start) i B (ruch / rozciągnięcie); animacja przechodzi A → B, trzyma, wraca. Pozy liczymy z kątów
// (kinematyka prosta) albo z położenia dłoni/stopy (kinematyka odwrotna – np. dłonie oparte o ścianę).
// Kąty kończyn: od pionu w dół, + = do przodu (w prawo). Tułów: od pionu w górę, + = pochylenie do przodu.

const L = { trunk: 40, neck: 12, thigh: 27, shin: 27, foot: 11, upper: 22, fore: 21, head: 8 };
const FLOOR = 140;
const rad = (d) => (d * Math.PI) / 180;
const r1 = (v) => Math.round(v * 10) / 10;
const down = (p, len, a) => [p[0] + len * Math.sin(rad(a)), p[1] + len * Math.cos(rad(a))];
const up = (p, len, a) => [p[0] + len * Math.sin(rad(a)), p[1] - len * Math.cos(rad(a))];

// Kinematyka odwrotna dla dwóch odcinków (ramię–przedramię, udo–goleń): staw pośredni po stronie `bend` (+1 / −1).
export function ik(a, c, l1, l2, bend = 1) {
  const dx = c[0] - a[0];
  const dy = c[1] - a[1];
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const ang = Math.atan2(dy, dx);
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const off = Math.acos(Math.max(-1, Math.min(1, cos))) * bend;
  return [a[0] + l1 * Math.cos(ang - off), a[1] + l1 * Math.sin(ang - off)];
}

/**
 * Poza z opisu. o.hip – położenie biodra; o.trunk – kąt tułowia; o.legF/legB: [udo, goleń, stopa] (kąty od pionu w dół)
 * albo { ankle:[x,y], foot, bend } (IK); o.armF/armB: [ramię, przedramię] albo { hand:[x,y], bend }.
 * o.headTilt – głowa względem tułowia.
 */
export function pose(o) {
  const p = {};
  p.hip = o.hip;
  p.neck = up(o.hip, L.trunk, o.trunk ?? 0);
  p.sh = up(o.hip, L.trunk - 3, o.trunk ?? 0);
  p.head = up(p.neck, L.neck, (o.trunk ?? 0) + (o.headTilt ?? 0));
  const leg = (spec, s) => {
    if (!spec) return;
    if (Array.isArray(spec)) {
      p[`kn${s}`] = down(p.hip, L.thigh, spec[0]);
      p[`an${s}`] = down(p[`kn${s}`], L.shin, spec[1]);
      p[`to${s}`] = down(p[`an${s}`], L.foot, spec[2] ?? 90);
    } else {
      p[`an${s}`] = spec.ankle;
      p[`kn${s}`] = ik(p.hip, spec.ankle, L.thigh, L.shin, spec.bend ?? -1);
      p[`to${s}`] = down(spec.ankle, L.foot, spec.foot ?? 90);
    }
  };
  const arm = (spec, s) => {
    if (!spec) return;
    if (Array.isArray(spec)) {
      p[`el${s}`] = down(p.sh, L.upper, spec[0]);
      p[`ha${s}`] = down(p[`el${s}`], L.fore, spec[1]);
    } else {
      p[`ha${s}`] = spec.hand;
      p[`el${s}`] = ik(p.sh, spec.hand, L.upper, L.fore, spec.bend ?? 1);
    }
  };
  leg(o.legB, 'B'); leg(o.legF, 'F'); arm(o.armB, 'B'); arm(o.armF, 'F');
  return p;
}

// ---------- Rysowanie ----------

const pts = (list) => list.map((q) => `${r1(q[0])},${r1(q[1])}`).join(' ');
const resolve = (pose, ref) => (typeof ref === 'string' ? pose[ref] : ref);

// Animacja: A (chwila), przejście do B, trzymanie B, powrót. dur w sekundach.
function anim(attr, a, b, dur) {
  if (a === b) return '';
  return `<animate attributeName="${attr}" values="${a};${a};${b};${b};${a}" keyTimes="0;.12;.42;.82;1" dur="${dur}s"
    calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1;.45 0 .55 1;.45 0 .55 1" repeatCount="indefinite"/>`;
}

function line(refs, A, B, cls, dur) {
  const ptsA = refs.map((r) => resolve(A, r));
  if (ptsA.some((q) => !q)) return '';
  const a = pts(ptsA);
  const b = B ? pts(refs.map((r) => resolve(B, r))) : a;
  return `<polyline class="${cls}" points="${a}">${anim('points', a, b, dur)}</polyline>`;
}

function circle(ref, A, B, r, cls, dur) {
  const a = resolve(A, ref);
  if (!a) return '';
  const b = B ? resolve(B, ref) : a;
  return `<circle class="${cls}" r="${r}" cx="${r1(a[0])}" cy="${r1(a[1])}">${anim('cx', r1(a[0]), r1(b[0]), dur)}${anim('cy', r1(a[1]), r1(b[1]), dur)}</circle>`;
}

/**
 * Rysunek → SVG.
 * fig: { a: poza A, b: poza B (opcjonalnie), dur, props: [SVG], hl: [[stawy…]] (rozciągany mięsień),
 *        st: [[stawy…]] (wzmacniany mięsień), extra: [{ refs: [stawy albo [x,y]], cls }], note }
 */
export function figureSvg(fig, id = 'f') {
  const A = fig.a || {};
  const B = fig.b || null;
  const dur = fig.dur || 4;
  const L1 = (refs, cls) => line(refs, A, B, cls, dur);
  const body = fig.a ? [
    L1(['sh', 'elB', 'haB'], 'limb far'),
    L1(['hip', 'knB', 'anB', 'toB'], 'limb far'),
    L1(['hip', 'neck'], 'trunk'),
    ...(fig.hl || []).filter((h) => h.far).map((h) => L1(h.refs, 'hl')),
    L1(['hip', 'knF', 'anF', 'toF'], 'limb'),
    L1(['sh', 'elF', 'haF'], 'limb'),
    ...(fig.hl || []).filter((h) => !h.far).map((h) => L1(h.refs, 'hl')),
    ...(fig.st || []).map((h) => L1(h.refs, 'st')),
    circle('head', A, B, L.head, 'head', dur),
  ] : [];
  const extra = (fig.extra || []).map((e) => (e.circle
    ? circle(e.circle, A, B, e.r || 3, e.cls || 'prop-line', dur)
    : L1(e.refs, e.cls || 'prop-line')));
  return `<svg class="fig" viewBox="0 0 240 160" role="img" aria-label="${fig.label || ''}">
    <defs><marker id="ar-${id}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
      <path d="M0 0 10 5 0 10z" class="arrow-head"/></marker></defs>
    ${(fig.props || []).join('').replaceAll('url(#ar)', `url(#ar-${id})`)}
    ${extra.join('')}${body.join('')}
  </svg>`;
}

// ---------- Rekwizyty ----------

const floor = `<line class="floor" x1="6" y1="${FLOOR}" x2="234" y2="${FLOOR}"/>`;
const wall = (x) => `<rect class="wall" x="${x}" y="14" width="10" height="${FLOOR - 14}"/>`;
const wallL = (x) => `<rect class="wall" x="${x - 10}" y="14" width="10" height="${FLOOR - 14}"/>`;
const arrow = (d) => `<path class="arrow" d="${d}" marker-end="url(#ar)"/>`;
const arrow2 = (d) => `<path class="arrow" d="${d}" marker-start="url(#ar)" marker-end="url(#ar)"/>`;
const text = (x, y, t, cls = 'fig-txt') => `<text class="${cls}" x="${x}" y="${y}">${t}</text>`;

// Pozy pomocnicze.
const ANK = FLOOR - 3; // kostka nad podłogą
const standHipY = ANK - L.thigh - L.shin + 0.5;

// ---------- Rysunki ćwiczeń ----------

export const FIGS = {
  // Łydki
  'sciana-proste': (() => {
    const wallX = 196;
    const mk = (hx) => pose({
      hip: [hx, 86], trunk: 28,
      legB: { ankle: [hx + 26, ANK], bend: 1 },
      legF: { ankle: [hx - 34, ANK], bend: 1 },
      armF: { hand: [wallX, 58], bend: -1 }, armB: { hand: [wallX, 62], bend: -1 },
    });
    return {
      a: mk(128), b: mk(140), props: [floor, wall(wallX), arrow('M120 70 L148 70')],
      hl: [{ refs: ['knF', 'anF'] }], dur: 5,
    };
  })(),
  'sciana-ugiete': (() => {
    const wallX = 196;
    const mk = (hx, hy) => pose({
      hip: [hx, hy], trunk: 22,
      legB: { ankle: [hx + 24, ANK], bend: 1 },
      legF: { ankle: [hx - 18, ANK], bend: 1 },
      armF: { hand: [wallX, 64], bend: -1 }, armB: { hand: [wallX, 68], bend: -1 },
    });
    return {
      a: mk(140, 88), b: mk(146, 98), props: [floor, wall(wallX), arrow('M110 96 L110 116')],
      hl: [{ refs: ['knF', 'anF'] }], dur: 5,
    };
  })(),
  schodek: (() => {
    const stepTop = FLOOR - 22;
    const mk = (drop) => {
      const ank = [120 + (drop ? 2.6 : 0), stepTop - 3 + (drop ? 8.4 : 0)];
      return pose({
        hip: [ank[0] - 1, ank[1] - L.thigh - L.shin + 0.5], trunk: 3,
        legF: { ankle: ank, foot: drop ? 140 : 90, bend: 1 },
        legB: { ankle: [ank[0] - 3, ank[1]], foot: drop ? 140 : 90, bend: 1 },
        armF: { hand: [140, 72], bend: 1 },
      });
    };
    return {
      a: mk(false), b: mk(true),
      props: [floor, `<rect class="prop" x="125" y="${stepTop}" width="62" height="22"/>`,
        `<line class="prop-line" x1="140" y1="72" x2="140" y2="${stepTop}"/><line class="prop-line" x1="132" y1="72" x2="182" y2="72"/>`,
        arrow('M100 112 L100 128')],
      hl: [{ refs: ['knF', 'anF'] }], dur: 5,
    };
  })(),
  recznik: (() => {
    const mk = (pull) => pose({
      hip: [70, FLOOR - 6], trunk: pull ? 16 : 8,
      legF: [90, 90, pull ? 195 : 165], legB: [90, 90, pull ? 195 : 165],
      armF: { hand: pull ? [116, 102] : [122, 100], bend: -1 }, armB: { hand: pull ? [114, 104] : [120, 102], bend: -1 },
    });
    const A = mk(false);
    const B = mk(true);
    return {
      a: A, b: B, props: [floor, arrow('M176 112 L162 104')],
      extra: [{ refs: ['haF', 'toF'], cls: 'towel' }],
      hl: [{ refs: ['knF', 'anF'] }], dur: 5,
    };
  })(),
  'palce-sciana': (() => {
    const wallX = 60;
    const mk = (upFoot) => pose({
      hip: [wallX + 10, standHipY + 1], trunk: -7,
      legF: { ankle: [wallX + 22, ANK], foot: upFoot ? 128 : 90, bend: -1 },
      legB: { ankle: [wallX + 20, ANK], foot: upFoot ? 128 : 90, bend: -1 },
      armF: [-4, 4], armB: [-6, 2],
    });
    return {
      a: mk(false), b: mk(true), props: [floor, wallL(wallX), arrow('M112 132 Q118 118 112 110')],
      st: [{ refs: ['knF', 'anF'] }], dur: 3,
    };
  })(),
  'guma-stopa': (() => {
    const mk = (pull) => pose({
      hip: [60, FLOOR - 6], trunk: -4,
      legF: [90, 90, pull ? 200 : 150], legB: [90, 90, pull ? 200 : 150],
      armF: { hand: [40, FLOOR - 4] }, armB: { hand: [44, FLOOR - 4] },
    });
    return {
      a: mk(false), b: mk(true),
      props: [floor, `<rect class="prop" x="200" y="104" width="10" height="${FLOOR - 104}"/>`, arrow('M178 102 L164 96')],
      extra: [{ refs: ['toF', [200, 120]], cls: 'band' }],
      st: [{ refs: ['knF', 'anF'] }], dur: 3,
    };
  })(),
  'chod-pietach': (() => {
    const hipY = standHipY + 1;
    const mk = (s) => pose({
      hip: [120, hipY], trunk: 2,
      legF: { ankle: [120 + 14 * s, ANK - 1], foot: 130, bend: 1 },
      legB: { ankle: [120 - 14 * s, ANK - 1], foot: 130, bend: 1 },
      armF: [-20 * s, -6 * s], armB: [20 * s, 10 * s],
    });
    return {
      a: mk(1), b: mk(-1), props: [floor, arrow('M150 30 L190 30'), text(150, 22, 'na piętach')],
      st: [{ refs: ['knF', 'anF'] }], dur: 2,
    };
  })(),

  // Palce i przedramiona – zbliżenia dłoni (rysunki bez postaci)
  'gumka-palce': (() => {
    const base = [120, 120];
    const fingers = (spread) => [-2, -1, 0, 1, 2].map((i) => {
      const ang = rad(i * (spread ? 20 : 3.5));
      const len = i === 0 ? 62 : Math.abs(i) === 2 ? 48 : 58;
      const root = [base[0] + i * 9, base[1] - 20];
      return [root, [root[0] + Math.sin(ang) * len, root[1] - Math.cos(ang) * len]];
    });
    const A = {}; const B = {};
    fingers(false).forEach(([r, t], i) => { A[`r${i}`] = r; A[`t${i}`] = t; });
    fingers(true).forEach(([r, t], i) => { B[`r${i}`] = r; B[`t${i}`] = t; });
    // kciuk
    A.r5 = [96, 112]; A.t5 = [104, 60]; B.r5 = [96, 112]; B.t5 = [72, 74];
    const band = ['t5', 't0', 't1', 't2', 't3', 't4', 't5'];
    return {
      a: A, b: B, dur: 2.4,
      props: [`<rect class="palm" x="94" y="96" width="52" height="48" rx="14"/>`,
        arrow('M62 52 L44 40'), arrow('M178 52 L196 40')],
      extra: [0, 1, 2, 3, 4, 5].flatMap((i) => [{ refs: [`r${i}`, `t${i}`], cls: 'finger-o' }, { refs: [`r${i}`, `t${i}`], cls: 'finger' }])
        .concat([{ refs: band, cls: 'band' }]),
      st: [],
    };
  })(),
  'rozc-zginacze': forearmStretch({ palmUp: true }),
  'rozc-prostowniki': forearmStretch({ palmUp: false }),
  pronacja: (() => {
    const fist = [120, 104];
    const head = (deg) => {
      const top = [fist[0] + Math.sin(rad(deg)) * 52, fist[1] - Math.cos(rad(deg)) * 52];
      const n = [Math.cos(rad(deg)) * 14, Math.sin(rad(deg)) * 14];
      return { top, h1: [top[0] - n[0], top[1] - n[1]], h2: [top[0] + n[0], top[1] + n[1]],
        bot: [fist[0] - Math.sin(rad(deg)) * 12, fist[1] + Math.cos(rad(deg)) * 12] };
    };
    return {
      a: head(-55), b: head(55), dur: 3,
      props: [`<rect class="prop" x="30" y="122" width="180" height="10"/>`,
        `<rect class="arm-skin" x="40" y="96" width="70" height="20" rx="8"/>`,
        `<circle class="fist" cx="${fist[0]}" cy="${fist[1]}" r="13"/>`,
        arrow2('M70 46 Q120 14 170 46')],
      extra: [{ refs: ['bot', 'top'], cls: 'hammer' }, { refs: ['h1', 'h2'], cls: 'hammer-head' }],
    };
  })(),

  // Łokcie
  'eks-prostowniki': eccentric({ palmDown: true }),
  'eks-zginacze': eccentric({ palmDown: false }),

  // Barki i łopatki
  'rotacja-zewn': (() => {
    // Widok z przodu: łokcie przy tułowiu, przedramiona obracają się na zewnątrz. Przedramię skrócone (perspektywa).
    const mk = (open) => ({
      head: [120, 32], neck: [120, 42], hip: [120, 92], shL: [100, 48], shR: [140, 48],
      elL: [98, 76], elR: [142, 76],
      haL: open ? [70, 80] : [108, 86], haR: open ? [170, 80] : [132, 86],
      hipL: [108, 92], hipR: [132, 92], knL: [106, 116], knR: [134, 116], anL: [106, 138], anR: [134, 138],
    });
    return {
      a: mk(false), b: mk(true), dur: 3,
      props: [floor, arrow('M86 104 L64 98'), arrow('M154 104 L176 98')],
      extra: [
        { refs: ['shL', 'shR'], cls: 'trunk' }, { refs: ['neck', 'hip'], cls: 'trunk' },
        { refs: ['hipL', 'hipR'], cls: 'trunk' },
        { refs: ['hipL', 'knL', 'anL'], cls: 'limb' }, { refs: ['hipR', 'knR', 'anR'], cls: 'limb' },
        { refs: ['shL', 'elL', 'haL'], cls: 'limb' }, { refs: ['shR', 'elR', 'haR'], cls: 'limb' },
        { refs: ['haL', 'haR'], cls: 'band' },
        { refs: ['shL', 'shR'], cls: 'st' },
        { circle: 'head', r: 8, cls: 'head' },
      ],
    };
  })(),
  'pompki-lopatkowe': (() => {
    const mk = (sink) => pose({
      hip: [86, 100 + (sink ? 3 : -3)], trunk: 76 + (sink ? 5 : -5), headTilt: 8,
      legF: { ankle: [36, ANK - 2], foot: 170, bend: 1 }, legB: { ankle: [34, ANK - 2], foot: 170, bend: 1 },
      armF: { hand: [128, FLOOR - 1], bend: 1 }, armB: { hand: [126, FLOOR - 1], bend: 1 },
    });
    const A = mk(true);
    const B = mk(false);
    // Kolana na podłodze: nogi z kolan (prościej – goleń leży).
    return {
      a: A, b: B, dur: 2.6,
      props: [floor, arrow2('M150 60 L150 90'), text(160, 80, 'łopatki')],
      st: [{ refs: ['sh', 'hip'] }],
    };
  })(),
  'y-lezenie': (() => {
    const mk = (lift) => pose({
      hip: [70, FLOOR - 6], trunk: 90, headTilt: lift ? -10 : 0,
      legF: [-90, -90, 0], legB: [-90, -90, 0],
      armF: [lift ? 106 : 92, lift ? 106 : 92], armB: [lift ? 104 : 91, lift ? 104 : 91],
    });
    return {
      a: mk(false), b: mk(true), dur: 3,
      props: [floor, arrow('M214 128 Q222 114 214 100'), text(120, 40, 'kciuki do góry, ręce w Y')],
      st: [{ refs: ['hip', 'sh'] }],
    };
  })(),
  drzwi: (() => {
    const frameX = 96;
    const mk = (lean) => pose({
      hip: [frameX + 14 + lean, standHipY + 1], trunk: 6 + lean / 2,
      legF: { ankle: [frameX + 34 + lean / 2, ANK], bend: 1 }, legB: { ankle: [frameX + 4, ANK], bend: 1 },
      armF: { hand: [frameX + 2, 26], bend: 1 }, armB: [10, 40],
    });
    return {
      a: mk(0), b: mk(12), dur: 5,
      props: [floor, `<rect class="wall" x="${frameX - 6}" y="14" width="6" height="${FLOOR - 14}"/>`,
        arrow('M150 60 L176 60'), text(40, 30, 'framuga')],
      hl: [{ refs: ['sh', 'elF'] }],
    };
  })(),

  // Biodra
  'zginacz-biodra': (() => {
    // Kolano tylnej nogi na podłodze; biodro przesuwa się do przodu, udo odchyla się do tyłu.
    const mk = (t) => {
      const knee = [92, FLOOR - 4];
      const hip = up(knee, L.thigh, t);
      return pose({
        hip, trunk: -3,
        legB: { ankle: [hip[0] + 34, ANK], bend: 1 },
        legF: [-t, -90, -60],
        armF: { hand: [hip[0] + 30, hip[1] - 4], bend: 1 }, armB: [-8, 2],
      });
    };
    return {
      a: mk(10), b: mk(32), dur: 5,
      props: [floor, arrow('M56 100 L80 100')],
      hl: [{ refs: ['hip', 'knF'] }],
    };
  })(),
  motyl: (() => {
    // Widok z przodu: siad, stopy razem, kolana opadają na boki.
    const mk = (low) => ({
      head: [120, 52], neck: [120, 62], hip: [120, 112], shL: [102, 68], shR: [138, 68],
      hipL: [110, 116], hipR: [130, 116], knL: [low ? 70 : 82, low ? 128 : 112], knR: [low ? 170 : 158, low ? 128 : 112],
      ftL: [116, 132], ftR: [124, 132], haL: [114, 128], haR: [126, 128], elL: [98, 98], elR: [142, 98],
    });
    return {
      a: mk(false), b: mk(true), dur: 4,
      props: [floor, arrow('M60 104 L58 126'), arrow('M180 104 L182 126')],
      extra: [
        { refs: ['shL', 'shR'], cls: 'trunk' }, { refs: ['neck', 'hip'], cls: 'trunk' }, { refs: ['hipL', 'hipR'], cls: 'trunk' },
        { refs: ['hipL', 'knL', 'ftL'], cls: 'limb' }, { refs: ['hipR', 'knR', 'ftR'], cls: 'limb' },
        { refs: ['hipL', 'knL'], cls: 'hl' }, { refs: ['hipR', 'knR'], cls: 'hl' },
        { refs: ['shL', 'elL', 'haL'], cls: 'limb' }, { refs: ['shR', 'elR', 'haR'], cls: 'limb' },
        { circle: 'head', r: 8, cls: 'head' },
      ],
    };
  })(),
  przysiad: (() => {
    const mk = (deep) => pose({
      hip: deep ? [108, ANK - 16] : [120, standHipY + 1], trunk: deep ? 34 : 2,
      legF: { ankle: [126, ANK], bend: 1 }, legB: { ankle: [124, ANK], bend: 1 },
      armF: deep ? [70, 80] : [10, 6], armB: deep ? [68, 78] : [-4, 0],
    });
    return {
      a: mk(false), b: mk(true), dur: 5,
      props: [floor, arrow('M80 60 L80 100')],
      hl: [{ refs: ['hip', 'knF'] }],
    };
  })(),
  'wysoki-stopien': (() => {
    const wallX = 176;
    const mk = (high) => pose({
      hip: [high ? 140 : 136, standHipY + 1 - (high ? 3 : 0)], trunk: high ? 6 : 4,
      legB: { ankle: [134, ANK], bend: 1 },
      legF: high ? { ankle: [wallX - 8, 86], foot: 90, bend: 1 } : { ankle: [140, ANK], bend: 1 },
      armF: { hand: [wallX, 40], bend: -1 }, armB: { hand: [wallX, 46], bend: -1 },
    });
    return {
      a: mk(false), b: mk(true), dur: 4,
      props: [floor, wall(wallX), `<ellipse class="hold" cx="${wallX - 2}" cy="92" rx="7" ry="4"/>`,
        `<ellipse class="hold" cx="${wallX - 2}" cy="38" rx="6" ry="4"/>`, arrow('M100 120 Q104 96 126 88')],
      hl: [{ refs: ['hip', 'knB'], far: true }],
    };
  })(),
};

// Rozciąganie przedramienia: ręka prosta, dłoń zginana drugą ręką (zbliżenie z boku).
function forearmStretch({ palmUp }) {
  const elbow = [40, 80];
  const wrist = [140, 80];
  const hand = (deg) => {
    const k = [wrist[0] + Math.sin(rad(deg)) * 26, wrist[1] + Math.cos(rad(deg)) * 26];
    const tip = [wrist[0] + Math.sin(rad(deg)) * 52, wrist[1] + Math.cos(rad(deg)) * 52];
    return { wr: wrist, kn: k, tip, el: elbow, pull: [tip[0] + 18, tip[1] + (palmUp ? -4 : 4)], pul2: [tip[0] + 44, tip[1] + 30] };
  };
  // palmUp (zginacze): palce w dół i do siebie; prostowniki: grzbiet dłoni dociśnięty w dół.
  const A = hand(45);
  const B = hand(-18);
  return {
    a: A, b: B, dur: 4,
    props: [
      text(28, 34, palmUp ? 'dłoń do przodu, palce w dół' : 'dłoń zwinięta, grzbiet w dół'),
      arrow('M210 74 Q214 110 192 128'),
    ],
    extra: [
      { refs: ['el', 'wr'], cls: 'arm-thick' },
      { refs: palmUp ? [[50, 92], [134, 92]] : [[50, 68], [134, 68]], cls: 'hl' },
      { refs: ['wr', 'kn', 'tip'], cls: 'hand' },
      { refs: ['pull', 'pul2'], cls: 'arm-thick far' },
      { circle: 'pull', r: 9, cls: 'fist' },
    ],
  };
}

// Powolne opuszczanie nadgarstka z ciężarkiem; przedramię oparte o stół, dłoń za krawędzią.
function eccentric({ palmDown }) {
  const wrist = [132, 92];
  const hand = (deg) => {
    const k = [wrist[0] + Math.sin(rad(deg)) * 22, wrist[1] + Math.cos(rad(deg)) * 22];
    return { wr: wrist, kn: k, bot: [k[0] + 6 * Math.sin(rad(deg)), k[1] + 6 * Math.cos(rad(deg))] };
  };
  // Start: dłoń uniesiona (ok. 160° = w górę i lekko do przodu), koniec: opuszczona w dół.
  const A = hand(150);
  const B = hand(35);
  return {
    a: A, b: B, dur: 4.5,
    props: [
      `<rect class="prop" x="20" y="104" width="114" height="12"/>`, `<rect class="prop" x="26" y="116" width="8" height="24"/>`,
      floor,
      `<rect class="arm-skin" x="30" y="84" width="104" height="18" rx="8"/>`,
      text(20, 30, palmDown ? 'dłoń w dół' : 'dłoń do góry'),
      text(160, 30, 'w dół: 3–4 s', 'fig-txt strong'),
      arrow('M176 52 Q196 80 178 112'),
    ],
    extra: [
      { refs: palmDown ? [[40, 85], [128, 85]] : [[40, 101], [128, 101]], cls: 'st' },
      { refs: ['wr', 'kn'], cls: 'hand' },
      { circle: 'kn', r: 9, cls: 'fist' },
      { refs: ['kn', 'bot'], cls: 'weight' },
    ],
  };
}
