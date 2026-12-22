// Particles, glow, the retro sprite pass, the skeleton overlay and the synthesised sounds.
import * as THREE from 'three';

const col = c => new THREE.Color(c);
const tmp = new THREE.Object3D();

export class Particles {
  constructor(scene, max = 700) {
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), max);
    this.mesh.frustumCulled = false;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.max = max; this.list = [];
    scene.add(this.mesh);
  }
  add(o) { if (this.list.length < this.max) this.list.push({ vx: 0, vy: 0, vz: 0, g: 0, drag: 0, age: 0, spin: Math.random() * 6, a: col(o.from), b: col(o.to ?? o.from), ...o }); }
  update(dt) {
    let n = 0;
    const c = new THREE.Color();
    this.list = this.list.filter(p => (p.age += dt) < p.life);
    for (const p of this.list) {
      const t = p.age / p.life, k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.seek && t > .25) { const q = ((t - .25) / .75) ** 2, w = 1 - Math.exp(-dt * 26 * q); p.x += (p.seek[0] - p.x) * w; p.y += (p.seek[1] - p.y) * w; p.z += (p.seek[2] - p.z) * w; }
      if (p.g && p.y < .03) { p.y = .03; p.vy *= -.3; p.vx *= .6; p.vz *= .6; }
      const s = p.size * (p.seek ? 1 - .5 * t : p.grow ? Math.sin(Math.PI * Math.min(1, t * .85 + .12)) : 1 - t);
      tmp.position.set(p.x, p.y, p.z); tmp.rotation.set(p.spin + p.age * 2, p.spin * 2 + p.age * 3, 0); tmp.scale.set(s, s * (p.tall ?? 1), s); tmp.updateMatrix();
      this.mesh.setMatrixAt(n, tmp.matrix); this.mesh.setColorAt(n, c.copy(p.a).lerp(p.b, t)); n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
}

const gradient = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return new THREE.CanvasTexture(c); };
let poolMap;
export function pool(x, z, r, color, y = .03) {
  poolMap ??= gradient(128, 128, (g, w) => { const f = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); f.addColorStop(0, '#fff'); f.addColorStop(.35, '#777'); f.addColorStop(.7, '#1c1c1c'); f.addColorStop(1, '#000'); g.fillStyle = f; g.fillRect(0, 0, w, w); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: poolMap, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 2;
  return m;
}
export function lightBeam() {
  const map = gradient(4, 128, (g, w, h) => { const f = g.createLinearGradient(0, h, 0, 0); f.addColorStop(0, '#fff'); f.addColorStop(.5, '#555'); f.addColorStop(1, '#000'); g.fillStyle = f; g.fillRect(0, 0, w, h); });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1.25, .55, 5.5, 24, 1, true), new THREE.MeshBasicMaterial({ map, color: '#ffc35a', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide }));
  m.position.y = 3.9; m.renderOrder = 3; m.visible = false;
  return m;
}

// Retro view: the scene is drawn small, then enlarged with hard pixels, fewer colours and a dark outline.
export class Retro {
  constructor() {
    this.target = new THREE.WebGLRenderTarget(8, 8, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType });
    this.target.depthTexture = new THREE.DepthTexture(8, 8, THREE.UnsignedIntType);
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { img: { value: this.target.texture }, depth: { value: this.target.depthTexture }, size: { value: new THREE.Vector2(8, 8) }, range: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D img, depth; uniform vec2 size; uniform float range;
        float d(vec2 o){ return texture2D(depth, (floor(vUv * size) + .5 + o) / size).r * range; }
        float bayer(vec2 p){ vec2 q = mod(p, 4.); float a = mod(q.x + mod(q.y, 2.) * 2., 4.), b = mod(floor(q.y / 2.) + floor(q.x / 2.) * 2., 4.); return (a * 4. + b) / 16. - .5; }
        void main(){
          vec2 px = floor(vUv * size);
          vec3 c = pow(clamp(texture2D(img, (px + .5) / size).rgb, 0., 1.), vec3(1. / 2.2));
          c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.12);
          c = floor(c * 15. + .5 + bayer(px) * .55) / 15.;
          float m = d(vec2(0.)), far = max(max(d(vec2(1., 0.)), d(vec2(-1., 0.))), max(d(vec2(0., 1.)), d(vec2(0., -1.))));
          c *= mix(1., .42, step(.42, far - m));
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    this.scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); quad.frustumCulled = false;
    this.scene.add(quad); this.cam = new THREE.Camera();
  }
  resize(w, h) { this.target.setSize(w, h); this.mat.uniforms.size.value.set(w, h); }
  render(renderer, scene, cam) {
    this.mat.uniforms.range.value = cam.far - cam.near;
    renderer.setRenderTarget(this.target); renderer.render(scene, cam);
    renderer.setRenderTarget(null); renderer.render(this.scene, this.cam);
  }
}

// The rig, drawn over the hero: one spike from every bone to each of its children, one bead on every joint.
export class Bones {
  constructor(scene, root) {
    this.links = [];
    root.traverse(b => { if (b.isBone) for (const c of b.children) if (c.isBone && b.name !== 'root') this.links.push([b, c]); });
    const spike = new THREE.ConeGeometry(1, 1, 4); spike.translate(0, .5, 0);
    const mat = c => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true });
    this.spikes = new THREE.InstancedMesh(spike, mat('#fff3cf'), this.links.length);
    this.beads = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.034, 1), mat('#ff5a36'), this.links.length);
    for (const [i, m] of [this.spikes, this.beads].entries()) { m.frustumCulled = false; m.renderOrder = 20 + i; m.visible = false; scene.add(m); }
  }
  set visible(v) { this.spikes.visible = this.beads.visible = v; }
  update() {
    if (!this.spikes.visible) return;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    this.links.forEach(([p, c], i) => {
      p.getWorldPosition(a); c.getWorldPosition(b);
      const L = a.distanceTo(b), w = Math.min(.034, L * .16);
      tmp.position.copy(a); tmp.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize()); tmp.scale.set(w, L, w); tmp.updateMatrix(); this.spikes.setMatrixAt(i, tmp.matrix);
      tmp.position.copy(b); tmp.quaternion.identity(); tmp.scale.setScalar(1); tmp.updateMatrix(); this.beads.setMatrixAt(i, tmp.matrix);
    });
    this.spikes.instanceMatrix.needsUpdate = this.beads.instanceMatrix.needsUpdate = true;
  }
}

export class Sound {
  on = true;
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try {
      const A = window.AudioContext || window.webkitAudioContext; this.ctx = new A();
      this.out = this.ctx.createGain(); this.out.gain.value = .5; this.out.connect(this.ctx.destination);
      const n = this.ctx.sampleRate, buf = this.ctx.createBuffer(1, n, n), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    } catch { this.ctx = null; }
  }
  env(peak, time, at = 0) { const g = this.ctx.createGain(), t = this.ctx.currentTime + at; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + time); g.connect(this.out); return g; }
  hiss(peak, time, from, to, q = 1, type = 'lowpass', at = 0) {
    if (!this.ctx || !this.on) return;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), t = this.ctx.currentTime + at;
    s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + time);
    s.connect(f).connect(this.env(peak, time, at)); s.start(t, Math.random() * .5, time + .05);
  }
  tone(peak, time, from, to = from, type = 'sine', at = 0) {
    if (!this.ctx || !this.on) return;
    const o = this.ctx.createOscillator(), t = this.ctx.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + time);
    o.connect(this.env(peak, time, at)); o.start(t); o.stop(t + time + .05);
  }
  // A small night-time groove: drums and a bass line, with a lead that joins as dawn gets close.
  groove(level, danger) {
    if (!this.ctx || !this.on || this.ctx.state !== 'running') { this.beat = null; return; }
    const now = this.ctx.currentTime, len = 60 / 116 / 4;
    if (this.beat == null || this.beat < now - .5) { this.beat = now + .05; this.count = 0; }
    while (this.beat < now + .14) {
      const i = this.count % 16, bar = Math.floor(this.count / 16) % 4, at = this.beat - now, root = [73.4, 73.4, 87.3, 65.4][bar];
      if ([0, 6, 8].includes(i) || (danger && i % 2 === 0)) this.tone(i === 0 ? .32 : .2, .16, 118, 46, 'sine', at);
      if (i % 4 === 2) this.hiss(.035, .05, 6500, 5200, 1, 'highpass', at);
      if (i === 4 || i === 12) this.hiss(.075, .11, 1900, 900, .8, 'bandpass', at);
      const b = [1, 0, 0, 1, 0, 0, 1.5, 0, 1, 0, 0, 1.333, 0, 1.5, 0, 0][i]; if (b) this.tone(.13, .2, root * b, root * b, 'triangle', at);
      const m = [0, 0, 3, 0, 5, 0, 0, 7, 0, 5, 0, 0, 3, 0, 10, 0][i]; if (level > .25 && m) { const f = 293.7 * 2 ** ((m + [0, 0, 0, -2][bar]) / 12); this.tone(.035 + .045 * level, .22, f, f, 'triangle', at); }
      this.beat += len; this.count++;
    }
  }
  pops(n) { const scale = [587, 698, 784, 880, 1047, 1175, 1397, 1568]; for (let i = 0; i < Math.min(n, 8); i++) { this.tone(.15, .22, scale[i], scale[i] * 1.01, 'triangle', .03 + i * .055); this.hiss(.09, .07, 1800, 500, 1, 'bandpass', .03 + i * .055); } }
  ready() { this.tone(.045, .25, 1175, 1175, 'triangle'); }
  snuff() { this.hiss(.3, .5, 3200, 240, .7, 'bandpass'); this.tone(.18, .6, 220, 82, 'sawtooth'); }
  lost() { [294, 262, 220, 147].forEach((f, i) => this.tone(.2, .7, f, f * .98, 'triangle', i * .24)); }
  step(run) { this.hiss(run ? .16 : .1, .09, 620 + Math.random() * 200, 180); this.tone(run ? .1 : .05, .07, 95, 60); }
  swing() { this.hiss(.12, .24, 300, 1500, 2, 'bandpass'); }
  slam() { this.tone(.9, .5, 130, 34); this.hiss(.55, .32, 2400, 140); this.tone(.1, .7, 1240, 1210, 'triangle'); this.tone(.07, .9, 1866, 1850, 'triangle'); }
  ignite() { this.hiss(.4, .8, 300, 2600, .8, 'bandpass', .05); this.tone(.16, .6, 392, 588, 'triangle', .08); }
  wake() { [392, 494, 587, 784, 988, 1175].forEach((f, i) => { this.tone(.2, 1.8, f, f, 'triangle', i * .11); this.tone(.06, 1.4, f * 2, f * 2, 'sine', i * .11); }); }
  cluck() { this.tone(.07, .08, 760 + Math.random() * 200, 520, 'square'); this.tone(.05, .1, 900, 600, 'square', .1); }
  wave() { this.tone(.16, .16, 150, 190, 'sawtooth'); this.tone(.16, .3, 200, 140, 'sawtooth', .16); }
}
