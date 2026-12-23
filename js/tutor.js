/* Modo tutorial: lecciones cortas. Cada una prepara la situación, explica las teclas
   y detecta cuando la haces bien. El compañero obedece un guion (no es una IA). */
(function () {
'use strict';
const G = window.G;
const $ = id => document.getElementById(id);
const STORE = 'lucha-tutor-v1';
let done = [];
try { done = JSON.parse(localStorage.getItem(STORE) || '[]'); if (!Array.isArray(done)) done = []; } catch (e) { done = []; }
const saveDone = () => { try { localStorage.setItem(STORE, JSON.stringify(done)); } catch (e) { /* sin almacenamiento */ } };

// Compañero con guion: pulsaciones programadas y machaque
class TutorCtrl {
  constructor() { this.human = false; this.out = { mx: 0, mz: 0, p: {}, h: {} }; this.queue = []; this.mash = null; this.acc = 0; }
  press(b, delay) { this.queue.push({ b, t: delay || 0 }); }
  read() {
    const o = this.out; o.p = {}; o.h = {}; o.mx = o.mz = 0;
    for (let k = this.queue.length - 1; k >= 0; k--) { const e = this.queue[k]; e.t -= G.DT; if (e.t <= 0) { o.p[e.b] = true; this.queue.splice(k, 1); } }
    if (this.mash) { this.acc += G.DT * this.mash[1]; if (this.acc >= 1) { this.acc -= 1; o.p[this.mash[0]] = true; } }
    return o;
  }
}
G.TutorCtrl = TutorCtrl;

/* ---------- utilidades para preparar situaciones ---------- */
function fresh(m) {
  G.slowTarget = 1;
  m.phase = 'live'; m.phaseT = 0; m.result = null; m.chain = 0; m.pendingTech = false;
  m.score = [0, 0];
  for (const f of m.f) { f.stam = 100; f.passive = 0; f.jolt = 0; }
  m.f[1].ctrl.queue.length = 0; m.f[1].ctrl.mash = null;
}
function neutral(m, dist) {
  fresh(m);
  m.toNeutral(true); m.resetCenter();
  const [a, b] = m.f;
  a.x = -dist / 2; b.x = dist / 2; a.z = b.z = 0; a.yaw = Math.PI / 2; b.yaw = -Math.PI / 2;
}
function ground(m, playerTop) {
  neutral(m, 1);
  const [a, b] = m.f;
  m.startGround(playerTop ? a : b, playerTop ? b : a, { x: 0, z: 0, yaw: 0.3 });
  m.inter.cd = 0.4;
}
function clinch(m, mine, his) {
  neutral(m, 0.8);
  const it = m.startClinch(m.f[0], m.f[1]);
  it.grip = [mine, his]; it.cd = [0.2, 0.2];
}
function scramble(m) { neutral(m, 0.9); m.stuff({ A: m.f[1], D: m.f[0] }); m.inter.t = 0; }
function pin(m, playerTop) {
  neutral(m, 1);
  const [a, b] = m.f;
  m.startPin(playerTop ? a : b, playerTop ? b : a, { x: 0, z: 0, yaw: 0.3 });
}
const T = m => (m.inter ? m.inter.type : null);
// en las lecciones de lanzamientos el agarre necesario se mantiene aunque un intento falle
const keepGrip = n => m => { const it = m.inter; if (T(m) === 'clinch' && !it.setup && it.grip[0] < n) { it.grip[0] = n; it.grip[1] = 1; } };
const isMove = (k, ...keys) => keys.includes(k);

/* ---------- lecciones ---------- */
// K(b): nombre de la tecla/botón · MV: cómo moverse
const LESSONS = [
  { g: 'De pie', t: 'Moverse', need: [null],
    d: (K, MV) => `Muévete con ${MV}. Acércate al compañero hasta quedar a un paso de él.`,
    setup: m => neutral(m, 3.4),
    tick: (m) => Math.hypot(m.f[1].x - m.f[0].x, m.f[1].z - m.f[0].z) < 1.25 && 'ok' },
  { g: 'De pie', t: 'Doble pierna', need: [null, 'contact'],
    d: K => `A uno o dos pasos del rival pulsa ${K('a1')}: entras a las dos piernas y lo derribas (+2).`,
    setup: m => neutral(m, 1.4), ok: (e, x) => e === 'move' && x === 'doubleLeg' },
  { g: 'De pie', t: 'Pierna simple', need: [null, 'contact', 'leg'],
    d: K => `Pulsa ${K('a2')} para entrar a una pierna. Al levantarla hay forcejeo: <b>machaca ${K('a2')}</b> hasta llenar tu barra y terminar el derribo (+2).`,
    setup: m => neutral(m, 1.3), mash: m => T(m) === 'leg' && ['def', 2], ok: (e, x) => e === 'move' && x === 'singleLeg' },
  { g: 'De pie', t: 'Pierna por fuera', need: [null, 'contact', 'leg'],
    d: (K, MV) => `Mantén ${MV} <b>hacia un lado</b> y pulsa ${K('a2')}: entras por fuera. Es más fácil de defender que la doble pierna, así que <b>machaca ${K('a2')}</b> con fuerza.`,
    setup: m => neutral(m, 1.3), mash: m => T(m) === 'leg' && ['def', 1.6], ok: (e, x) => e === 'move' && x === 'outsideSingle' },
  { g: 'De pie', t: 'Finta', need: [null],
    d: K => `${K('a3')} hace una finta: amagas un ataque para que el rival reaccione. Pruébala.`,
    setup: m => neutral(m, 1.6), tick: m => m.f[0].st === 'feint' && 'ok' },
  { g: 'De pie', t: 'Sprawl', need: [null, 'contact'],
    d: K => `El compañero se va a lanzar a tus piernas. Pulsa ${K('def')} <b>justo cuando entre</b> para hacer sprawl.`,
    setup: m => neutral(m, 1.5),
    tick: (m, L) => { if (!m.inter && m.f[1].st === 'stance' && L.t > L.next) { m.beginShot(m.f[1], 'double'); L.next = L.t + 3.2; } },
    ok: e => e === 'sprawl' },
  { g: 'De pie', t: 'Pasar a la espalda', need: ['scramble'],
    d: K => `Hiciste sprawl y tienes su cabeza abajo (front headlock). Pulsa ${K('a1')} para pasar a su espalda (+2).`,
    setup: scramble, ok: (e, x) => e === 'move' && x === 'goBehind' },
  { g: 'De pie', t: 'Cocodrilo (corbata)', need: ['scramble'],
    d: (K, MV) => `Desde el front headlock pulsa ${K('a3')} con ${MV} hacia un lado: agarras cabeza y brazo y lo haces rodar (+2).`,
    setup: scramble, ok: (e, x) => e === 'move' && isMove(x, 'cocodrilo', 'cocodriloR') },

  { g: 'Agarre', t: 'Agarre y mejorar el agarre', need: [null, 'clinch'],
    d: K => `Acércate y pulsa ${K('grab')} para agarrar el cuello. Púlsalo otra vez para subir a <b>underhook</b> y otra más para el <b>body lock</b>.`,
    setup: m => neutral(m, 1.1), ok: (e, x) => e === 'grip' && x >= 3 },
  { g: 'Agarre', t: 'Lanzamiento de brazo', need: ['clinch'],
    d: K => `Ya estás en el agarre de cuello. Pulsa ${K('a1')} para lanzarlo por el brazo (+4).`,
    setup: m => clinch(m, 1, 1), tick: keepGrip(1), ok: (e, x) => e === 'move' && x === 'armThrow' },
  { g: 'Agarre', t: 'Lanzamiento de cadera', need: ['clinch'],
    d: K => `Con underhook, pulsa ${K('a2')}: metes la cadera y lo lanzas (+4).`,
    setup: m => clinch(m, 2, 1), tick: keepGrip(2), ok: (e, x) => e === 'move' && x === 'hipToss' },
  { g: 'Agarre', t: 'Suplex', need: ['clinch'],
    d: K => `Con body lock, pulsa ${K('a3')}: suplex de gran amplitud (+5).`,
    setup: m => clinch(m, 3, 1), tick: keepGrip(3), ok: (e, x) => e === 'move' && x === 'suplex' },

  { g: 'Contraataques', t: 'Bloquear un lanzamiento', need: ['clinch'],
    d: K => `El compañero va a cargar un lanzamiento (aparece la barra <b>Carga</b>). Pulsa ${K('def')} en ese momento para bloquearlo.`,
    setup: m => clinch(m, 1, 1),
    tick: (m, L) => { const it = m.inter; if (T(m) === 'clinch' && !it.setup && L.t > L.next) { m.tryThrow(m.f[1], m.f[0], 'armThrow', 1); L.next = L.t + 2.6; } },
    ok: (e, x) => e === 'block' || (e === 'move' && x === 'throwCounter') },
  { g: 'Contraataques', t: 'Suplex de espaldas', need: ['clinch'],
    d: K => `El compañero va a entrar de cadera. En ese instante <b>te da la espalda</b>: pulsa ${K('a3')} para lanzarlo hacia atrás (+4).`,
    setup: m => clinch(m, 1, 2),
    tick: (m, L) => { const it = m.inter; if (T(m) === 'clinch' && !it.setup && L.t > L.next) { m.f[1].stam = 100; m.tryThrow(m.f[1], m.f[0], 'hipToss', 2); L.next = L.t + 3; } },
    ok: (e, x) => e === 'move' && x === 'backSuplex' },
  { g: 'Contraataques', t: 'Uchimata contra el derribo', need: [null, 'contact'],
    d: K => `Cuando el compañero se lance a tus piernas, pulsa ${K('a3')} para la uchimata (+4). Si entra desde lejos hay forcejeo y tienes más tiempo.`,
    setup: m => neutral(m, 1.7),
    tick: (m, L) => { if (!m.inter && m.f[1].st === 'stance' && L.t > L.next) { m.beginShot(m.f[1], 'double'); L.next = L.t + 3.4; } },
    ok: (e, x) => e === 'move' && x === 'uchimata' },
  { g: 'Contraataques', t: 'Defender la pierna levantada', need: [null, 'contact', 'leg'],
    d: K => `Te van a levantar una pierna. Cuando pase, <b>machaca ${K('def')}</b> para liberarla, o pulsa ${K('a3')} para sacar la uchimata desde ahí.`,
    setup: m => neutral(m, 1.3), mash: m => T(m) === 'leg' && ['a2', 2.6],
    tick: (m, L) => { if (!m.inter && m.f[1].st === 'stance' && L.t > L.next) { m.beginShot(m.f[1], 'single', 1); L.next = L.t + 3.6; } },
    ok: (e, x, f, m) => e === 'legFree' || (e === 'move' && x === 'uchimata') },

  { g: 'Suelo', t: 'Giro de cintura', need: ['ground'],
    d: (K, MV) => `Estás encima. Pulsa ${K('a1')} con ${MV} hacia un lado: lo abrazas y ruedan juntos (+2).`,
    setup: m => ground(m, true), ok: (e, x) => e === 'move' && isMove(x, 'gutWrench', 'gutWrenchR') },
  { g: 'Suelo', t: 'Media nelson', need: ['ground'],
    d: K => `Pulsa ${K('a3')} para la media nelson y <b>machaca ${K('a3')}</b> para ganarle la barra y voltearlo (+2).`,
    setup: m => ground(m, true), mash: m => T(m) === 'ground' && m.inter.setup && m.inter.setup.kind === 'halfNelson' && ['def', 1.8],
    ok: (e, x) => e === 'move' && x === 'halfNelson' },
  { g: 'Suelo', t: 'Barrida de tobillos', need: ['ground'],
    d: K => `Pulsa ${K('a2')}: atrapas sus tobillos y lo haces rodar (+2). Si no entra, vuelve a probar.`,
    setup: m => ground(m, true), ok: (e, x) => e === 'move' && x === 'legLace' },
  { g: 'Suelo', t: 'Hacer base contra el giro', need: ['ground'],
    d: (K, MV) => `Estás abajo. Cuando te quieran girar aparece una flecha: empuja ${MV} <b>hacia ese lado</b> para hacer base.`,
    setup: m => ground(m, false),
    tick: (m, L) => { const it = m.inter; if (T(m) === 'ground' && !it.setup && L.t > L.next) { it.setup = { id: 'tg' + L.t, kind: 'gutWrench', t: 0, blocked: null, spam: false, side: Math.random() < 0.5 ? 1 : -1, base: 0, cA: 0.08, cD: 0 }; m.f[1].bump(0.8); L.next = L.t + 2.8; } },
    ok: e => e === 'base' },
  { g: 'Suelo', t: 'Resistir la media nelson', need: ['ground'],
    d: K => `Te aplican la media nelson: <b>machaca ${K('def')}</b> para ganarle la barra.`,
    setup: m => ground(m, false), mash: m => T(m) === 'ground' && m.inter.setup && m.inter.setup.kind === 'halfNelson' && ['a3', 2.4],
    tick: (m, L) => { const it = m.inter; if (T(m) === 'ground' && !it.setup && L.t > L.next) { it.setup = { id: 'tn' + L.t, kind: 'halfNelson', t: 0, blocked: null, spam: false, side: 0, base: 0, cA: 0.08, cD: 0 }; L.next = L.t + 2.6; } },
    ok: e => e === 'resist' },
  { g: 'Suelo', t: 'Escapar de abajo', need: ['ground'],
    d: K => `<b>Machaca ${K('def')}</b> hasta llenar la barra de escape y levantarte.`,
    setup: m => ground(m, false), ok: e => e === 'escape' },

  { g: 'Tocado', t: 'Ganar por tocado', need: ['pin'],
    d: K => `El rival quedó de espaldas. <b>Machaca ${K('a1')}</b> para apretar hasta llenar la barra: ¡así se gana por caída!`,
    setup: m => pin(m, true), ok: e => e === 'fall' },
  { g: 'Tocado', t: 'Hacer puente', need: ['pin'],
    d: K => `Te tienen de espaldas: <b>machaca ${K('def')}</b> para hacer puente y darte la vuelta antes de que se llene su barra.`,
    setup: m => pin(m, false), mash: m => T(m) === 'pin' && ['a1', 1.2], ok: e => e === 'bridge' }
];

/* ---------- estado ---------- */
const TU = (G.tutor = { lessons: LESSONS, cur: 0, done: () => done });
let L = null, match = null;
const keyName = b => {
  const s = G.SCHEMES.solo, pad = match && match.f[0].ctrl.pad != null && G.input.pads[match.f[0].ctrl.pad];
  return `<kbd>${pad ? G.padName[b] : G.keyName(s[b][0])}</kbd>`;
};
const mvName = () => (G.touch ? 'el joystick' : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>');

TU.start = function (i) {
  TU.cur = Math.max(0, Math.min(LESSONS.length - 1, i | 0));
  G.startMatch({
    mode: 'tutor', kind: 'tutor', level: 0,
    opp: { name: 'Compañero', country: 'Tutorial', look: { suit: 0x1f5fd6, skin: 0xd6a07a, hair: 0x241811 }, voice: 0.92 },
    onEvent: onEvent,
    onStart: m => { match = m; begin(); }
  });
};
function begin() {
  const les = LESSONS[TU.cur];
  L = { t: 0, next: 1.2, ok: false, okT: 0, lost: 0 };
  les.setup(match);
  match.ui('msg', les.t, 'Lección ' + (TU.cur + 1), 'gold');
  render();
}
function onEvent(name, f, extra, m) {
  if (!L || L.ok || m !== match || !f || f.idx !== 0) return;
  const les = LESSONS[TU.cur];
  if (les.ok && les.ok(name, extra, f, m)) success();
}
function success() {
  L.ok = true; L.okT = 0;
  if (!done.includes(TU.cur)) { done.push(TU.cur); saveDone(); }
  G.audio.ding && G.audio.ding(true);
  render();
}
TU.update = function (m, dt) {
  if (!L || m !== match) return;
  const les = LESSONS[TU.cur];
  L.t += dt;
  const c = m.f[1].ctrl;
  c.mash = les.mash ? (les.mash(m) || null) : null;
  if (!L.ok && les.tick && m.phase === 'live' && les.tick(m, L) === 'ok') success();
  // si la situación se perdió (y no hay una técnica en curso), se vuelve a preparar
  const t = T(m);
  if (!L.ok && m.phase === 'live' && t !== 'move' && !les.need.includes(t)) { L.lost += dt; if (L.lost > 0.9) { les.setup(m); L.lost = 0; L.next = L.t + 1.2; } }
  else L.lost = 0;
  if (m.phase === 'stop' && m.phaseT > 1.4) { les.setup(m); L.next = L.t + 1.2; }
  if (L.ok) {
    L.okT += dt;
    // tras la técnica, vuelve a preparar para practicar más (o pasa a la siguiente con el botón)
    if (L.okT > 2.6 && t !== 'move') { L.ok = false; les.setup(m); L.next = L.t + 1.2; render(); }
  }
};
function render() {
  const el = $('tut'); if (!el) return;
  const les = LESSONS[TU.cur];
  el.classList.toggle('ok', !!(L && L.ok));
  el.querySelector('.tutN').textContent = `Lección ${TU.cur + 1} de ${LESSONS.length} · ${les.g}`;
  el.querySelector('.tutT').innerHTML = (done.includes(TU.cur) ? '<i>✓</i> ' : '') + les.t;
  el.querySelector('.tutD').innerHTML = (L && L.ok) ? '<b class="tutOk">¡Bien hecho!</b> Repítela para practicar o pasa a la siguiente.' : les.d(keyName, mvName());
  el.querySelector('[data-t=prev]').disabled = TU.cur === 0;
  el.querySelector('[data-t=next]').textContent = TU.cur === LESSONS.length - 1 ? 'Terminar' : 'Siguiente ▶';
}
TU.state = () => L;
TU.show = function (on) { const el = $('tut'); if (el) el.classList.toggle('hidden', !on); if (on) render(); };

/* ---------- interfaz ---------- */
function build() {
  const el = $('tut');
  const keep = e => e.preventDefault();
  el.querySelectorAll('button').forEach(b => {
    b.addEventListener('mousedown', keep);
    b.addEventListener('click', () => {
      b.blur(); G.audio.click();
      const a = b.dataset.t;
      if (a === 'prev') { TU.cur--; begin(); }
      else if (a === 'rep') begin();
      else if (a === 'next') { if (TU.cur < LESSONS.length - 1) { TU.cur++; begin(); } else { G.toMenu(); TU.openList(); } }
      else if (a === 'list') { G.toMenu(); TU.openList(); }
    });
  });
  $('tutList').addEventListener('click', e => {
    const b = e.target.closest('[data-l]'); if (!b) return;
    G.audio.click(); TU.start(+b.dataset.l);
  });
}
TU.openList = function () {
  let html = '', g = '';
  LESSONS.forEach((les, i) => {
    if (les.g !== g) { g = les.g; html += `<h3>${g}</h3>`; }
    const ok = done.includes(i);
    html += `<button class="rung ${ok ? 'done' : ''}" data-l="${i}"><div class="lv">${ok ? '✓' : i + 1}</div><div><b>${les.t}</b></div><i>${ok ? 'Hecha' : ''}</i></button>`;
  });
  $('tutList').innerHTML = html;
  $('tutProg').textContent = `${done.length} de ${LESSONS.length} lecciones hechas.`;
  G.ui.show('tutor');
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
