/* Arranque, bucle principal y flujo entre menú y combate */
(function () {
'use strict';
const G = window.G;
const $ = id => document.getElementById(id);

if (!window.THREE) {
  $('loadmsg').textContent = 'No se pudo cargar el motor 3D. Revisa tu conexión a internet y recarga.';
  return;
}

const canvas = $('c');
G.initScene(canvas, G.ui.save.opts.q);
G.ui.init();
G.timeScale = 1; G.slowTarget = 1;

let match = null, matchCfg = null, paused = false;
G.inMatch = false;

function makeDemo() {
  const a = G.ROSTER[2], b = G.ROSTER[3];
  return new G.Match({
    mode: 'demo', period: 9999,
    p: [{ name: 'Rojo', look: G.PLAYER_LOOK, voice: 1 }, { name: b.name, look: b.look, voice: b.voice }],
    ctrl: [new G.AICtrl(3), new G.AICtrl(3)],
    onEnd: () => { if (!G.inMatch) startDemo(); }
  });
  void a;
}
function startDemo() {
  if (match) match.dispose();
  match = makeDemo();
}

G.startMatch = function (cfg) {
  G.audio.init();
  matchCfg = cfg;
  if (match) match.dispose();
  const pads = G.input.pads.length;
  let p, ctrl;
  if (cfg.mode === 'duo') {
    p = [{ name: 'Jugador 1', country: 'Rojo', look: G.PLAYER_LOOK, voice: 1.08 }, { name: 'Jugador 2', country: 'Azul', look: G.P2_LOOK, voice: 0.9 }];
    ctrl = [new G.HumanCtrl('p1', pads > 0 ? 0 : null), new G.HumanCtrl('p2', pads > 1 ? 1 : null)];
  } else {
    p = [{ name: 'Tú', country: 'Esquina roja', look: G.PLAYER_LOOK, voice: 1.08 }, { name: cfg.opp.name, country: cfg.opp.country, look: cfg.opp.look, voice: cfg.opp.voice }];
    ctrl = [new G.HumanCtrl('solo', pads > 0 ? 0 : null), cfg.mode === 'tutor' ? new G.TutorCtrl() : new G.AICtrl(cfg.level)];
  }
  match = new G.Match({
    mode: cfg.mode, p, ctrl, period: G.ui.save.opts.period,
    onEnd: m => G.ui.result(m, cfg),
    onEvent: cfg.onEvent
  });
  G.inMatch = true;
  G.ui.show(null);
  G.ui.hud(true);
  G.ui.setupHud(match);
  G.audio.playSong('match');
  G.audio.crowd(1);
  canvas.focus({ preventScroll: true });
  if (cfg.onStart) cfg.onStart(match);
};

G.toMenu = function () {
  G.inMatch = false;
  G.ui.hud(false);
  G.ui.show('menu');
  startDemo();
  G.audio.playSong('menu');
  G.audio.crowd(0.6);
};

G.setPaused = function (v, silent) {
  if (!G.inMatch || (match && match.phase === 'over')) v = false;
  paused = v;
  G.ui.show(v ? 'pause' : null);
  if (!silent && G.audio.ctx) G.audio.click();
  if (!v) canvas.focus({ preventScroll: true });
};

// Teclas globales
G.onKey = function (e) {
  if (!G.audio.ctx) G.audio.init();
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (G.inMatch && G.ui.current !== 'result') G.setPaused(!paused);
    else if (!G.inMatch && G.ui.current && G.ui.current !== 'menu') G.ui.show('menu');
  }
  if (e.code === 'KeyC' && G.inMatch) { G.cycleCam(); G.ui.camLabel(); G.ui.toast('Cámara: ' + G.camModeName()); }
};
window.addEventListener('pointerdown', () => { if (!G.audio.ctx) { G.audio.init(); G.audio.playSong(G.inMatch ? 'match' : 'menu'); G.audio.crowd(G.inMatch ? 1 : 0.6); } }, { once: false });

// Cámara con el ratón
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!drag) return; G.cam.user -= (e.clientX - drag.x) * 0.006; drag.x = e.clientX; });
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); G.cam.zoom = Math.min(1.7, Math.max(0.55, G.cam.zoom * (e.deltaY > 0 ? 1.08 : 0.93))); }, { passive: false });
window.addEventListener('resize', G.resize);

// Bucle
let last = performance.now(), acc = 0, t = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(0.05, (now - last) / 1000); last = now;
  t += rdt;
  const IN = G.input;
  IN.poll();
  if (G.inMatch && IN.anyPadButton(9)) G.setPaused(!paused);
  const K = IN.keys;
  if (K.KeyQ) G.cam.user += rdt * 1.6;
  if (K.KeyE) G.cam.user -= rdt * 1.6;
  G.timeScale += (G.slowTarget - G.timeScale) * Math.min(1, rdt * 10);
  const dt = rdt * G.timeScale;
  if (match && !paused) {
    acc += dt;
    let n = 0;
    while (acc >= G.DT && n < 6) {
      match.update(G.DT, n === 0);
      if (n === 0) IN.consumed = true;
      acc -= G.DT; n++;
    }
    if (acc > G.DT * 6) acc = 0;
    match.render(dt);
  }
  if (match) {
    const it = match.inter;
    const freeze = !!(it && it.type !== 'clinch');
    if (!G.devCam) G.updateCamera(rdt, match.f[0].rootPos, match.f[1].rootPos, { freeze, close: it && it.type === 'pin', orbit: !G.inMatch });
    if (!paused) G.ui.update(match, rdt);
  }
  G.updateArena(rdt, t);
  if (!G.devLoopOff) G.renderer.render(G.scene, G.camera);
}

// Inicio
startDemo();
for (let i = 0; i < 30; i++) match.update(G.DT, false);
$('loading').classList.add('hidden');
G.ui.show('menu');
G.audio.playSong('menu');
requestAnimationFrame(frame);

// Herramientas de desarrollo (consola)
G.dev = {
  get match() { return match; },
  pose(name) { if (!match) return; for (const f of match.f) { f.tRes = G.poseRes(name); } },
  // Vista fija de una técnica en u (0..1) para revisar las animaciones
  view(key, u, yaw, dist, pitch) {
    if (!G.inMatch) G.startMatch({ mode: 'train', kind: 'train', level: 0, opp: G.ROSTER[0] });
    const m = match; m.phase = 'live';
    m.startMove(key, m.f[0], m.f[1], { x: 0, z: 0, yaw: 0 });
    m.inter.t = u * m.inter.def.dur; m.updateMove(0);
    for (const f of m.f) { f.snap(); f.rig.root.position.copy(f.rootPos); f.rig.root.quaternion.copy(f.rootQuat); f.rig.apply(f.cur); }
    m.ref.rig.root.visible = false;
    const c = G.camera, d = dist || 4.2, p = pitch == null ? 0.35 : pitch, y = yaw == null ? 1.57 : yaw;
    c.position.set(-Math.sin(y) * Math.cos(p) * d, 0.7 + Math.sin(p) * d, -Math.cos(y) * Math.cos(p) * d);
    c.lookAt(0, 0.7, 0);
    if (!G.devGrid) G.renderer.render(G.scene, c);
    paused = true; G.devCam = true; G.ui.show(null); G.ui.hud(false);
  },
  pose2(a, b, yaw) { // dos poses estáticas lado a lado
    if (!G.inMatch) G.startMatch({ mode: 'train', kind: 'train', level: 0, opp: G.ROSTER[0] });
    const m = match; m.ref.rig.root.visible = false;
    [a, b].forEach((n, i) => { const f = m.f[i]; f.tRes = G.poseRes(n); f.tPos.set(i ? 0.7 : -0.7, f.tRes.h, 0); f.tQuat.setFromAxisAngle(G.VY, yaw || 0); f.snap(); f.rig.root.position.copy(f.rootPos); f.rig.root.quaternion.copy(f.rootQuat); f.rig.apply(f.cur); });
    const c = G.camera; c.position.set(0, 1.2, 4); c.lookAt(0, 0.6, 0); G.renderer.render(G.scene, c);
    paused = true; G.devCam = true; G.ui.show(null); G.ui.hud(false);
  },
  // Cuadrícula de fotogramas de una técnica (revisión visual)
  grid(key, us, yaw, dist, pitch) {
    G.devLoopOff = true; G.devGrid = true;
    const R = G.renderer, c = G.camera, W = window.innerWidth, H = window.innerHeight;
    R.setScissorTest(true); R.autoClear = false; R.clear();
    const n = us.length, cols = n <= 2 ? n : Math.ceil(n / 2), rows = n <= 2 ? 1 : 2;
    us.forEach((u, i) => {
      this.view(key, u, yaw, dist, pitch);
      const col = i % cols, row = Math.floor(i / cols), w = W / cols, h = H / rows;
      R.setViewport(col * w, (rows - 1 - row) * h, w, h); R.setScissor(col * w, (rows - 1 - row) * h, w, h);
      c.aspect = w / h; c.updateProjectionMatrix();
      const d = dist || 4.2, p = pitch == null ? 0.3 : pitch, y = yaw == null ? 1.57 : yaw;
      const a = match.f[0].rootPos, b = match.f[1].rootPos, tx = (a.x + b.x) / 2, tz = (a.z + b.z) / 2;
      c.position.set(tx - Math.sin(y) * Math.cos(p) * d, 0.6 + Math.sin(p) * d, tz - Math.cos(y) * Math.cos(p) * d); c.lookAt(tx, 0.6, tz);
      R.render(G.scene, c);
    });
    G.devGrid = false; R.setScissorTest(false); R.autoClear = true; R.setViewport(0, 0, W, H); c.aspect = W / H; c.updateProjectionMatrix();
  },
  move(key, u) {
    const m = match; m.phase = 'live';
    m.startMove(key, m.f[0], m.f[1], { x: 0, z: 0, yaw: Math.PI / 2 });
    if (u != null) { m.inter.t = u * m.inter.def.dur; m.updateMove(0); for (const f of m.f) f.snap(); }
  }
};
})();
