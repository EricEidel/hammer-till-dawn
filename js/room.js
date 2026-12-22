// Walking room: what is solid, and how a round body slides along it.
export class Room {
  constructor(solids, half, body = .34) { Object.assign(this, { solids, half, body }); }
  blocked(x, z, r) {
    return this.solids.some(s => s.r ? Math.hypot(x - s.x, z - s.z) < s.r + r : Math.hypot(Math.max(0, Math.abs(x - s.x) - s.hw), Math.max(0, Math.abs(z - s.z) - s.hd)) < r);
  }
  // Slides p out of whatever it touches
  push(p) {
    for (let pass = 0; pass < 2; pass++) for (const s of this.solids) {
      if (s.r) {
        const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || .001, gap = s.r + this.body - d;
        if (gap > 0) { p.x += dx / d * gap; p.z += dz / d * gap; }
      } else {
        const cx = Math.min(s.x + s.hw, Math.max(s.x - s.hw, p.x)), cz = Math.min(s.z + s.hd, Math.max(s.z - s.hd, p.z)), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
        if (d === 0) { const ox = s.hw - Math.abs(p.x - s.x), oz = s.hd - Math.abs(p.z - s.z); if (ox < oz) p.x += Math.sign(p.x - s.x || 1) * (ox + this.body); else p.z += Math.sign(p.z - s.z || 1) * (oz + this.body); }
        else if (d < this.body) { p.x += dx / d * (this.body - d); p.z += dz / d * (this.body - d); }
      }
    }
    const lim = this.half - this.body;
    p.x = Math.min(lim, Math.max(-lim, p.x)); p.z = Math.min(lim, Math.max(-lim, p.z));
  }
}
