// The town square: every prop is drawn in code with the low-poly kit. x runs down-right on screen, z down-left.
import * as THREE from 'three';
import { Kit, add, sub, mul, norm, mix, mix3, oval, TAU, rad, rng, clamp, lin } from './kit.js';

const C = {
  tile: ['#96847f', '#8b7a76', '#a08d86', '#918079', '#87756f', '#9b8a86'], seam: '#695a57',
  grass: ['#809b36', '#8aa53c', '#76912f', '#93ad43', '#7c9633'], blade: ['#9cb84a', '#6d8a2c', '#88a63a'], dirt: ['#a98560', '#b38f68', '#9d7a57'],
  stone: ['#97929a', '#8a858d', '#a5a0a6', '#7f7a83'], stoneDeep: '#5f5a63', plaster: '#e8d8b8', plasterDeep: '#d8c5a2',
  timber: '#7a482b', timberDeep: '#5d341f', plank: ['#8d5832', '#7f4d2c', '#99633a'], roof: ['#44699f', '#3b5d92', '#4f77ad', '#365485'], roofDeep: '#2c4674',
  iron: '#4a4750', ironLight: '#67636e', gold: '#e6a534', goldDeep: '#b87a22', red: '#b8493d', cream: '#eedfc3', blue: '#3c3c9c',
  leaf: ['#6b9430', '#7da637', '#5c8429'], leafTop: '#a3c449', pine: ['#4f7a3a', '#5c8a41', '#446c35'], trunk: '#7b4c2f', trunkDeep: '#603822',
  window: '#ffd36b', windowDeep: '#f2a93c', water: '#3f6f8f', apple: '#c7432f', lemon: '#e9bd3a', potion: '#8a45c4', bread: '#d79a52',
};
const pick = (k, list) => list[Math.floor(k.rand() * list.length)];

// ---- parts ---------------------------------------------------------------------------------------------------

const beam = (k, a, b, w, color = C.timber) => {
  const upright = Math.abs(norm(sub(b, a))[1]) > .9;
  k.tube([a, b], [w * .707, w * .707], 4, color, { ref: upright ? [0, 0, 1] : [0, 1, 0] });
};
function stones(k, a, b, y, h, depth, size = .46, colors = C.stone) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.max(1, Math.round(L / size));
  const cuts = Array.from({ length: n + 1 }, (_, i) => i === 0 || i === n ? i / n : (i + (k.rand() - .5) * .45) / n);
  k.at([a[0], y, a[1]], () => {
    for (let i = 0; i < n; i++) {
      const w = (cuts[i + 1] - cuts[i]) * L;
      k.box([cuts[i] * L + w / 2, h / 2, 0], [w - .02, h - .015, depth * (.93 + k.rand() * .12)], pick(k, colors), .035);
    }
  }, [0, Math.atan2(-dz, dx) * 180 / Math.PI, 0]);
}
function planks(k, x0, x1, y0, y1, z, n, thick = .04) {
  for (let i = 0; i < n; i++) { const w = (x1 - x0) / n; k.box([x0 + w * (i + .5), (y0 + y1) / 2, z], [w - .012, y1 - y0, thick], pick(k, C.plank)); }
}
// One tiled slope: from the ridge (a, b) down to the eave (d, c)
function tiles(k, a, b, c, d, rows, cols, thick = .05) {
  const at = (u, v) => mix3(mix3(a, b, u), mix3(d, c, u), v);
  const n = norm([0, 1, 0].map((_, i) => { const e = sub(b, a), f = sub(d, a); return [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]][i]; }));
  const up = n[1] < 0 ? mul(n, -1) : n;
  for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
    const shift = r % 2 ? .5 / cols : 0, u0 = clamp(i / cols + shift - (r % 2 && i === 0 ? shift : 0)), u1 = clamp((i + 1) / cols + shift);
    if (u1 - u0 < .01) continue;
    const v0 = r / rows, v1 = Math.min(1, (r + 1.12) / rows), tip = thick * (1.2 + k.rand() * .8);
    const q = [[u0 + .004, v0], [u1 - .004, v0], [u1 - .004, v1], [u0 + .004, v1]].map(([u, v]) => at(u, v));
    k.loft([q.map(p => add(p, mul(up, -.02))), q.map((p, j) => add(p, mul(up, j < 2 ? .012 : tip)))], pick(k, C.roof), { capA: false });
  }
}
function gable(k, w, d, y, rise, over, side, rows = 6, cols = 9) {
  const hx = w / 2 + side, hz = d / 2 + over, drop = rise * over / (d / 2), top = y + rise + .06;
  tiles(k, [-hx, top, 0], [hx, top, 0], [hx, y - drop + .06, hz], [-hx, y - drop + .06, hz], rows, cols);
  k.loft([[[-hx, top, 0], [hx, top, 0], [hx, y - drop + .06, -hz], [-hx, y - drop + .06, -hz]], [[-hx, top - .06, 0], [hx, top - .06, 0], [hx, y - drop, -hz], [-hx, y - drop, -hz]]], C.roofDeep);
  for (let i = 0; i < cols; i++) k.box([-hx + (i + .5) * 2 * hx / cols, top + .03, 0], [2 * hx / cols - .01, .1, .2], pick(k, C.roof), .03);
  for (const s of [-1, 1]) {
    const x = s * (hx - .04);
    beam(k, [x, top - .1, 0], [x, y - drop - .02, hz - .02], .12, C.timberDeep);
    beam(k, [x, top - .1, 0], [x, y - drop - .02, -hz + .02], .12, C.timberDeep);
  }
}
const glow = (k, fn) => k.with({ mat: 'glow', jitter: .05, lift: 0, grad: null }, fn);

function windowAt(k, x, y, z, w = .62, h = .78, box = true) {
  glow(k, () => {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) k.box([x + (i - .5) * w / 2, y + (j - 1) * h / 3, z + .01], [w / 2 - .025, h / 3 - .025, .03], (i + j) % 2 ? C.window : C.windowDeep);
  });
  k.box([x, y, z - .005], [w + .02, h + .02, .03], C.timberDeep);
  for (const s of [-1, 1]) { k.box([x + s * (w / 2 + .045), y, z + .03], [.09, h + .16, .1], C.timber); k.box([x, y + s * (h / 2 + .045), z + .035], [w + .2, .09, .11], C.timber); }
  if (box) {
    k.box([x, y - h / 2 - .16, z + .14], [w + .12, .16, .24], pick(k, C.plank), .02);
    for (let i = 0; i < 6; i++) {
      const fx = x + (i / 5 - .5) * w, fz = z + .15 + k.rand() * .06;
      k.blob([fx, y - h / 2 - .06, fz], .085, 0, .2, pick(k, C.leaf));
      if (i % 2 === 0) k.blob([fx + .03, y - h / 2 + .02, fz + .06], .035, 0, .1, C.lemon);
    }
  }
}
function door(k, x, z, h = 1.75, w = .92) {
  const r = w / 2, base = .34, spring = base + h - r;
  const arch = (R, y0) => [[-R, y0], [R, y0], ...Array.from({ length: 7 }, (_, i) => [Math.cos(Math.PI * i / 6) * R, spring + Math.sin(Math.PI * i / 6) * R])];
  k.slab(arch(r + .13, base), (u, v, d) => [x + u, v, z + d * .1], C.timber);
  for (let i = 0; i < 5; i++) {
    const u0 = -r + i * w / 5 + .008, u1 = u0 + w / 5 - .016, top = u => spring + Math.sqrt(Math.max(0, r * r - u * u));
    k.slab([[u0, base], [u1, base], [u1, top(u1)], [u0, top(u0)]], (u, v, d) => [x + u, v, z + .1 + d * .035], pick(k, C.plank));
  }
  for (const y of [base + .3, base + 1.05]) k.box([x - .06, y, z + .145], [w - .16, .07, .03], C.iron);
  k.box([x + r - .15, base + .72, z + .16], [.05, .12, .05], C.gold, .012);
  for (let i = 0; i < 3; i++) k.box([x, .055 + i * .11, z + .72 - i * .2], [1.5 - i * .1, .11, .36], pick(k, C.stone), .03);
}

// A timber-framed house. Its front looks along +z.
function house(k, w, d, { doorX = 0, windows = [], sideWindow = true, wall = 2.5, rise = 1.9, chimney = 1, cols = 10 } = {}) {
  const x = w / 2, z = d / 2, base = .42;
  k.with({ grad: [0, 3.2, .84, 1.06] }, () => {
    for (const [a, b] of [[[-x, z], [x, z]], [[x, z], [x, -z]], [[-x, -z], [-x, z]]]) { stones(k, a, b, 0, .23, .3); stones(k, a, b, .22, .22, .26); }
    k.box([0, (base + wall) / 2, 0], [w - .06, wall - base, d - .06], C.plaster);
    // gable ends
    for (const s of [-1, 1]) k.face([[s * (x - .03), wall, z], [s * (x - .03), wall, -z], [s * (x - .03), wall + rise * .96, 0]], C.plasterDeep, [0, wall, 0]);
    const f = z + .0, posts = Math.max(2, Math.round(w / 1.35));
    for (let i = 0; i <= posts; i++) { const px = -x + .06 + i * (w - .12) / posts; if (Math.abs(px - doorX) > .5) beam(k, [px, base, f], [px, wall, f], .16); }
    for (const y of [base + .05, wall - .06]) beam(k, [-x - .05, y, f + .015], [x + .05, y, f + .015], .17);
    beam(k, [-x, 1.62, f], [doorX - .6, 1.62, f], .12); beam(k, [doorX + .6, 1.62, f], [x, 1.62, f], .12);
    for (const s of [-1, 1]) {
      beam(k, [s * (x - .1), .55, f - .01], [s * (x - .75), 1.6, f - .01], .11, C.timberDeep);
      const g = s * (x + .0);
      for (const pz of [-z + .06, -z * .33, z * .33, z - .06]) beam(k, [g, base, pz], [g, wall, pz], .16);
      for (const y of [base + .05, 1.62, wall]) beam(k, [g + s * .015, y, -z - .04], [g + s * .015, y, z + .04], .15);
      beam(k, [g, .55, z - .12], [g, 1.58, z * .36], .11, C.timberDeep); beam(k, [g, .55, -z + .12], [g, 1.58, -z * .36], .11, C.timberDeep);
      beam(k, [g, wall, 0], [g, wall + rise - .1, 0], .15);
      beam(k, [g, wall + .05, z * .62], [g, wall + rise * .55, .04], .11, C.timberDeep); beam(k, [g, wall + .05, -z * .62], [g, wall + rise * .55, -.04], .11, C.timberDeep);
      if (sideWindow) k.at([s * x, 0, 0], () => windowAt(k, 0, 1.55, .04, .6, .74, true), [0, s * 90, 0]);
    }
    door(k, doorX, z - .02);
    for (const wx of windows) windowAt(k, wx, 1.52, z + .03);
  });
  k.with({ grad: [wall - .4, wall + rise, .86, 1.08] }, () => gable(k, w, d, wall, rise, .5, .38, 6, cols));
  if (chimney) k.at([chimney * w * .27, wall + rise * .3, -d * .16], () => {
    for (let i = 0; i < 6; i++) k.box([0, i * .26, 0], [.56 - (i % 2) * .02, .25, .56 - (i % 2) * .02], pick(k, C.stone), .04);
    k.box([0, 1.56, 0], [.7, .14, .7], C.stoneDeep, .04);
  });
}

function barrel(k, r = .34, h = .86) {
  const prof = [[.82, 0], [.97, .28], [1, .5], [.97, .72], [.82, 1]], n = 12;
  for (let j = 0; j < n; j++) {
    const a = j / n * TAU, b = (j + 1) / n * TAU, c = pick(k, C.plank);
    for (let i = 0; i < 4; i++) k.face([[a, i], [b, i], [b, i + 1], [a, i + 1]].map(([t, q]) => [Math.cos(t) * r * prof[q][0], prof[q][1] * h, Math.sin(t) * r * prof[q][0]]), c, [0, h / 2, 0]);
  }
  for (const y of [.1, .3, .7, .9]) { const rr = r * (.86 + .15 * Math.sin(Math.PI * y)) + .014; k.lathe([0, y * h - .03, 0], [[rr, 0], [rr, .06]], n, C.iron); }
  k.lathe([0, h - .02, 0], [[r * .84, 0], [r * .84, .02]], n, C.trunk); k.lathe([0, h - .03, 0], [[r * .74, 0], [r * .74, .04]], n, C.plank[0]);
}
function crate(k, s = .7) {
  k.box([0, s / 2, 0], [s - .06, s - .06, s - .06], C.plank[1]);
  const e = s / 2 - .04;
  for (const y of [.045, s - .045]) for (const q of [-1, 1]) { k.box([0, y, q * e], [s, .09, .08], C.plank[2]); k.box([q * e, y, 0], [.08, .09, s], C.plank[2]); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box([a * e, s / 2, b * e], [.085, s, .085], C.plank[0]);
  beam(k, [-e, .09, e], [e, s - .09, e], .08, C.plank[0]); beam(k, [e, .09, e], [e, s - .09, -e], .08, C.plank[0]);
  for (let i = 0; i < 4; i++) k.box([(i - 1.5) * (s - .1) / 4, s - .01, 0], [(s - .1) / 4 - .012, .04, s - .1], pick(k, C.plank));
}
function tree(k, s = 1, seedColor = 0) {
  k.with({ grad: [0, 1.6 * s, .8, 1.05] }, () => {
    k.loft([oval([0, 0, 0], .34 * s, .34 * s, 7), oval([.02, .25 * s, 0], .22 * s, .2 * s, 7), oval([.05 * s, .85 * s, .02], .16 * s, .16 * s, 7), oval([.02, 1.5 * s, 0], .2 * s, .19 * s, 7)], [C.trunkDeep, C.trunk, C.trunk]);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .4; k.tube([[Math.cos(a) * .12 * s, .24 * s, Math.sin(a) * .12 * s], [Math.cos(a) * .36 * s, .07 * s, Math.sin(a) * .36 * s], [Math.cos(a) * .56 * s, -.02, Math.sin(a) * .56 * s]], [.1 * s, .07 * s, .01], 5, C.trunkDeep, { ref: [0, 1, 0] }); }
    k.tube([[.03, 1.05 * s, 0], [.36 * s, 1.5 * s, .2 * s]], [.08 * s, .06 * s], 5, C.trunk);
  });
  const ball = (x, y, z, r) => k.blob([x * s, y * s, z * s], [r * s, r * .82 * s, r * s], 1, .1, p => { const t = clamp((p[1] / s - 1.3) / 1.9); return t > .72 ? C.leafTop : C.leaf[(seedColor + Math.floor(k.rand() * 2)) % 3]; });
  k.with({ lift: .3, grad: [1.1 * s, 3.1 * s, .74, 1.1], jitter: .08 }, () => { ball(0, 2.25, 0, .98); ball(.72, 1.9, .35, .66); ball(-.68, 1.95, .3, .68); ball(.1, 1.85, .75, .62); ball(-.1, 2.1, -.7, .7); });
}
function pine(k, s = 1) {
  k.lathe([0, 0, 0], [[.17 * s, 0], [.12 * s, .6 * s]], 6, C.trunkDeep);
  k.with({ lift: .3, grad: [.4 * s, 3.2 * s, .72, 1.12], jitter: .08 }, () => { for (let i = 0; i < 4; i++) { const r = (.98 - i * .2) * s, y = (.5 + i * .62) * s; k.loft([oval([0, y, 0], r, r, 8, 2, k.rand()), oval([0, y + .95 * s, 0], .02, .02, 8, 2, .5)], pick(k, C.pine), { capB: false }); } });
}
function bush(k, s = 1, flower) {
  k.with({ lift: .3, grad: [0, .7 * s, .72, 1.1], jitter: .08 }, () => { for (const [x, y, z, r] of [[0, .3, 0, .42], [.34, .22, .1, .3], [-.3, .22, .14, .32], [.05, .2, .34, .28]]) k.blob([x * s, y * s, z * s], [r * s, r * .85 * s, r * s], 1, .12, () => pick(k, C.leaf)); });
  if (flower) for (let i = 0; i < 7; i++) { const a = k.rand() * TAU; k.blob([Math.cos(a) * .32 * s, (.36 + k.rand() * .18) * s, .12 + Math.sin(a) * .28 * s], .045, 0, .1, flower); }
}
const rock = (k, r) => k.with({ lift: .24, jitter: .07 }, () => k.blob([0, r * .3, 0], [r, r * .7, r * .85], 1, .16, () => pick(k, C.stone)));

function well(k) {
  const R = .86;
  k.with({ grad: [0, .8, .82, 1.05] }, () => {
    for (let c = 0; c < 3; c++) for (let i = 0; i < 11; i++) {
      const a0 = (i + (c % 2) * .5 + .02) / 11 * TAU, a1 = (i + (c % 2) * .5 + .98) / 11 * TAU, out = R + (k.rand() - .5) * .04, q = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
      const ring = y => [q(R - .24, a0, y), q(out, a0, y), q(out + .015, (a0 + a1) / 2, y), q(out, a1, y), q(R - .24, a1, y)];
      k.loft([ring(c * .25), ring(c * .25 + .235)], pick(k, C.stone));
    }
    k.with({ grad: null }, () => k.lathe([0, .34, 0], [[R - .22, 0], [R - .22, .02]], 14, C.water));
    for (const s of [-1, 1]) { beam(k, [s * .74, .6, 0], [s * .74, 2.05, 0], .15); beam(k, [s * .74, 1.6, 0], [s * .74, 1.98, .34], .08); }
  });
  k.at([0, 0, 0], () => gable(k, 1.6, 1.2, 1.98, .55, .22, .18, 3, 6));
  k.tube([[-.78, 1.42, 0], [.86, 1.42, 0]], [.055, .055], 6, C.trunk, { ref: [0, 1, 0] });
  k.tube([[-.12, 1.42, 0], [.12, 1.42, 0]], [.085, .085], 7, C.bread, { ref: [0, 1, 0] });
  k.tube([[0, 1.4, 0], [0, 1.02, 0]], [.014, .014], 4, C.bread);
  k.at([0, .72, 0], () => { k.lathe([0, 0, 0], [[.12, 0], [.16, .26]], 9, C.plank[0]); k.lathe([0, .17, 0], [[.152, 0], [.158, .04]], 9, C.iron); k.lathe([0, .255, 0], [[.13, 0], [.13, .008]], 9, C.trunkDeep); });
}

function stall(k) {
  const w = 2.9, d = 1.5;
  for (const x of [-w / 2, w / 2]) { beam(k, [x, 0, d / 2], [x, 1.95, d / 2], .13); beam(k, [x, 0, -d / 2], [x, 2.5, -d / 2], .13); beam(k, [x, 1.9, d / 2], [x, 2.46, -d / 2], .1); }
  k.with({ grad: [0, .9, .8, 1.05] }, () => {
    planks(k, -w / 2, w / 2, .04, .8, d / 2 - .06, 10); k.at([w / 2 - .03, 0, 0], () => planks(k, -d / 2, d / 2, .04, .8, 0, 5), [0, 90, 0]);
    k.box([0, .84, d / 2 - .34], [w + .12, .08, .82], C.plank[2], .02);
  });
  // awning
  const n = 8, hw = w / 2 + .22;
  for (let i = 0; i < n; i++) {
    const x0 = -hw + i * 2 * hw / n, x1 = x0 + 2 * hw / n, col = i % 2 ? C.cream : C.red, zf = d / 2 + .5, zb = -d / 2 - .12, yf = 1.86, yb = 2.62, ym = 2.17, zm = .28;
    const strip = (a, b) => k.loft([[[x0, a[0], a[1]], [x1, a[0], a[1]], [x1, a[0] - .04, a[1]], [x0, a[0] - .04, a[1]]], [[x0, b[0], b[1]], [x1, b[0], b[1]], [x1, b[0] - .04, b[1]], [x0, b[0] - .04, b[1]]]], col);
    k.with({ jitter: .03 }, () => { strip([yb, zb], [ym, zm]); strip([ym, zm], [yf, zf]); k.slab([[x0, yf], [x1, yf], [x1, yf - .2], [(x0 + x1) / 2, yf - .3], [x0, yf - .2]], (u, v, t) => [u, v, zf - .02 + t * .03], col); });
  }
  // produce
  const tray = (x, fn) => k.at([x, .88, d / 2 - .3], () => { k.box([0, .03, 0], [.66, .05, .56], C.plank[1]); for (const s of [-1, 1]) { k.box([0, .08, s * .27], [.7, .15, .04], C.plank[0]); k.box([s * .34, .08, 0], [.04, .15, .56], C.plank[0]); } fn(); }, [14, 0, 0]);
  const fruit = color => () => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k.blob([(i - 1) * .2, .13 + k.rand() * .03, (j - 1) * .165], .095, 1, .05, color); k.blob([.04, .26, .02], .09, 1, .05, color); };
  tray(-1, fruit(C.apple)); tray(-.26, fruit(C.lemon));
  for (const [x, z, c, s] of [[.46, .1, C.potion, 1], [.78, .34, '#3f9c8b', .85], [1.12, .12, C.red, 1.05]]) k.at([x, .88, d / 2 - .5 + z], () => {
    k.lathe([0, 0, 0], [[.09, 0], [.15, .07], [.14, .17], [.05, .25], [.045, .33], [.065, .34]], 8, c); k.lathe([0, .34, 0], [[.045, 0], [.05, .07]], 6, C.bread);
  }, [0, 0, 0], s);
  k.at([.9, .94, d / 2 - .1], () => k.blob([0, 0, 0], [.2, .1, .12], 1, .05, C.bread), [0, 20, 0]);
}

function forge(k) {
  const w = 3.4, d = 2.6;
  for (const [x, z, h] of [[-w / 2, d / 2, 2.1], [w / 2, d / 2, 2.1], [-w / 2, -d / 2, 2.1], [w / 2, -d / 2, 2.1]]) { k.box([x, .12, z], [.34, .24, .34], pick(k, C.stone), .04); beam(k, [x, .2, z], [x, h, z], .17); }
  for (const z of [-d / 2, d / 2]) beam(k, [-w / 2 - .1, 2.06, z], [w / 2 + .1, 2.06, z], .16);
  for (const s of [-1, 1]) { beam(k, [s * w / 2, 2.06, -d / 2 - .1], [s * w / 2, 2.06, d / 2 + .1], .16); beam(k, [s * w / 2, 1.5, d / 2], [s * (w / 2 - .5), 2.02, d / 2], .1); beam(k, [s * w / 2, 2.06, 0], [s * w / 2, 3.0, 0], .13); }
  stones(k, [-w / 2, -d / 2], [w / 2, -d / 2], 0, .3, .26); stones(k, [-w / 2, -d / 2], [w / 2, -d / 2], .3, .28, .24); planks(k, -w / 2, w / 2, .58, 2.0, -d / 2, 12);
  k.with({ grad: [1.7, 3.2, .86, 1.08] }, () => gable(k, w, d, 2.1, 1.05, .4, .3, 5, 8));
  // hearth
  k.at([-.75, 0, -.55], () => {
    for (let c = 0; c < 3; c++) { stones(k, [-.7, .5], [.7, .5], c * .27, .265, .24, .4); stones(k, [.7, .5], [.7, -.45], c * .27, .265, .24, .4); stones(k, [-.7, -.45], [-.7, .5], c * .27, .265, .24, .4); }
    k.box([0, .74, 0], [1.2, .05, .8], C.iron);
    for (let i = 0; i < 16; i++) glow(k, () => k.blob([(k.rand() - .5) * .9, .8, (k.rand() - .5) * .55], .09 + k.rand() * .05, 0, .2, pick(k, ['#ff8a2a', '#ffb53d', '#e0521c'])));
    for (let i = 0; i < 9; i++) k.box([0, 1.5 + i * .27, -.35], [.86 - i * .035, .26, .56 - i * .01], pick(k, C.stone), .04);
    k.box([0, 1.36, -.12], [1.26, .16, .95], C.stoneDeep, .05);
  });
  // anvil on a stump
  k.at([.85, 0, .55], () => {
    k.lathe([0, 0, 0], [[.33, 0], [.28, .12], [.28, .46]], 9, [C.trunkDeep, C.trunk]); k.lathe([0, .455, 0], [[.24, 0], [.24, .015]], 9, C.bread);
    k.box([0, .52, 0], [.36, .1, .26], C.iron, .03); k.box([0, .62, 0], [.22, .14, .16], C.iron, .02); k.box([.02, .76, 0], [.56, .16, .24], C.ironLight, .025);
    k.tube([[-.25, .77, 0], [-.42, .79, 0], [-.56, .81, 0]], [.09, .06, .01], 6, C.ironLight, { ref: [0, 1, 0] });
  }, [0, -24, 0]);
  // tongs, shovel and horseshoes on the back wall
  for (let i = 0; i < 4; i++) { const x = .35 + i * .3; beam(k, [x, 1.72, -d / 2 + .1], [x, 1.05 + (i % 2) * .14, -d / 2 + .1], .035, C.trunk); k.box([x, 1.0 + (i % 2) * .14, -d / 2 + .11], i % 2 ? [.16, .2, .04] : [.09, .14, .05], C.ironLight, .015); }
  beam(k, [.2, 1.76, -d / 2 + .07], [1.45, 1.76, -d / 2 + .07], .07, C.timberDeep);
}

function signpost(k) {
  k.with({ grad: [0, 1.6, .8, 1.05] }, () => beam(k, [0, 0, 0], [0, 1.9, 0], .17));
  k.box([0, 1.93, 0], [.24, .09, .24], C.timberDeep, .03);
  const arrow = (y, turn, L) => k.at([0, y, 0], () => k.slab([[-.28, -.12], [L - .2, -.13], [L, 0], [L - .2, .13], [-.28, .12], [-.2, 0]], (u, v, t) => [u, v, .09 + t * .07], C.plank[2], C.plank[1]), [0, turn, 0]);
  arrow(1.62, 12, 1.0); arrow(1.26, 78, .86);
}
function lantern(k) {
  k.with({ grad: [0, 1.6, .8, 1.05] }, () => { k.box([0, .1, 0], [.3, .2, .3], C.stone[0], .04); beam(k, [0, .15, 0], [0, 2.1, 0], .12, C.timberDeep); });
  beam(k, [0, 2.0, 0], [.42, 2.0, 0], .08, C.timberDeep); beam(k, [0, 1.72, 0], [.26, 1.98, 0], .06, C.timberDeep);
  k.at([.38, 1.6, 0], () => {
    k.box([0, .3, 0], [.03, .12, .03], C.iron); k.lathe([0, .18, 0], [[.17, 0], [.03, .1]], 4, C.iron); k.lathe([0, -.12, 0], [[.12, 0], [.14, .04]], 4, C.iron);
    glow(k, () => k.lathe([0, -.08, 0], [[.105, 0], [.125, .25]], 4, C.window)); for (let i = 0; i < 4; i++) { const a = (i + .5) / 4 * TAU; k.box([Math.cos(a) * .125, .05, Math.sin(a) * .125], [.022, .27, .022], C.iron); }
  });
}
function wall(k, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2.4));
  k.with({ grad: [0, .8, .8, 1.06] }, () => {
    stones(k, a, b, 0, .27, .4, .5); stones(k, a, b, .26, .25, .36, .46); stones(k, a, b, .5, .15, .44, .62);
    for (let i = 0; i <= n; i++) { const p = mix3([a[0], 0, a[1]], [b[0], 0, b[1]], i / n); k.at(p, () => { for (let c = 0; c < 3; c++) k.box([0, .15 + c * .28, 0], [.54 - c * .015, .27, .54 - c * .015], pick(k, C.stone), .05); k.box([0, .93, 0], [.64, .16, .64], C.stone[2], .06); }); }
  });
}
function banner(k) {
  k.box([0, 0, .12], [.86, .06, .06], C.timberDeep);
  k.with({ jitter: .02 }, () => {
    k.slab([[-.36, 0], [.36, 0], [.36, -1.25], [0, -1.5], [-.36, -1.25]], (u, v, t) => [u, v, .1 + t * .03], C.gold);
    k.slab([[-.3, 0], [.3, 0], [.3, -1.21], [0, -1.42], [-.3, -1.21]], (u, v, t) => [u, v, .12 + t * .03], C.blue);
    sun(k, [0, -.66, .15], .1, .26, .02);
  });
}
// The order's sun: a disc and eight rays, lying in the xy plane
function sun(k, c, r, R, t, color = C.gold) {
  k.at(c, () => {
    k.at([0, 0, 0], () => k.lathe([0, 0, 0], [[r, 0], [r * .88, t]], 14, color), [90, 0, 0]);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, q = (d, w) => [Math.sin(a) * d + Math.cos(a) * w, Math.cos(a) * d - Math.sin(a) * w], L = i % 2 ? R * .82 : R; k.slab([q(r * 1.22, 0), q(r * 1.6, r * .3), q(L, 0), q(r * 1.6, -r * .3)], (u, v, d) => [u, v, d * t], color); }
  });
}
function dais(k) {
  for (const [r, y, c] of [[2.05, .12, 1], [1.5, .24, 2]]) {
    const n = r > 2 ? 20 : 16;
    for (let i = 0; i < n; i++) { const a = (i + .02) / n * TAU, b = (i + .98) / n * TAU, q = (d, t, h) => [Math.cos(t) * d, h, Math.sin(t) * d]; k.loft([[q(r - .56, a, 0), q(r, a, 0), q(r, b, 0), q(r - .56, b, 0)], [q(r - .56, a, y), q(r, a, y), q(r, b, y), q(r - .56, b, y)]], C.stone[(i * 7 + c) % 4], { capA: false }); }
  }
  k.lathe([0, 0, 0], [[.97, 0], [.97, .235]], 16, C.stoneDeep);
  k.with({ jitter: .02 }, () => k.at([0, .235, 0], () => sun(k, [0, 0, 0], .5, .95, .014, C.goldDeep), [-90, 0, 0]));
  // plinth
  k.with({ grad: [.2, 1.3, .82, 1.08] }, () => {
    const o = (y, r) => oval([0, y, 0], r, r, 8, 2, .5);
    k.loft([o(.24, .5), o(.38, .5), o(.44, .4), o(.98, .33), o(1.03, .42), o(1.16, .42)], [C.stone[1], C.stone[0], C.stone[2], C.stone[0], C.stone[2]]);
    k.lathe([0, 1.0, 0], [[.4, 0], [.44, .02], [.44, .06], [.4, .08]], 8, C.gold);
  });
}
function brazier(k) {
  k.with({ grad: [0, .8, .82, 1.06] }, () => {
    const o = (y, r) => oval([0, y, 0], r, r, 8, 2, .5);
    k.loft([o(0, .5), o(.14, .5), o(.18, .4), o(.24, .32), o(.62, .28), o(.68, .38), o(.76, .38)], [C.stone[1], C.stone[2], C.stone[0], C.stone[1], C.stone[2], C.stone[0]]);
    k.lathe([0, .74, 0], [[.2, 0], [.38, .1], [.46, .27], [.5, .29], [.5, .33], [.42, .33]], 10, [C.iron, C.iron, C.ironLight, C.ironLight, C.ironLight]);
    for (let i = 0; i < 4; i++) { const a = (i + .5) / 4 * TAU; k.at([Math.cos(a) * .47, 1.04, Math.sin(a) * .47], () => k.lathe([0, 0, 0], [[.05, 0], [.05, .08], [.001, .17]], 5, C.gold)); }
    for (let i = 0; i < 12; i++) k.blob([(k.rand() - .5) * .56, 1.05, (k.rand() - .5) * .56], .1, 0, .2, pick(k, ['#3d3337', '#55474a', '#2f292d']));
  });
}
const RUNES = [
  [[[0, .3], [0, -.3]], [[0, .3], [.16, .14], [0, .02]]], [[[-.13, .3], [-.13, -.3]], [[.13, .3], [.13, -.3]], [[-.13, .1], [.13, -.1]]],
  [[[0, .3], [0, -.3]], [[-.16, .12], [0, .3], [.16, .12]]], [[[-.14, .3], [.14, 0], [-.14, -.3]], [[.02, .12], [.02, -.12]]],
];
function runeMark(k, i, s = .62) {
  for (const line of RUNES[i]) for (let j = 0; j + 1 < line.length; j++) { const [a, b] = [line[j], line[j + 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); k.at([(a[0] + b[0]) / 2 * s, (a[1] + b[1]) / 2 * s, 0], () => k.box([0, 0, 0], [l * s + .03, .05, .03], '#ffffff'), [0, 0, Math.atan2(dy, dx) * 180 / Math.PI]); }
}
function chest(k) {
  k.with({ grad: [0, .6, .84, 1.06] }, () => {
    k.box([0, .2, 0], [.78, .4, .5], C.plank[1], .02);
    k.at([0, .4, 0], () => k.tube([[-.39, 0, 0], [.39, 0, 0]], [[.25, .2], [.25, .2]], 10, C.plank[0], { ref: [0, 1, 0] }));
    for (const x of [-.3, 0, .3]) { k.box([x, .2, 0], [.08, .42, .53], C.goldDeep); k.at([x, .4, 0], () => k.tube([[-.04, 0, 0], [.04, 0, 0]], [[.268, .218], [.268, .218]], 10, C.gold, { ref: [0, 1, 0] })); }
    k.box([0, .36, .27], [.16, .18, .05], C.gold, .02);
  });
}

// ---- ground --------------------------------------------------------------------------------------------------

const paved = (x, z, r) => {
  const m = Math.max(Math.abs(x), Math.abs(z));
  if (m < 6) return true;
  if (m < 8) return r < (m < 7 ? .86 : .4) && Math.min(Math.abs(x), Math.abs(z)) < 7;
  return (x > 0 && Math.abs(z) < 1.6 && r < 1.25 - x / 22) || (z > 0 && Math.abs(x) < 1.6 && r < 1.25 - z / 22);
};
const dirt = (x, z) => {
  const m = Math.max(Math.abs(x), Math.abs(z));
  return m < 7.6 || (x > 0 && Math.abs(z) < 2.1) || (z > 0 && Math.abs(x) < 2.1) || Math.hypot(x + 8, z + 4.4) < 1.7 || Math.hypot(x - 3.6, z + 8) < 1.7 || (Math.abs(x + 8.3) < 2.2 && Math.abs(z - 3.6) < 2);
};
function ground(k) {
  const N = 27, h = new Map(), at = (i, j) => { const key = `${i},${j}`; if (!h.has(key)) h.set(key, [i + (dirt(i, j) ? 0 : (k.rand() - .5) * .5), (dirt(i, j) ? -.03 : -.03 + k.rand() * .045), j + (dirt(i, j) ? 0 : (k.rand() - .5) * .5)]); return h.get(key); };
  k.with({ lift: .0, jitter: .035 }, () => {
    for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
      const mid = [i + .5, 0, j + .5], d = dirt(mid[0], mid[2]), inside = Math.max(Math.abs(mid[0]), Math.abs(mid[2])) < 7;
      const tone = Math.sin(i * .55 + Math.sin(j * .4) * 2) + Math.sin(j * .7) * .7, c = inside ? C.seam : d ? C.dirt : [C.grass[tone > .8 ? 3 : tone > 0 ? 1 : tone > -.8 ? 0 : 2], C.grass[tone > .3 ? 1 : 4]];
      const col = () => typeof c === 'string' ? c : pick(k, c), P = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], below = [mid[0], -5, mid[2]];
      if ((i + j) & 1) { k.face([P[0], P[1], P[2]], col(), below); k.face([P[0], P[2], P[3]], col(), below); } else { k.face([P[0], P[1], P[3]], col(), below); k.face([P[1], P[2], P[3]], col(), below); }
    }
  });
  // flagstones
  k.with({ lift: 0, jitter: .045 }, () => {
    for (let i = -14; i < 14; i++) for (let j = -14; j < 14; j++) {
      const x = i + .5, z = j + .5, r = k.rand();
      if (!paved(x, z, r) || Math.hypot(x, z) < 1.3) continue;
      const y = -.012 + k.rand() * .014, split = k.rand(), g = .035, c = pick(k, C.tile), e = .035;
      const stone = (x0, x1, z0, z1, col) => { const o = s => [[x0 + g / 2 + s, z0 + g / 2 + s], [x1 - g / 2 - s, z0 + g / 2 + s], [x1 - g / 2 - s, z1 - g / 2 - s], [x0 + g / 2 + s, z1 - g / 2 - s]]; k.loft([o(0).map(([a, b]) => [a, y - .04, b]), o(e).map(([a, b]) => [a, y, b])], col, { capA: false }); };
      if (split < .12) { stone(i, i + .5, j, j + 1, c); stone(i + .5, i + 1, j, j + 1, pick(k, C.tile)); } else if (split < .24) { stone(i, i + 1, j, j + .5, c); stone(i, i + 1, j + .5, j + 1, pick(k, C.tile)); } else stone(i, i + 1, j, j + 1, c);
    }
  });
  // tufts and flowers, only ever seen from the camera's side
  const toCam = norm([1, .6, 1]);
  k.with({ lift: 0, jitter: .06 }, () => {
    for (let n = 0; n < 1500; n++) {
      const x = (k.rand() - .5) * 46, z = (k.rand() - .5) * 46, edge = Math.max(Math.abs(x), Math.abs(z));
      if (dirt(x, z) && !(edge > 6.6 && edge < 7.6 && k.rand() < .4)) continue;
      const s = .1 + k.rand() * .13, c = pick(k, C.blade), blades = 3 + Math.floor(k.rand() * 3);
      for (let b = 0; b < blades; b++) { const u = (b - (blades - 1) / 2) * s * .5, w = s * .2, lean = u * .9; k.face([[x + u - w, -.02, z - u + w], [x + u + w, -.02, z - u - w], [x + u + lean, s * (1.25 - Math.abs(u) * 2), z - u - lean]], c, sub([x, 0, z], mul(toCam, 3))); }
      if (k.rand() < .1 && edge > 7.5) for (let f = 0; f < 3; f++) { const fx = x + (k.rand() - .5) * .4, fz = z + (k.rand() - .5) * .4; k.blob([fx, .12, fz], .045, 0, .1, k.rand() < .6 ? C.lemon : C.cream); }
    }
  });
}

// ---- assembly ------------------------------------------------------------------------------------------------

// On the axes, the four fires form a tall-enough, narrow-enough diamond on screen to fit a phone held upright.
export const BRAZIERS = [[0, -4.7], [4.7, 0], [0, 4.7], [-4.7, 0]];
export const HALF = 7.3; // how far out the hero may walk

export function meshes(k, mats, name) {
  const group = new THREE.Group();
  group.name = name;
  for (const [mat, g] of Object.entries(k.groups)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(g.col, 3));
    const m = new THREE.Mesh(geo, mats[mat]);
    m.castShadow = mat === 'matte'; m.receiveShadow = mat === 'matte';
    group.add(m);
  }
  return group;
}

export function buildTown(mats) {
  const town = new THREE.Group(), solids = [], fades = [], lamps = [], smokes = [];
  const k = new Kit(11);
  const circle = (x, z, r) => solids.push({ x, z, r });
  const block = (x, z, hw, hd) => solids.push({ x, z, hw, hd });
  const put = (fn, x, z, turn = 0, s = 1) => k.at([x, 0, z], () => fn(k), [0, turn, 0], s);

  const floor = new Kit(5);
  ground(floor);
  const floorMesh = meshes(floor, mats, 'ground');
  floorMesh.traverse(m => { m.castShadow = false; });
  town.add(floorMesh);

  // far left: the inn, its front to the square
  put(q => { house(q, 5.4, 3.8, { doorX: -.2, windows: [-1.75, 1.6], chimney: -1 }); q.at([2.35, 2.2, 1.95], () => banner(q), [0, 0, 0], .8); }, -10, -4.4, 90);
  block(-10, -4.4, 2.05, 2.9); circle(-7.95, -4.2, .75);
  // far right: the second house
  put(q => house(q, 5.8, 3.6, { doorX: .3, windows: [-1.75, 2.0], chimney: 1, rise: 1.8 }), 3.4, -10, 0);
  block(3.4, -10, 3.1, 1.95); circle(3.7, -8, .75);
  put(forge, -9.2, 3.5, 90); block(-10.1, 3.5, 1.0, 1.9); circle(-8.65, 2.65, .5); circle(-7.9, 5.2, .22); circle(-7.9, 1.8, .22);
  put(stall, -2.3, -7.7, 0); block(-2.3, -7.6, 1.65, .85);
  put(well, -7.0, 8.0, 35); circle(-7.0, 8.0, 1.0);
  put(dais, 0, 0); circle(0, 0, .5);
  put(signpost, 8.9, 2.5, 0); circle(8.9, 2.5, .22);

  for (const [x, z, t] of [[-7.55, -7.4, 0], [-6.85, -7.75, 20], [.1, -8.2, 0], [7.1, -8.6, 10], [7.8, -8.2, 40], [-7.6, .55, 0]]) { put(barrel, x, z, t); circle(x, z, .38); }
  for (const [x, z, t, s] of [[-4.75, -8.0, 8, .8], [-4.65, -7.2, -14, .62], [8.5, -9.1, 20, .85]]) { put(q => crate(q, s), x, z, t); circle(x, z, s * .6); }
  k.at([-4.75, .8, -8.05], () => crate(k, .5), [0, 30, 0]);
  put(chest, 9.7, -6.3, -30); circle(9.7, -6.3, .5);

  for (const [x, z, t] of [[-6.6, -6.4, 45], [7.5, -5.9, 135], [-6.4, 6.5, -40]]) { put(lantern, x, z, t); circle(x, z, .24); const a = rad(t); lamps.push([x + Math.cos(a) * .38, 1.65, z - Math.sin(a) * .38]); }
  lamps.push([-8.0, 1.5, -6.2], [-8.0, 1.5, -2.7], [1.7, 1.5, -8.0], [5.4, 1.5, -8.0]);
  smokes.push([-10.6, 5.4, -3], [5, 5.4, -10.6], [-10.4, 4.1, 4.3]);

  wall(k, [11.6, 3.4], [11.6, 11.4]); wall(k, [11.6, 11.4], [3.4, 11.6]); wall(k, [11.6, -3.2], [11.6, -9.5]); wall(k, [-3.2, 11.6], [-10.4, 11.6]);

  for (const [x, z, s, f] of [[-7.6, -.9, .8, C.cream], [-.6, -9.3, .9, null], [6.9, -9.9, .9, C.red], [9.8, 9.8, 1, C.lemon], [10.3, 4.3, .8, null], [4.6, 10.4, .9, C.cream], [-4.4, 10.5, .9, null], [10.4, -3.9, .8, C.lemon], [-9.6, 6.9, .8, null]]) { put(q => bush(q, s, f), x, z, k.rand() * 360); circle(x, z, .5 * s); }
  for (const [x, z, r] of [[8.4, 6.6, .3], [-5.2, 8.9, .34], [6.4, 9.2, .22], [9.6, .1, .2], [-8.6, 9.9, .4], [9.9, 8.3, .4]]) { put(q => rock(q, r), x, z, k.rand() * 360); if (r > .25) circle(x, z, r); }

  // woods around the square; low growth on the near side so nothing hides the view
  const seed = rng(21);
  for (let i = 0; i < 150; i++) {
    const x = (seed() - .5) * 50, z = (seed() - .5) * 50, out = Math.max(Math.abs(x), Math.abs(z));
    if (out < 13.6 || (x > 0 && Math.abs(z) < 2.6) || (z > 0 && Math.abs(x) < 2.6)) continue;
    if (Math.hypot(x + 10, z + 4.4) < 4.4 || Math.hypot(x - 3.4, z + 10) < 4.6) continue;
    const near = x + z > 15 || x > 12.5 && z > -4 || z > 12.5 && x > -4, t = seed() * 360, s = .85 + seed() * .4;
    if (near && seed() < .75) put(q => bush(q, .8 + seed() * .6, null), x, z, t); else if (!near) put(seed() < .45 ? q => pine(q, s * 1.15) : q => tree(q, s, i % 3), x, z, t);
  }
  for (const [x, z, s] of [[-9.8, -9.6, 1.25], [-5.6, -11.6, 1.1], [-12.4, -.4, 1.1], [9.2, -12.4, 1.15], [-13.6, 6.5, 1.1]]) put(q => tree(q, s, 1), x, z, 40);
  circle(-9.8, -9.6, .5);
  town.add(meshes(k, mats, 'props'));

  // trees that can stand between the camera and the hero are separate, so they can turn see-through
  for (const [x, z, s, t] of [[9.4, -8.0, 1.0, 10], [9.2, 5.6, .95, 200], [1.9, 9.6, .9, 80], [-2.6, 9.4, 1.0, 140]]) {
    const q = new Kit(Math.round(x * 31 + z * 7) + 400), own = { ...mats, matte: mats.matte.clone() };
    q.at([0, 0, 0], () => tree(q, s, 0), [0, t, 0]);
    const g = meshes(q, own, 'tree'); g.position.set(x, 0, z); town.add(g);
    circle(x, z, .42 * s); fades.push({ mesh: g, mat: own.matte, x, z, r: 1.45 * s, y0: .9 * s, y1: 3.2 * s });
  }

  const braziers = BRAZIERS.map(([x, z], i) => {
    const q = new Kit(60 + i); brazier(q);
    const g = meshes(q, mats, 'brazier'), r = new Kit(1), mark = new THREE.MeshBasicMaterial({ color: '#5a4a48' });
    // the rune is cut into the two faces that look at the camera
    r.jitter = 0; r.lift = 0;
    for (const a of [22.5, 67.5]) r.at([Math.sin(rad(a)) * .285, .43, Math.cos(rad(a)) * .285], () => runeMark(r, i, .52), [0, a, 0]);
    const m = meshes(r, { matte: mark }, 'rune'); m.traverse(o => { o.castShadow = o.receiveShadow = false; if (o.geometry) o.geometry.deleteAttribute('color'); });
    g.add(m); g.position.set(x, 0, z); town.add(g); circle(x, z, .5);
    return { x, z, group: g, mark, lit: false, heat: 0 };
  });

  // the sun that wakes over the shrine
  const s = new Kit(3); s.jitter = .03;
  for (const side of [0, 180]) s.at([0, 0, 0], () => { sun(s, [0, 0, .035], .23, .62, .035); }, [0, side, 0]);
  s.at([0, 0, -.035], () => s.lathe([0, 0, 0], [[.3, 0], [.32, .02], [.32, .05], [.3, .07]], 16, C.goldDeep), [90, 0, 0]);
  const sunMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ff9a1c', emissiveIntensity: 0 });
  const disc = meshes(s, { matte: sunMat }, 'sun'); disc.position.set(0, 1.78, 0); town.add(disc);

  return { town, solids, fades, lamps, smokes, braziers, sun: { disc, mat: sunMat } };
}

// A gloom: a scrap of night with eyes. Body and eyes are separate so both can be drawn as instances.
export function gloomParts() {
  const body = new Kit(17), eyes = new Kit(2), dark = ['#5b3f96', '#4e3585', '#6a4bab'];
  body.with({ lift: .35, jitter: .09, grad: [0, .8, .62, 1.2] }, () => {
    const o = (x, y, z, r) => oval([x, y, z], r, r, 7);
    body.loft([o(0, .1, 0, .2), o(0, .2, 0, .3), o(0, .38, 0, .31), o(0, .54, -.02, .2), o(.02, .68, -.08, .1), o(.05, .8, -.2, .01)], dark);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .3; body.tube([[Math.cos(a) * .19, .2, Math.sin(a) * .19], [Math.cos(a) * .23, .06, Math.sin(a) * .23], [Math.cos(a) * .3, -.05, Math.sin(a) * .3]], [.1, .07, .005], 5, dark[i % 3], { ref: [0, 1, 0] }); }
    for (const s of [-1, 1]) body.tube([[s * .27, .36, .08], [s * .4, .33, .2], [s * .44, .4, .32]], [.07, .055, .01], 5, dark[2], { ref: [0, 1, 0] });
  });
  eyes.with({ jitter: 0, lift: 0 }, () => { for (const s of [-1, 1]) eyes.slab([[s * .05, .34], [s * .19, .41], [s * .17, .5], [s * .07, .44]], (u, v, d) => [u, v, .235 + d * .06 - Math.abs(u) * .25], '#ffffff'); });
  return [body, eyes].map(k => meshes(k, { matte: null }, 'gloom').children[0].geometry);
}

export function buildChicken(mats, brown) {
  const body = new Kit(9), leg = new Kit(2), white = brown ? '#b8743c' : '#f3ece0', dark = brown ? '#8a4f27' : '#d9cdb9';
  body.with({ lift: .2, jitter: .05 }, () => {
    body.loft([oval([0, .13, .0], .06, .09, 7), oval([0, .19, -.01], .115, .16, 7), oval([0, .27, -.02], .115, .17, 7), oval([0, .33, .01], .07, .1, 7)], [dark, white, white]);
    body.lock([[0, .27, -.13], [0, .36, -.21], [0, .44, -.24]], [.06, .055, 0], .03, dark, [1, 0, 0]);
    for (const s of [-1, 1]) body.lock([[s * .11, .28, .06], [s * .125, .24, -.05], [s * .1, .2, -.15]], [.05, .06, 0], .02, dark, [1, 0, 0]);
    body.tube([[0, .29, .08], [0, .38, .12], [0, .46, .13], [0, .5, .13]], [.07, .055, .055, .02], 6, white, { ref: [0, 0, 1] });
    body.tube([[0, .435, .17], [0, .42, .24]], [.024, .003], 4, '#e8a22e', { ref: [0, 1, 0] });
    body.box([0, .52, .13], [.022, .06, .09], '#c93a2c', .008); body.box([0, .385, .185], [.02, .05, .02], '#c93a2c');
    for (const s of [-1, 1]) body.box([s * .052, .45, .155], [.014, .022, .022], '#1d1614');
  });
  leg.tube([[0, 0, 0], [0, -.13, 0]], [.014, .012], 4, '#e8a22e'); leg.box([0, -.135, .025], [.06, .012, .075], '#e8a22e');
  const g = new THREE.Group(), b = meshes(body, mats, 'hen'), legs = [-1, 1].map(s => { const l = meshes(leg, mats, 'leg'); l.position.set(s * .05, .145, 0); return l; });
  g.add(b, ...legs);
  return { group: g, body: b, legs };
}
