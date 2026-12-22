// Hammer till dawn. One gesture runs the whole game: hold to run, let go to slam.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildTown, buildChicken, gloomParts, HALF } from './town.js';
import { Room } from './room.js';
import { Particles, Retro, Bones, Sound, pool, lightBeam } from './fx.js';

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const HERO_CHARS = 2770000; // size of hero-data.js, for the progress bar
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const turnTo = (a, b, k, dt) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * (1 - Math.exp(-k * dt)); };
const rnd = (a, b) => a + Math.random() * (b - a);
const step = (lo, hi, v) => { const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo))); return t * t * (3 - 2 * t); };

// ---- the rules, all in one place -------------------------------------------------------------------------------

const RULES = {
  run: 3.5,                                // hero's speed, units a second
  charge: 1.7,                             // seconds from one slam to a full-size one
  reach: [.8, 3.1],                        // slam radius, empty and full; it grows slowly at first, so mashing is a poor plan
  curve: 1.5,
  night: 38,                               // seconds from dusk to dawn if nothing is smashed
  ember: .010,                             // how much of the night one smashed gloom burns away
  drain: n => .17 + .02 * n,               // share of a fire one gloom eats in a second
  every: n => Math.max(.8, 3.4 - .4 * n),                // seconds between packs
  pack: n => 1 + Math.floor(Math.random() * Math.min(9, 1.3 + n * .8)),
  speed: n => Math.min(2.6, .75 + .14 * n) * rnd(.88, 1.15),
  big: n => n < 2 ? 0 : Math.min(.3, .08 + .04 * n),     // chance that one of a pack is a big one, which bursts into three
  points: n => n * n * 10,                 // so five at once beats five one by one
};

// ---- stage ---------------------------------------------------------------------------------------------------

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 90);
let pitch; // low for the title, so the town stands behind him, then up to the classic isometric slant
const camDir = new THREE.Vector3(), camUp = new THREE.Vector3(), camRight = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2);
function tilt(degrees) { pitch = degrees * Math.PI / 180; camDir.set(Math.SQRT1_2 * Math.cos(pitch), Math.sin(pitch), Math.SQRT1_2 * Math.cos(pitch)); camUp.crossVectors(camDir, camRight); }
tilt(17);

const sky = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
scene.add(sky, sun, sun.target);
const light = (skyC, low, skyI, sunC, sunI, from) => ({ sky: new THREE.Color(skyC), low: new THREE.Color(low), skyI, sun: new THREE.Color(sunC), sunI, from: new THREE.Vector3(...from).normalize() });
const DAY = light('#dfe6ff', '#8b7461', 1.75, '#ffe3bb', 2.35, [-5, 11, 5.5]), NIGHT = light('#8793e6', '#54425f', 1.45, '#a9b6ff', .85, [-8, 8, 5]);

const mats = { matte: new THREE.MeshLambertMaterial({ vertexColors: true }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) };
const { town, solids, fades, lamps, smokes, braziers, sun: orb } = buildTown(mats);
scene.add(town);
const room = new Room(solids, HALF);
const fx = new Particles(scene), retro = new Retro(), sound = new Sound();

const flat = (geo, color, opts = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, opacity: 0, ...opts })); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; scene.add(m); return m; };
const additive = { blending: THREE.AdditiveBlending };
const lampPools = lamps.map(([x, , z]) => { const p = pool(x, z, 2.1, '#ffb255'); scene.add(p); return p; });
const arrowGeo = new THREE.ConeGeometry(.17, .34, 4); arrowGeo.rotateX(Math.PI);
for (const b of braziers) {
  b.pool = pool(b.x, b.z, 3.6, '#ff8a35'); scene.add(b.pool);
  b.light = new THREE.PointLight('#ff9142', 0, 8.5, 1.4); b.light.position.set(b.x, 1.9, b.z); scene.add(b.light);
  b.warn = flat(new THREE.RingGeometry(.86, .98, 28), '#c79bff'); b.warn.position.set(b.x, .03, b.z);
  b.arrow = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: '#ffd45e' })); b.arrow.visible = false; scene.add(b.arrow);
  b.fuel = 1; b.eaten = 0;
}
const flash = new THREE.PointLight('#ffb35a', 0, 9, 1.3); scene.add(flash);
const beam = lightBeam(); scene.add(beam);
const orbPool = pool(0, 0, 4.2, '#ffbe55', .27); scene.add(orbPool);
const wave = flat(new THREE.RingGeometry(.86, 1, 48), '#ffb44a', additive);
const reachRing = flat(new THREE.RingGeometry(.955, 1, 56), '#ffdf8e'), reachFill = flat(new THREE.CircleGeometry(1, 48), '#ffc04a', additive);
// glowing cracks left by the hammer
const crack = (() => {
  const v = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + (i % 3) * .12, len = .8 + (i * 37 % 10) / 14; let p = [Math.cos(a) * .16, Math.sin(a) * .16];
    for (let j = 0; j < 4; j++) { const b = a + (j % 2 ? .45 : -.4), l = len / 4, q = [p[0] + Math.cos(b) * l, p[1] + Math.sin(b) * l], u = .042 * (1 - j / 4), t = .042 * (1 - (j + 1) / 4), nx = -Math.sin(b), ny = Math.cos(b); v.push(p[0] + nx * u, p[1] + ny * u, 0, p[0] - nx * u, p[1] - ny * u, 0, q[0] + nx * t, q[1] + ny * t, 0, p[0] - nx * u, p[1] - ny * u, 0, q[0] - nx * t, q[1] - ny * t, 0, q[0] + nx * t, q[1] + ny * t, 0); p = q; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  return flat(g, '#ffa733', { side: THREE.DoubleSide });
})();

// ---- state ---------------------------------------------------------------------------------------------------

const HOME = { x: 1.9, z: 1.9 };
const hero = { group: new THREE.Group(), pos: new THREE.Vector3(HOME.x, 0, HOME.z), yaw: Math.PI / 4, speed: 0, vel: new THREE.Vector2(), phase: 0, act: null, charge: 1, queued: false, face: null, sway: new THREE.Vector2(), swayV: new THREE.Vector2(), lastYaw: Math.PI / 4, lastSpeed: 0 };
scene.add(hero.group);
// mode: title, night, dawn or dark (all fires out)
const game = { mode: 'title', night: 1, dawn: 0, score: 0, best: 0, clock: 0, next: 0, wait: 0, armed: false, time: 0, freeze: 0, shake: 0, flare: 0, dusk: .65, zoom: 0, retro: false, rig: false, lesson: 0, wake: 0 };
try { game.best = Number(localStorage.getItem('hammer-best')) || 0; } catch { /* private windows */ }
let mixer, rig, glooms = [];
const bones = {}, acts = {}, heroMats = [], info = { walkSpeed: 1, runSpeed: 2.4, strikeHit: .52 };

const floorAt = (x, z) => { const d = Math.hypot(x, z); return .12 * step(2.2, 2.0, d) + .12 * step(1.65, 1.45, d); };
const facing = yaw => game.retro ? Math.round(yaw / (Math.PI / 4)) * Math.PI / 4 : yaw; // eight directions, as old sprites had
const burst = (n, make) => { for (let i = 0; i < n; i++) fx.add(make(rnd(0, 6.283), i)); };
const reach = () => RULES.reach[0] + (RULES.reach[1] - RULES.reach[0]) * hero.charge ** RULES.curve;

// ---- the night -----------------------------------------------------------------------------------------------

function startRun() {
  Object.assign(game, { night: 1, score: 0 });
  glooms = []; hero.act = null; hero.charge = 1;
  braziers.forEach((b, i) => { b.lit = i !== 1; b.fuel = 1; }); // one is already out: the first lesson
  startNight();
}
function startNight() {
  Object.assign(game, { mode: 'night', dawn: 0, armed: game.night > 1, wait: game.night > 1 ? 1.6 : 1.2 });
  sync();
}
function spawnPack() {
  const n = game.night, a = rnd(0, Math.PI * 2), size = RULES.pack(n), big = Math.random() < RULES.big(n);
  for (let i = 0; i < size; i++) addGloom(Math.cos(a) * 9.4 + rnd(-.9, .9), Math.sin(a) * 9.4 + rnd(-.9, .9), big && i === 0);
}
function addGloom(x, z, big = false, push = null) {
  if (glooms.length > 70) return;
  glooms.push({ x, z, big, speed: RULES.speed(game.night) * (big ? .72 : 1), size: big ? 1.75 : 1, t: rnd(0, 9), yaw: 0, grow: 0, safe: push ? .35 : 0, px: push?.[0] ?? 0, pz: push?.[1] ?? 0, goal: null, eat: false, slot: rnd(0, 6.283) });
}
const nearestLit = g => braziers.filter(b => b.lit).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0];

function runNight(dt) {
  game.clock += dt;
  if (game.mode === 'night') {
    if (!game.armed) return; // the first night waits until the hero has lit his first fire
    game.dawn = Math.min(1, game.dawn + dt / RULES.night);
    if ((game.wait -= dt) < 0 && game.dawn < .96) { spawnPack(); game.wait = RULES.every(game.night) * (1.2 - .45 * game.dawn); }
    for (const b of braziers) {
      const eaters = glooms.filter(g => g.eat && g.goal === b).length;
      b.eaten = eaters;
      if (b.lit && eaters) { b.fuel -= dt * eaters * RULES.drain(game.night); if (b.fuel <= 0) snuff(b); } else if (b.lit) b.fuel = Math.min(1, b.fuel + dt * .05);
    }
    if (braziers.every(b => !b.lit)) return goDark();
    if (game.dawn >= 1) return breakDawn();
    $('dawn').style.width = `${game.dawn * 100}%`;
  } else if (game.mode === 'dawn' && (game.next -= dt) < 0) { game.night++; startNight(); }
}
function snuff(b) {
  b.lit = false; b.fuel = 0; sound.snuff();
  burst(14, a => ({ x: b.x + Math.cos(a) * .2, y: 1.2, z: b.z + Math.sin(a) * .2, vx: Math.cos(a) * .4, vz: Math.sin(a) * .4, vy: rnd(.6, 1.5), life: rnd(.8, 1.5), size: rnd(.1, .2), grow: true, from: '#8d86a0', to: '#5d5670' }));
  for (const g of glooms) if (g.goal === b) { g.goal = null; g.eat = false; }
}
function ignite(b, power = 1) { // a weak slam leaves a weak flame
  const fresh = !b.lit; b.lit = true; b.fuel = Math.max(b.fuel, .3 + .7 * power);
  if (!fresh) return;
  sound.ignite(); game.armed = true;
  burst(36, a => ({ x: b.x + Math.cos(a) * .2, y: 1.1, z: b.z + Math.sin(a) * .2, vx: Math.cos(a) * rnd(.2, 1.4), vz: Math.sin(a) * rnd(.2, 1.4), vy: rnd(1.5, 4.5), drag: 1.5, life: rnd(.4, 1), size: rnd(.06, .18), tall: 1.5, from: '#ffe794', to: '#f2541b' }));
}
function breakDawn() {
  Object.assign(game, { mode: 'dawn', next: 5.2 });
  for (const g of glooms) puff(g, true);
  glooms = [];
  for (const b of braziers) { b.eaten = 0; ignite(b); }
  sound.wake(); play('cheer'); hero.face = Math.PI / 4;
  for (const h of hens) h.hop = 1;
  say(game.night === 1 ? 'You made it to dawn' : `Night ${game.night} survived`, 3200);
  sync();
}
function goDark() {
  game.mode = 'dark'; game.over = game.time; pointer.held = false;
  game.best = Math.max(game.best, game.score);
  try { localStorage.setItem('hammer-best', game.best); } catch { /* private windows */ }
  for (const b of braziers) b.eaten = 0;
  sound.lost(); sync();
  setTimeout(() => { if (game.mode === 'dark') $('again').focus({ preventScroll: true }); }, 900); // late enough that a last slam does not restart the game
}

function moveGlooms(dt) {
  for (const g of glooms) {
    g.t += dt; g.grow = Math.min(1, g.grow + dt * 2.5); g.safe = Math.max(0, g.safe - dt);
    g.x += g.px * dt; g.z += g.pz * dt; g.px *= Math.exp(-5 * dt); g.pz *= Math.exp(-5 * dt);
    if (!g.goal?.lit && game.mode === 'night') { g.goal = nearestLit(g); g.eat = false; }
    if (!g.goal) { if (game.mode === 'title') g.yaw = Math.atan2(hero.pos.x - g.x, hero.pos.z - g.z); else g.yaw += dt * 5; continue; } // nothing left to eat: they dance
    const at = g.size * .3 + .62, gx = g.goal.x + Math.cos(g.slot) * at, gz = g.goal.z + Math.sin(g.slot) * at, dx = gx - g.x, dz = gz - g.z, d = Math.hypot(dx, dz);
    g.eat = d < .3;
    if (!g.eat) { const w = Math.atan2(dx, dz) + Math.sin(g.t * 2.3) * .35 * Math.min(1, d / 3); g.x += Math.sin(w) * g.speed * dt; g.z += Math.cos(w) * g.speed * dt; g.yaw = turnTo(g.yaw, w, 7, dt); }
    else g.yaw = turnTo(g.yaw, Math.atan2(g.goal.x - g.x, g.goal.z - g.z), 9, dt);
  }
}
function puff(g, quiet) {
  burst(quiet ? 5 : 9, a => ({ x: g.x, y: .4 * g.size, z: g.z, vx: Math.cos(a) * rnd(.6, 2.4), vz: Math.sin(a) * rnd(.6, 2.4), vy: rnd(.3, 2), drag: 3, life: rnd(.35, .7), size: rnd(.08, .17) * g.size, from: '#8a68d6', to: '#3d2a6b' }));
  burst(g.big ? 3 : 1, a => ({ x: g.x, y: .5, z: g.z, vx: Math.cos(a) * 1.2, vz: Math.sin(a) * 1.2, vy: 3.4, drag: 1.5, life: rnd(.8, 1.05), size: .1, tall: 1.3, seek: [0, 2.1, 0], from: '#fff2b0', to: '#ffb02e' }));
}

// ---- the slam ------------------------------------------------------------------------------------------------

function play(name) { if (!mixer) return; hero.act = { name, t: name === 'strike' ? .24 : 0, w: 0, hit: false }; acts[name].reset(); acts[name].paused = true; }
function slam() {
  if (game.mode !== 'night') return;
  if (hero.act && !(hero.act.name === 'strike' && hero.act.t > .74) && hero.act.name !== 'cheer') { hero.queued = true; return; }
  hero.queued = false;
  // he turns toward whatever is worth hitting
  const near = [...glooms, ...braziers.filter(b => !b.lit)].map(o => [Math.hypot(o.x - hero.pos.x, o.z - hero.pos.z), o]).filter(([d]) => d < reach()).sort((a, b) => a[0] - b[0])[0];
  if (near) hero.face = Math.atan2(near[1].x - hero.pos.x, near[1].z - hero.pos.z);
  play('strike'); hero.power = hero.charge; hero.r = reach(); sound.swing();
}
function impact() {
  const cx = hero.pos.x, cz = hero.pos.z, x = cx + Math.sin(hero.yaw) * 1.02, z = cz + Math.cos(hero.yaw) * 1.02, y = floorAt(x, z), R = hero.r, p = hero.power;
  hero.charge = 0; hero.rang = false;
  sound.slam(); try { navigator.vibrate?.(12 + p * 22); } catch { /* not allowed here */ }
  flash.position.set(x, y + .7, z); game.flare = .55 + .45 * p; game.shake = calm.matches ? 0 : .35 + .5 * p;
  wave.position.set(cx, floorAt(cx, cz) + .05, cz); wave.userData = { t: 0, r: R };
  crack.position.set(x, y + .035, z); crack.rotation.z = rnd(0, 6); crack.userData = { t: 0, s: .55 + .6 * p };
  burst(10 + 18 * p, a => { const s = rnd(1, 2 + 1.6 * p); return { x: x + Math.cos(a) * .2, y: y + .08, z: z + Math.sin(a) * .2, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rnd(.4, 1.6), drag: 3, life: rnd(.4, .8), size: rnd(.06, .14), grow: true, from: '#b5a296', to: '#8d7b72' }; });
  burst(6 + 18 * p, a => { const s = rnd(1, 3.6); return { x, y: y + .15, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rnd(2, 5), g: 11, life: rnd(.5, 1), size: rnd(.025, .055), from: '#ffe08a', to: '#ff6a1a' }; });

  const caught = glooms.filter(g => !g.safe && Math.hypot(g.x - cx, g.z - cz) < R + .22 * g.size);
  if (caught.length) {
    glooms = glooms.filter(g => !caught.includes(g));
    for (const g of caught) {
      puff(g);
      if (g.big) for (let i = 0; i < 3; i++) { const a = Math.atan2(g.x - cx, g.z - cz) + (i - 1) * .9; addGloom(g.x, g.z, false, [Math.sin(a) * 6.5, Math.cos(a) * 6.5]); }
    }
    const n = caught.length, pts = RULES.points(n);
    game.score += pts; game.dawn = Math.min(1, game.dawn + RULES.ember * n); game.freeze = calm.matches ? 0 : Math.min(.1, .025 + .018 * n);
    sound.pops(n); label(`+${pts}`, caught.reduce((s, g) => s + g.x, 0) / n, caught.reduce((s, g) => s + g.z, 0) / n, n);
    $('score').textContent = game.score;
  }
  for (const b of braziers) if (Math.hypot(b.x - cx, b.z - cz) < R + .75) ignite(b, p);
  for (const h of hens) { const d = Math.hypot(h.x - x, h.z - z); if (d < 5) { h.hop = 1; h.flee = 1.1; if (d < 3) sound.cluck(); } }
  if (game.lesson < 2 && game.armed) { game.lesson = 2; game.lessonEnd = game.time + 7; }
  hint();
}

// ---- hero ----------------------------------------------------------------------------------------------------

function setHero(gltf) {
  hero.group.add(gltf.scene);
  gltf.scene.traverse(o => {
    for (const k in info) if (k in o.userData) info[k] = o.userData[k];
    if (o.isBone) bones[o.name] = o;
    if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; heroMats.push(o.material); }
  });
  mixer = new THREE.AnimationMixer(gltf.scene);
  for (const clip of gltf.animations) {
    const a = acts[clip.name] = mixer.clipAction(clip); a.play(); a.setEffectiveWeight(0);
    if (clip.name === 'strike' || clip.name === 'cheer') { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.paused = true; }
  }
  acts.idle.setEffectiveWeight(1);
  rig = new Bones(scene, bones.root); rig.visible = game.rig;
}

function moveHero(dt) {
  const locked = hero.act?.name === 'strike' && hero.act.t < .74, playing = game.mode === 'night' || game.mode === 'dawn';
  const dir = playing && !locked ? steer() : null;
  if (dir && hero.act?.name === 'cheer' && hero.act.t > .5) hero.act.end = true;
  const want = dir && hero.act?.name !== 'cheer' ? RULES.run * dir[2] : 0;
  hero.speed = locked ? damp(hero.speed, 0, 16, dt) : damp(hero.speed, want, want ? 12 : 15, dt);
  if (want) { hero.yaw = turnTo(hero.yaw, Math.atan2(dir[0], dir[1]), 13, dt); hero.vel.set(dir[0], dir[1]); hero.face = null; }
  else if (hero.face != null) hero.yaw = turnTo(hero.yaw, hero.face, 18, dt);
  if (hero.speed > .02) {
    const { x, z } = hero.pos;
    hero.pos.x += hero.vel.x * hero.speed * dt; hero.pos.z += hero.vel.y * hero.speed * dt; room.push(hero.pos);
    hero.speed = Math.min(hero.speed, Math.hypot(hero.pos.x - x, hero.pos.z - z) / dt + .9);
  }
  hero.pos.y = floorAt(hero.pos.x, hero.pos.z);
  if (game.mode === 'night') {
    if (hero.act?.name !== 'strike' || hero.act.hit) hero.charge = Math.min(1, hero.charge + dt / RULES.charge);
    if (hero.charge === 1 && !hero.rang) { hero.rang = true; sound.ready(); }
    if (hero.queued && !locked) slam();
    if (!game.lesson && hero.speed > 1) { game.lesson = 1; hint(); }
  }
}

let stale = 0;
function animateHero(dt) {
  if (!mixer) return;
  const a = hero.act;
  if (a) {
    const T = acts[a.name].getClip().duration;
    a.t += dt * (a.name === 'strike' ? 1.45 : 1);
    if (a.name === 'strike' && !a.hit && a.t >= info.strikeHit) { a.hit = true; impact(); }
    if (a.t > T - .16 || a.end || (a.name === 'strike' && a.t > .78 && hero.speed > .3)) a.out = true;
    a.w = Math.min(1, Math.max(0, a.w + (a.out ? -dt / .16 : dt / .07)));
    acts[a.name].time = Math.min(a.t, T - .001); acts[a.name].setEffectiveWeight(a.w);
    if (a.out && a.w <= 0) hero.act = null;
  }
  for (const n of ['strike', 'cheer']) if (hero.act?.name !== n) acts[n].setEffectiveWeight(0);
  const base = 1 - (hero.act?.w ?? 0), s = hero.speed, moving = step(.05, .6, s), run = step(info.walkSpeed * 1.25, info.runSpeed * .85, s);
  acts.idle.setEffectiveWeight(base * (1 - moving)); acts.walk.setEffectiveWeight(base * moving * (1 - run)); acts.run.setEffectiveWeight(base * moving * run);
  // walk and run share one phase, so the feet never argue
  const cycle = ((1 - run) * info.walkSpeed * acts.walk.getClip().duration + run * info.runSpeed * acts.run.getClip().duration) * (1 + .18 * run), was = hero.phase;
  hero.phase = (hero.phase + s * dt / cycle) % 1;
  if (moving > .4 && Math.floor(was * 2) !== Math.floor(hero.phase * 2)) {
    sound.step(run > .5);
    if (run > .4) burst(3, () => ({ x: hero.pos.x + rnd(-.15, .15), y: hero.pos.y + .04, z: hero.pos.z + rnd(-.15, .15), vx: -hero.vel.x * rnd(.1, .5), vz: -hero.vel.y * rnd(.1, .5), vy: rnd(.2, .5), drag: 2, life: .45, size: rnd(.04, .08), grow: true, from: '#b9a798', to: '#9b897e' }));
  }
  acts.walk.time = hero.phase * acts.walk.getClip().duration; acts.run.time = hero.phase * acts.run.getClip().duration;
  acts.walk.paused = acts.run.paused = true;
  // retro mode shows a new pose twelve times a second, the way sprite sheets did
  stale += dt; if (game.retro && stale < 1 / 12) return;
  dt = Math.min(stale, .1); stale = 0;
  mixer.update(dt);
  // cape, beard and hair trail behind changes of speed and direction
  const spin = Math.atan2(Math.sin(hero.yaw - hero.lastYaw), Math.cos(hero.yaw - hero.lastYaw)) / dt, push = (s - hero.lastSpeed) / dt, h = Math.min(dt, .033);
  hero.lastYaw = hero.yaw; hero.lastSpeed = s;
  hero.swayV.x += (-hero.sway.x * 70 - hero.swayV.x * 9 + Math.max(-14, Math.min(14, push)) * 1.9) * h; hero.swayV.y += (-hero.sway.y * 60 - hero.swayV.y * 8 + Math.max(-12, Math.min(12, spin)) * 2.4) * h;
  hero.sway.addScaledVector(hero.swayV, h).clampLength(0, .55);
  for (const [n, k] of [['cape1', .45], ['cape2', .6], ['cape3', .7], ['mane', .3], ['beard1', -.12], ['beard2', -.25]]) { bones[n].rotateX(Math.max(-.12, hero.sway.x * k)); bones[n].rotateZ(-hero.sway.y * Math.abs(k) * .8); }
}

// ---- hens ----------------------------------------------------------------------------------------------------

const hens = [[-1.6, 6.4, 0], [-3, 6.8, 1], [6.6, -1.8, 0], [2.4, -6.4, 1], [6.4, 6.2, 0]].map(([x, z, brown]) => {
  const h = buildChicken(mats, brown); scene.add(h.group);
  return { ...h, x, z, home: [x, z], yaw: rnd(0, 6), speed: 0, wait: rnd(0, 3), goal: null, hop: 0, flee: 0, t: rnd(0, 9), peck: 0 };
});
function moveHens(dt) {
  for (const h of hens) {
    h.t += dt; h.flee = Math.max(0, h.flee - dt); h.hop = Math.max(0, h.hop - dt * 2.2);
    const dx = h.x - hero.pos.x, dz = h.z - hero.pos.z;
    if (Math.hypot(dx, dz) < 1.15 && hero.speed > .4 && h.flee < .2) { h.flee = 1.1; if (Math.random() < .6) sound.cluck(); }
    let want = 0;
    if (h.flee > 0) { h.yaw = turnTo(h.yaw, Math.atan2(dx, dz) + Math.sin(h.t * 7) * .4, 10, dt); want = 2.6; h.goal = null; h.wait = rnd(.5, 1.5); }
    else if (h.goal) { const gx = h.goal[0] - h.x, gz = h.goal[1] - h.z; if (Math.hypot(gx, gz) < .15 || (h.wait -= dt) < 0) { h.goal = null; h.wait = rnd(1, 4.5); } else { h.yaw = turnTo(h.yaw, Math.atan2(gx, gz), 6, dt); want = .55; } }
    else if ((h.wait -= dt) < 0) { h.goal = [h.home[0] + rnd(-1.8, 1.8), h.home[1] + rnd(-1.8, 1.8)]; h.wait = 5; }
    h.speed = damp(h.speed, want, 8, dt);
    const x = h.x + Math.sin(h.yaw) * h.speed * dt, z = h.z + Math.cos(h.yaw) * h.speed * dt;
    if (!room.blocked(x, z, .16) && Math.max(Math.abs(x), Math.abs(z)) < 8.6) { h.x = x; h.z = z; } else { h.goal = null; h.yaw += 2.4 * dt + .3; }
    h.peck = damp(h.peck, !want && Math.sin(h.t * .9) > .35 ? 1 : 0, 6, dt);
    const g = h.group, walk = Math.sin(h.t * (6 + h.speed * 9)) * Math.min(1, h.speed * 1.6);
    g.position.set(h.x, floorAt(h.x, h.z) + Math.sin(Math.PI * h.hop) * .5 + Math.abs(walk) * .015, h.z); g.rotation.y = facing(h.yaw);
    h.body.rotation.x = h.peck * (.55 + .28 * Math.max(0, Math.sin(h.t * 9))) - walk * .06; h.body.position.y = h.peck * .05; h.body.position.z = -h.peck * .06; h.body.rotation.z = h.hop * Math.sin(h.t * 40) * .15;
    h.legs[0].rotation.x = walk * .7; h.legs[1].rotation.x = -walk * .7;
  }
}

// ---- input: hold to run, let go to slam ----------------------------------------------------------------------

const pointer = { held: false, touch: false, x: 0, y: 0, ox: 0, oy: 0 }, keys = new Set();
const DIRS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const toGround = (x, y) => [(x - y) * Math.SQRT1_2, (-x - y) * Math.SQRT1_2]; // screen right and up, as floor directions
const heroOnScreen = new THREE.Vector3();
function steer() {
  let x = 0, y = 0;
  for (const k of keys) { x += DIRS[k][0]; y += DIRS[k][1]; }
  let gain = 1;
  if (!x && !y && pointer.held) {
    if (pointer.touch) { x = pointer.x - pointer.ox; y = pointer.oy - pointer.y; if (Math.hypot(x, y) < 9) return null; gain = Math.min(1, .45 + Math.hypot(x, y) / 60); }
    else {
      heroOnScreen.copy(hero.pos).project(cam);
      x = pointer.x - (heroOnScreen.x + 1) / 2 * view.w; y = (1 - heroOnScreen.y) / 2 * view.h - pointer.y;
      if (Math.hypot(x, y) < view.h / view.span * .4) return null;
    }
    y /= Math.sin(pitch); // the floor is seen at a slant
  }
  const l = Math.hypot(x, y); if (!l) return null;
  return [...toGround(x / l, y / l), gain];
}
canvas.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  if (game.mode !== 'night' && game.mode !== 'dawn') return;
  if (pointer.held) return slam(); // a second finger can slam on the run
  try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
  Object.assign(pointer, { held: true, id: e.pointerId, touch: e.pointerType !== 'mouse', x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY });
  drawStick();
});
canvas.addEventListener('pointermove', e => {
  if (!pointer.held || e.pointerId !== pointer.id) return;
  pointer.x = e.clientX; pointer.y = e.clientY;
  // the stick follows a thumb that wanders
  const dx = pointer.x - pointer.ox, dy = pointer.y - pointer.oy, d = Math.hypot(dx, dy);
  if (d > 58) { pointer.ox = pointer.x - dx / d * 58; pointer.oy = pointer.y - dy / d * 58; }
  drawStick();
});
const letGo = slams => e => { if (!pointer.held || e.pointerId !== pointer.id) return; pointer.held = false; drawStick(); if (slams) slam(); };
canvas.addEventListener('pointerup', letGo(true));
canvas.addEventListener('pointercancel', letGo(false));
canvas.addEventListener('contextmenu', e => e.preventDefault());
function drawStick() {
  const s = $('stick'); s.hidden = !pointer.held || !pointer.touch; if (s.hidden) return;
  s.style.transform = `translate(${pointer.ox}px,${pointer.oy}px)`; s.firstElementChild.style.transform = `translate(${pointer.x - pointer.ox}px,${pointer.y - pointer.oy}px)`;
}
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (DIRS[e.code]) { keys.add(e.code); if (game.mode !== 'title') e.preventDefault(); return; }
  if (e.repeat) return;
  if (e.code === 'Space' && !e.target.closest?.('button')) { e.preventDefault(); slam(); }
  else if (e.code === 'KeyR') toggle('retro'); else if (e.code === 'KeyB') toggle('rig'); else if (e.code === 'KeyM') toggle('sound');
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); pointer.held = false; drawStick(); });

// ---- page ----------------------------------------------------------------------------------------------------

function toggle(name, to) {
  const v = to ?? (name === 'sound' ? !sound.on : !game[name]);
  if (name === 'sound') sound.on = v; else game[name] = v;
  $(name).setAttribute('aria-pressed', v);
  if (name === 'retro') resize();
  if (name === 'rig') { if (rig) rig.visible = v; for (const m of heroMats) { m.transparent = v; m.opacity = v ? .38 : 1; m.needsUpdate = true; } }
}
function hint() {
  const touch = matchMedia('(pointer: coarse)').matches, h = $('hint');
  const text = game.mode !== 'night' ? '' : game.lesson === 0 ? (touch ? 'Drag to run to the dark brazier' : 'Hold the mouse button to run to the dark brazier') : game.lesson === 1 ? 'Let go to slam. Slam beside a brazier to light it' : game.lesson === 2 ? 'Smash the glooms eating your fires. Wait longer for a bigger slam' : '';
  if (h.textContent !== text) h.textContent = text;
  h.hidden = !text;
}
let sayTimer;
function say(text, ms) { const e = $('say'); e.textContent = text; e.classList.add('on'); clearTimeout(sayTimer); sayTimer = setTimeout(() => e.classList.remove('on'), ms); }
function label(text, x, z, n) {
  const v = new THREE.Vector3(x, 1, z).project(cam), e = document.createElement('b');
  e.textContent = text; e.style.cssText = `left:${(v.x + 1) / 2 * view.w}px;top:${(1 - v.y) / 2 * view.h}px;font-size:${Math.min(64, 22 + n * 7)}px`;
  $('labels').append(e); setTimeout(() => e.remove(), 1000);
}
// Brings the page in line with the mode
function sync() {
  document.body.dataset.mode = game.mode;
  $('score').textContent = game.score; $('night').textContent = game.mode === 'dawn' ? 'Dawn' : `Night ${game.night}`; $('dawn').style.width = `${game.dawn * 100}%`;
  $('title').inert = game.mode !== 'title'; $('over').inert = game.mode !== 'dark'; $('hud').inert = game.mode === 'title';
  if (game.mode === 'dark') { $('final').textContent = `${game.score} points, night ${game.night}`; $('best').textContent = game.score && game.score >= game.best ? 'Your best yet' : `Best ${game.best}`; }
  hint();
}
function begin() { if (!mixer) return; sound.start(); startRun(); if (document.activeElement?.blur) document.activeElement.blur(); }
$('enter').addEventListener('click', begin);
$('again').addEventListener('click', () => { hero.pos.set(HOME.x, 0, HOME.z); begin(); });
for (const n of ['retro', 'rig', 'sound']) $(n).addEventListener('click', e => { toggle(n); if (e.detail) e.currentTarget.blur(); });

// ---- camera --------------------------------------------------------------------------------------------------

const view = { w: 1, h: 1, span: 10, at: new THREE.Vector3(), px: 0, sharp: 2, slow: 0, hud: 0, card: 0 };
function resize() {
  view.w = Math.max(1, canvas.clientWidth); view.h = Math.max(1, canvas.clientHeight);
  view.hud = $('hud').offsetHeight + 14; view.card = $('title').offsetHeight + 20;
  if (game.retro) { const cell = Math.max(2, Math.round(view.h / 320)), w = Math.ceil(view.w / cell), h = Math.ceil(view.h / cell); renderer.setPixelRatio(1); renderer.setSize(w * cell, h * cell, false); retro.resize(w, h); view.px = h; }
  else { renderer.setPixelRatio(Math.min(devicePixelRatio, view.sharp)); renderer.setSize(view.w, view.h, false); view.px = 0; }
}
new ResizeObserver(resize).observe(canvas);
// Slower devices get fewer pixels rather than fewer frames
function keepUp(ms) {
  if (game.retro || ms > 250) return;
  view.slow = Math.max(0, view.slow + (ms > 24 ? 1 : -.7));
  if (view.slow > 45 && view.sharp > .8) { view.sharp = Math.max(.75, Math.min(view.sharp, devicePixelRatio) - .35); view.slow = 0; resize(); }
}
function aim(dt) {
  const playing = game.mode !== 'title';
  game.zoom = calm.matches ? +playing : damp(game.zoom, +playing, 2.8, dt);
  const z = step(0, 1, game.zoom), aspect = view.w / view.h, wide = aspect > 1;
  const far = Math.min(21, Math.max(10.2, 8.7 / aspect)), close = wide ? 4.7 : Math.max(4.6, 3.1 / aspect);
  tilt(17 + 18 * z);
  view.span = close * (far / close) ** z;
  // the camera leans toward the hero but keeps all four fires in the picture
  const follow = 1 - z * (wide ? .55 : .8), target = new THREE.Vector3(hero.pos.x * follow, 1.45 - .85 * z, hero.pos.z * follow);
  if (!view.ready) { view.at.copy(target); view.ready = true; }
  view.at.lerp(target, playing && z > .97 ? 1 - Math.exp(-5 * dt) : 1);
  const at = view.at.clone();
  game.shake = Math.max(0, game.shake - dt * 3.2);
  if (game.shake) at.addScaledVector(camUp, Math.sin(game.time * 71) * .13 * game.shake ** 2).addScaledVector(camRight, Math.sin(game.time * 53) * .08 * game.shake ** 2);
  if (view.px) { const u = view.span / view.px, r = at.dot(camRight), v = at.dot(camUp); at.addScaledVector(camRight, Math.round(r / u) * u - r).addScaledVector(camUp, Math.round(v / u) * u - v); }
  const half = view.span / 2, ox = wide ? -half * aspect * .27 * (1 - z) : 0, oy = view.span / 2 / view.h * (z * view.hud - (wide ? 0 : (1 - z) * view.card)); // the title sits beside him, or below on a phone; the fires stay clear of the top bar
  cam.left = -half * aspect + ox; cam.right = half * aspect + ox; cam.top = half + oy; cam.bottom = -half + oy;
  cam.position.copy(at).addScaledVector(camDir, 40); cam.lookAt(at); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const r = Math.min(17, Math.max(4.5, view.span * Math.max(.7, aspect * .62))), s = sun.shadow.camera; // shadows cover what the camera sees
  if (Math.abs((s.right || 0) - r) > .4) { s.left = -r; s.right = r; s.top = r; s.bottom = -r; s.near = 1; s.far = 60; s.updateProjectionMatrix(); }
  sun.target.position.copy(view.at); sun.position.copy(view.at).addScaledVector(DAY.from.clone().lerp(NIGHT.from, Math.min(1, game.dusk)).normalize(), 28);
}

// ---- every frame ---------------------------------------------------------------------------------------------

const [gloomBody, gloomEyes] = gloomParts().map((g, i) => { const m = new THREE.InstancedMesh(g, i ? new THREE.MeshBasicMaterial({ color: '#e8ff8a' }) : new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#2c1656' }), 72); m.castShadow = !i; m.frustumCulled = false; m.count = 0; scene.add(m); return m; });
const dummy = new THREE.Object3D(); dummy.rotation.order = 'YXZ';
function drawGlooms() {
  glooms.forEach((g, i) => {
    const hop = g.eat ? Math.abs(Math.sin(g.t * 7)) : .5 + .5 * Math.sin(g.t * 5), s = g.size * g.grow;
    dummy.position.set(g.x, floorAt(g.x, g.z) + .08 + hop * (g.eat ? .3 : .12), g.z); dummy.rotation.set(g.eat ? .25 : .16, facing(g.yaw), Math.sin(g.t * 5) * .1);
    dummy.scale.set(s * (1.06 - hop * .12), s * (.92 + hop * .16), s * (1.06 - hop * .12)); dummy.updateMatrix();
    gloomBody.setMatrixAt(i, dummy.matrix); gloomEyes.setMatrixAt(i, dummy.matrix);
  });
  gloomBody.count = gloomEyes.count = glooms.length; gloomBody.instanceMatrix.needsUpdate = gloomEyes.instanceMatrix.needsUpdate = true;
}

function atmosphere(dt) {
  const t = game.time, wantDusk = { title: .65, night: 1 - .3 * step(.7, 1, game.dawn), dawn: 0, dark: 1.12 }[game.mode];
  game.dusk = damp(game.dusk, wantDusk, calm.matches ? 99 : 2, dt);
  const n = game.dusk;
  sky.color.copy(DAY.sky).lerp(NIGHT.sky, n); sky.groundColor.copy(DAY.low).lerp(NIGHT.low, n); sky.intensity = DAY.skyI + (NIGHT.skyI - DAY.skyI) * n;
  sun.color.copy(DAY.sun).lerp(NIGHT.sun, n); sun.intensity = DAY.sunI + (NIGHT.sunI - DAY.sunI) * n;
  mats.glow.color.setScalar(.82 + n * .4);
  for (const p of lampPools) p.material.opacity = n * .5;
  for (const b of braziers) {
    b.heat = damp(b.heat, b.lit ? .35 + .65 * b.fuel : 0, b.lit ? 6 : 4, dt);
    const flick = .86 + .1 * Math.sin(t * 13 + b.x) + .06 * Math.sin(t * 23 + b.z);
    b.light.intensity = b.heat * flick * (3 + 8 * n); b.pool.material.opacity = b.heat * flick * (.2 + .42 * n);
    b.mark.color.set('#574745').lerp(new THREE.Color('#ffb43c'), b.heat);
    b.warn.material.opacity = b.lit && b.eaten ? .45 + .4 * Math.sin(t * 12) : 0; b.warn.scale.setScalar(1.05 + .08 * Math.sin(t * 12));
    b.arrow.visible = !b.lit && game.mode === 'night'; b.arrow.position.set(b.x, 1.95 + Math.abs(Math.sin(t * 4)) * .3, b.z); b.arrow.rotation.y = t * 2.5;
    const size = b.heat ** .8;
    if (b.lit) for (let i = 0; i < 2; i++) if (Math.random() < dt * 42) { const a = rnd(0, 6.28), r = rnd(0, .27) * size; fx.add({ x: b.x + Math.cos(a) * r, y: 1.05, z: b.z + Math.sin(a) * r, vx: -Math.cos(a) * r * .7, vz: -Math.sin(a) * r * .7, vy: rnd(.9, 1.9) * (.4 + .6 * size), drag: .4, life: rnd(.35, .75), size: rnd(.12, .22) * (1.15 - r * 1.6) * (.35 + .75 * size), tall: 1.7, from: r < .12 ? '#fff0a6' : '#ffc247', to: b.eaten ? '#8a4bd0' : '#ee4a16' }); }
    if (b.lit && Math.random() < dt * 4) fx.add({ x: b.x + rnd(-.2, .2), y: 1.3, z: b.z + rnd(-.2, .2), vx: rnd(-.3, .3), vz: rnd(-.3, .3), vy: rnd(1, 2), life: rnd(.8, 1.6), size: .028, from: '#ffd877', to: '#ff5a1a' });
  }
  if (!calm.matches) for (const [x, y, z] of smokes) if (Math.random() < dt * 2.2) fx.add({ x: x + rnd(-.08, .08), y, z: z + rnd(-.08, .08), vx: rnd(.12, .3), vz: rnd(-.2, 0), vy: rnd(.45, .7), life: rnd(2.4, 3.6), size: rnd(.16, .28), grow: true, from: n > .5 ? '#7f7d98' : '#cfc6c4', to: n > .5 ? '#5f5d7a' : '#aaa2a6' });
  if (Math.random() < dt * 3) fx.add({ x: -9.75 + rnd(-.3, .3), y: 1, z: 4.25 + rnd(-.3, .3), vx: rnd(-.1, .3), vz: rnd(-.2, .2), vy: rnd(.6, 1.2), life: rnd(.5, 1.1), size: .03, from: '#ffc45a', to: '#ff5a1a' });
  // the shrine's sun fills with embers through the night and wakes at dawn
  const awake = game.mode === 'dawn' ? 1 : 0, fill = game.mode === 'night' ? game.dawn : awake;
  orb.level = damp(orb.level ?? 0, awake, awake ? 4 : 2, dt); orb.fill = damp(orb.fill ?? 0, fill, 4, dt); orb.turn = (orb.turn ?? 0) + dt * (.3 + orb.fill * 1.2 + orb.level * 2);
  const l = orb.level;
  orb.disc.rotation.y = Math.PI / 4 + orb.turn; orb.disc.position.y = 1.86 + orb.fill * .3 + l * .4 + Math.sin(t * 1.4) * .04; orb.disc.scale.setScalar(1 + orb.fill * .15 + l * .35);
  orb.mat.emissiveIntensity = orb.fill * .55 + l * .6; beam.visible = l > .01; beam.material.opacity = l * (.34 + .05 * Math.sin(t * 2)); beam.rotation.y = t * .2; orbPool.material.opacity = orb.fill * .3 + l * .3;
  if (l > .5 && Math.random() < dt * 14) { const a = rnd(0, 6.28), r = rnd(.6, 1.9); fx.add({ x: Math.cos(a) * r, y: .3, z: Math.sin(a) * r, vy: rnd(.5, 1.3), life: rnd(1.4, 2.6), size: rnd(.02, .045), from: '#fff0b0', to: '#ffae38' }); }
  // the ring around his feet is exactly how far a slam would reach now
  const show = game.mode === 'night' && !(hero.act?.name === 'strike' && !hero.act.hit) ? 1 : 0, full = hero.charge === 1, R = reach();
  reachRing.position.set(hero.pos.x, hero.pos.y + .06, hero.pos.z); reachRing.scale.setScalar(R); reachRing.material.opacity = show * (full ? .8 + .2 * Math.sin(t * 9) : .34); reachRing.material.color.set(full ? '#ffd45e' : '#fff3d6');
  reachFill.position.copy(reachRing.position); reachFill.scale.setScalar(R); reachFill.material.opacity = show * (full ? .13 : .05);
  game.flare = Math.max(0, game.flare - dt * 1.7); flash.intensity = game.flare ** 2 * 30;
  for (const m of heroMats) if (m.name !== 'runes') m.color.setScalar(1 + .4 * n); else m.emissiveIntensity = .35 + n * .3 + (game.mode === 'night' ? hero.charge * (full ? 1 + .25 * Math.sin(t * 9) : .6) : .2) + game.flare * 1.4;
  const u = wave.userData; if (u.t != null) { u.t += dt * 2.6; wave.scale.setScalar(u.r * (.25 + .75 * (1 - (1 - Math.min(1, u.t)) ** 3))); wave.material.opacity = Math.max(0, 1 - u.t); if (u.t > 1) u.t = null; }
  const q = crack.userData; if (q.t != null) { q.t += dt / 2; crack.scale.setScalar(q.s * Math.min(1, q.t * 14)); crack.material.opacity = Math.max(0, 1 - q.t) ** 1.5; if (q.t > 1) q.t = null; }
  // trees in front of the hero turn see-through
  const hx = hero.pos.dot(camRight), hy = hero.pos.dot(camUp), hd = hero.pos.dot(camDir), c = Math.cos(pitch), p = new THREE.Vector3();
  for (const f of fades) {
    p.set(f.x, 0, f.z); const dx = Math.abs(p.dot(camRight) - hx), dy = hy + .7 * c - p.dot(camUp), hide = p.dot(camDir) > hd - .3 && dx < f.r + .35 && dy > f.y0 * c - 1.1 && dy < f.y1 * c + .9;
    const o = f.mat.opacity = damp(f.mat.opacity, hide ? .28 : 1, 8, dt), tr = o < .985; if (tr !== f.mat.transparent) { f.mat.transparent = tr; f.mat.needsUpdate = true; }
  }
}

function tick(dt) { // the rules; no drawing, so tests can run whole nights in a moment
  game.time += dt;
  runNight(dt); moveHero(dt); animateHero(dt); moveGlooms(dt); moveHens(dt);
  if (game.lesson === 2 && game.time > game.lessonEnd) { game.lesson = 3; hint(); }
}
let last = 0;
function frame(now) {
  keepUp(now - last);
  const dt = Math.min(.05, Math.max(.001, (now - last) / 1000)); last = now;
  if (game.freeze > 0) game.freeze -= dt; else tick(dt);
  hero.group.position.copy(hero.pos); hero.group.rotation.y = facing(hero.yaw); hero.group.updateMatrixWorld(true);
  sound.groove(game.dawn, braziers.filter(b => b.lit).length < 2 && game.mode === 'night');
  atmosphere(dt); drawGlooms(); fx.update(dt); rig?.update(); aim(dt);
  if (game.retro) retro.render(renderer, scene, cam); else renderer.render(scene, cam);
}

async function loadHero() {
  const res = await fetch(new URL('./hero-data.js', import.meta.url));
  if (!res.ok) throw new Error(`hero-data.js: ${res.status}`);
  const text = new TextDecoder(); let got = '';
  for (const reader = res.body.getReader(); ;) {
    const { done, value } = await reader.read(); if (done) break;
    got += text.decode(value, { stream: true });
    const p = Math.min(1, got.length / HERO_CHARS); $('bar').style.width = `${p * 100}%`; $('enter-label').textContent = `Loading ${Math.round(p * 100)}%`;
  }
  const raw = atob(got.slice(got.indexOf("'") + 1, got.lastIndexOf("'")));
  return new GLTFLoader().parseAsync(Uint8Array.from(raw, c => c.charCodeAt(0)).buffer, '');
}

async function start(saved) {
  for (const b of braziers) b.lit = true;
  resize(); aim(.016); atmosphere(.016); renderer.render(scene, cam);
  try { setHero(await loadHero()); } catch (e) { console.error(e); $('enter-label').textContent = 'The hero did not load. Reload the page to try again.'; return; }
  for (const n of ['retro', 'rig']) if (saved?.[n]) toggle(n, true);
  if (saved?.sound === false) toggle('sound', false);
  $('enter-label').textContent = 'Start the night'; $('enter').disabled = false; $('bar').style.width = '0';
  for (const [x, z, big] of [[-2.6, -.6], [-1.1, -3.4], [.9, -2.35, true], [-1.9, -5], [-4, 2.2]]) { addGloom(x, z, big); glooms.at(-1).grow = 1; } // onlookers for the title
  sync();
  if (saved?.mode === 'night' || saved?.mode === 'dawn') { // pick the run up where a page update interrupted it
    startRun(); Object.assign(game, { night: saved.night, score: saved.score, dawn: saved.dawn, armed: true, lesson: 3 }); braziers.forEach((b, i) => { b.lit = saved.lit[i]; }); if (!braziers.some(b => b.lit)) braziers[0].lit = true; hero.pos.set(saved.x, 0, saved.z); sync();
  }
  renderer.setAnimationLoop(frame);
}
window.claude?.hot?.snapshot?.(() => ({ mode: game.mode, night: game.night, score: game.score, dawn: game.dawn, lit: braziers.map(b => b.lit), x: hero.pos.x, z: hero.pos.z, retro: game.retro, rig: game.rig, sound: sound.on }));
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});

// a handle for tests, and for curious people with the console open
window.square = { RULES, hero, game, braziers, hens, keys, renderer, slam, toggle, begin, tick, reach, view, sync, sound, get glooms() { return glooms; } };
