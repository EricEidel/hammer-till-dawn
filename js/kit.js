// A small low-poly modelling kit. It collects flat-shaded, vertex-coloured triangles, optionally with bone weights.
// No three.js in here, so the same file builds the town in the browser and the hero in Node.

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const smooth = (lo, hi, v) => { const t = clamp((v - lo) / (hi - lo)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export const rad = d => d * Math.PI / 180;

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// '#rrggbb' to linear light, which is what vertex colours are read as
const cache = new Map();
export function lin(hex) {
  if (Array.isArray(hex)) return hex;
  if (!cache.has(hex)) {
    const v = parseInt(hex.slice(1), 16);
    cache.set(hex, [v >> 16 & 255, v >> 8 & 255, v & 255].map(c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }));
  }
  return cache.get(hex);
}
export const blend = (a, b, t) => mix3(lin(a), lin(b), t);

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; // 3x4, row-major
const compose = (a, b) => {
  const o = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    o.push(a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0));
  }
  return o;
};
const rotX = d => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; };
const rotY = d => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; };
const rotZ = d => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };

export class Kit {
  constructor(seed = 1) {
    this.groups = {};
    this.mat = 'matte';
    this.m = I;
    this.stack = [];
    this.rand = rng(seed);
    this.jitter = 0.05;   // brightness change from facet to facet
    this.lift = 0.14;     // how much lighter a face looking up is than one looking down
    this.grad = null;     // [y0, y1, brightness at y0, brightness at y1], in model space
    this.skin = null;     // point => [[bone, weight], ...]
  }

  // Everything fn draws is moved, turned (degrees: x, then y, then z) and scaled.
  at(pos, fn, rot = [0, 0, 0], scale = 1) {
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    this.stack.push(this.m);
    let m = compose(this.m, [1, 0, 0, pos[0], 0, 1, 0, pos[1], 0, 0, 1, pos[2]]);
    m = compose(compose(compose(m, rotZ(rot[2])), rotY(rot[1])), rotX(rot[0]));
    this.m = compose(m, [s[0], 0, 0, 0, 0, s[1], 0, 0, 0, 0, s[2], 0]);
    fn(this);
    this.m = this.stack.pop();
    return this;
  }

  // Draw with another setting for a moment: k.with({ mat: 'glow', jitter: 0 }, () => ...)
  with(settings, fn) {
    const old = {};
    for (const key in settings) { old[key] = this[key]; this[key] = settings[key]; }
    fn(this);
    Object.assign(this, old);
    return this;
  }

  point(p) {
    const m = this.m;
    return [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
  }

  // A flat or folded polygon. It is turned to look away from `from`, so callers never think about winding.
  face(points, color, from) {
    const g = this.groups[this.mat] ??= { pos: [], nor: [], col: [], bones: [], weights: [] };
    const p = points.map(q => this.point(q));
    const origin = this.point(from);
    const tone = 1 + (this.rand() - 0.5) * 2 * this.jitter;
    const base = lin(color);
    for (let i = 1; i + 1 < p.length; i++) {
      let a = p[0], b = p[i], c = p[i + 1];
      let n = cross(sub(b, a), sub(c, a));
      if (len(n) < 1e-9) continue;
      n = norm(n);
      const mid = mul(add(add(a, b), c), 1 / 3);
      if (dot(n, sub(mid, origin)) < 0) { [b, c] = [c, b]; n = mul(n, -1); }
      for (const v of [a, b, c]) {
        let k = tone * (1 + this.lift * n[1]);
        if (this.grad) k *= mix(this.grad[2], this.grad[3], clamp((v[1] - this.grad[0]) / (this.grad[1] - this.grad[0])));
        g.pos.push(...v);
        g.nor.push(...n);
        g.col.push(clamp(base[0] * k), clamp(base[1] * k), clamp(base[2] * k));
        if (this.skin) {
          const w = this.skin(v).filter(e => e[1] > 0.001).sort((x, y) => y[1] - x[1]).slice(0, 4);
          const sum = w.reduce((s, e) => s + e[1], 0);
          for (let j = 0; j < 4; j++) { g.bones.push(w[j]?.[0] ?? 0); g.weights.push(w[j] ? w[j][1] / sum : 0); }
        }
      }
    }
  }

  // Skins a stack of rings with the same number of points. color: one, or one for each gap between rings.
  loft(rings, color, { capA = true, capB = true, open = false } = {}) {
    const mids = rings.map(r => mul(r.reduce(add), 1 / r.length));
    const n = rings[0].length;
    const tint = i => Array.isArray(color) && typeof color[0] !== 'number' ? color[Math.min(i, color.length - 1)] : color;
    for (let i = 0; i + 1 < rings.length; i++) {
      const from = mix3(mids[i], mids[i + 1], 0.5);
      for (let j = 0; j < (open ? n - 1 : n); j++) {
        const q = (j + 1) % n;
        this.face([rings[i][j], rings[i][q], rings[i + 1][q], rings[i + 1][j]], tint(i), from);
      }
    }
    const last = rings.length - 1;
    if (capA) this.face(rings[0], tint(0), add(mids[0], sub(mids[1], mids[0])));
    if (capB) this.face(rings[last], tint(last - 1), add(mids[last], sub(mids[last - 1], mids[last])));
    return this;
  }

  // Lofts along a path. radii: a number or [side, up] for each point; 0 makes a tip. ref: a direction the side is square to.
  tube(path, radii, n, color, { ref = [0, 0, 1], twist = 0, capA = true, capB = true, pow = 2 } = {}) {
    const rings = path.map((c, i) => {
      const t = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
      const side = norm(cross(t, ref));
      const up = cross(side, t);
      const r = radii[i];
      const [a, b] = Array.isArray(r) ? r : [r, r];
      return Array.from({ length: n }, (_, j) => {
        const w = TAU * (j + 0.5) / n + rad(twist) * i;
        const [cs, sn] = round(w, pow);
        return add(c, add(mul(side, Math.max(a, 1e-4) * cs), mul(up, Math.max(b, 1e-4) * sn)));
      });
    });
    return this.loft(rings, color, { capA, capB });
  }

  // A lock of hair, a leaf or a feather: a flat tapering tube that ends in a tip.
  lock(path, widths, thick, color, ref = [0, 0, 1], n = 6) {
    return this.tube(path, widths.map((w, i) => [w, w === 0 ? 0 : thick * (Array.isArray(thick) ? 1 : 1 - 0.35 * i / widths.length)]), n, color, { ref });
  }

  // Box with chamfered edges, centred.
  box(c, size, color, bevel = 0) {
    const [w, h, d] = size.map(v => v / 2);
    if (!bevel) {
      const r = y => [[c[0] - w, y, c[2] - d], [c[0] + w, y, c[2] - d], [c[0] + w, y, c[2] + d], [c[0] - w, y, c[2] + d]];
      return this.loft([r(c[1] - h), r(c[1] + h)], color);
    }
    const b = Math.min(bevel, w * 0.9, h * 0.9, d * 0.9);
    const ring = (y, i) => {
      const x = w - i, z = d - i, e = b;
      return [[-x + e, -z], [x - e, -z], [x, -z + e], [x, z - e], [x - e, z], [-x + e, z], [-x, z - e], [-x, -z + e]].map(q => [c[0] + q[0], y, c[2] + q[1]]);
    };
    return this.loft([ring(c[1] - h, b), ring(c[1] - h + b, 0), ring(c[1] + h - b, 0), ring(c[1] + h, b)], color);
  }

  // Upright cylinder, cone or barrel: profile is [radius, y] pairs.
  lathe(c, profile, n, color, opts = {}) {
    return this.loft(profile.map(([r, y]) => oval([c[0], c[1] + y, c[2]], Math.max(r, 1e-4), Math.max(r, 1e-4), n)), color, opts);
  }

  // Extrudes a flat outline. place maps (u, v, depth 0..1) to a point, so the slab can lie on any surface.
  slab(outline, place, color, edge = color) {
    const a = outline.map(([u, v]) => place(u, v, 0));
    const b = outline.map(([u, v]) => place(u, v, 1));
    const ma = mul(a.reduce(add), 1 / a.length), mb = mul(b.reduce(add), 1 / b.length);
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      this.face([mb, b[i], b[j]], color, ma);
      this.face([a[i], a[j], b[j], b[i]], edge, mix3(ma, mb, 0.5));
    }
    return this;
  }

  // Lumpy ball for leaves, rocks and smoke.
  blob(c, r, detail, lump, color) {
    const R = Array.isArray(r) ? r : [r, r, r];
    const { v, f } = ico(detail);
    const bump = v.map(() => 1 + (this.rand() - 0.5) * 2 * lump);
    const p = v.map((q, i) => [c[0] + q[0] * R[0] * bump[i], c[1] + q[1] * R[1] * bump[i], c[2] + q[2] * R[2] * bump[i]]);
    for (const t of f) this.face(t.map(i => p[i]), typeof color === 'function' ? color(p[t[0]]) : color, c);
    return this;
  }

  get triangles() { return Object.values(this.groups).reduce((s, g) => s + g.pos.length / 9, 0); }
}

// cos and sin of a squarer or rounder circle: pow 2 is round, 4 is nearly a box
export function round(w, pow = 2) {
  const c = Math.cos(w), s = Math.sin(w), e = 2 / pow;
  return [Math.sign(c) * Math.abs(c) ** e, Math.sign(s) * Math.abs(s) ** e];
}

// Horizontal ring of n points
export const oval = (c, rx, rz, n, pow = 2, turn = 0.5) => Array.from({ length: n }, (_, j) => {
  const [x, z] = round(TAU * (j + turn) / n, pow);
  return [c[0] + rx * x, c[1], c[2] + rz * z];
});

const icos = {};
function ico(detail) {
  if (icos[detail]) return icos[detail];
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let d = 0; d < detail; d++) {
    const seen = new Map();
    const half = (a, b) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!seen.has(key)) { seen.set(key, v.length); v.push(norm(add(v[a], v[b]))); }
      return seen.get(key);
    };
    f = f.flatMap(([a, b, c]) => { const x = half(a, b), y = half(b, c), z = half(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; });
  }
  return icos[detail] = { v, f };
}
