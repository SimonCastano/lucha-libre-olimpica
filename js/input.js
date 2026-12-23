/* Teclado y mandos. Cada controlador entrega: mx, mz (dirección en el mundo), p (pulsado este instante), h (mantenido) */
(function () {
'use strict';
const G = window.G;
const IN = (G.input = { keys: {}, edge: new Set(), frameEdge: new Set(), pads: [], padPrev: [], padEdge: [] });

const SCHEMES = {
  solo: { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    a1: ['KeyJ', 'KeyF'], a2: ['KeyK', 'KeyG'], grab: ['KeyL', 'KeyR'], a3: ['KeyI', 'KeyT'], def: ['Space', 'ShiftLeft'] },
  p1: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
    a1: ['KeyF'], a2: ['KeyG'], grab: ['KeyR'], a3: ['KeyT'], def: ['Space', 'ShiftLeft'] },
  p2: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
    a1: ['KeyK', 'Numpad1'], a2: ['KeyL', 'Numpad2'], grab: ['KeyI', 'Numpad4'], a3: ['KeyO', 'Numpad5'], def: ['ShiftRight', 'Enter', 'Numpad0'] }
};
G.SCHEMES = SCHEMES;
const KEYNAME = c => ({ Space: 'Espacio', ShiftLeft: 'Shift', ShiftRight: 'Shift der.', Enter: 'Enter', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[c] ||
  c.replace('Key', '').replace('Numpad', 'Num '));
G.keyName = KEYNAME;
const PADNAME = { a1: 'A', a2: 'X', grab: 'LB', a3: 'Y', def: 'B' };
G.padName = PADNAME;

const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);
window.addEventListener('keydown', e => {
  if (BLOCK.has(e.code) && !(e.target && e.target.tagName === 'BUTTON' && e.code === 'Space' && !G.inMatch)) e.preventDefault();
  if (G.inMatch && e.code === 'Space') e.preventDefault();
  if (!IN.keys[e.code]) IN.edge.add(e.code);
  IN.keys[e.code] = true;
  if (G.onKey) G.onKey(e);
}, { passive: false });
window.addEventListener('keyup', e => { IN.keys[e.code] = false; });
window.addEventListener('blur', () => { IN.keys = {}; });

// Llamar una vez por fotograma: fija las pulsaciones de este fotograma
// Las pulsaciones se acumulan hasta que un paso de la lógica las consume (consumed = true)
IN.consumed = true;
IN.poll = function () {
  const keep = !IN.consumed;
  if (keep) { for (const e of IN.edge) IN.frameEdge.add(e); } else IN.frameEdge = IN.edge;
  IN.edge = new Set();
  let pads = [];
  try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
  IN.pads = [];
  for (let i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected) IN.pads.push(pads[i]);
  const prevEdge = IN.padEdge;
  IN.padEdge = IN.pads.map((p, i) => {
    const prev = IN.padPrev[i] || [];
    const e = p.buttons.map((b, k) => (b.pressed && !prev[k]) || (keep && prevEdge[i] && prevEdge[i][k]));
    IN.padPrev[i] = p.buttons.map(b => b.pressed);
    return e;
  });
  IN.consumed = false;
};
IN.anyPadButton = function (k) { return IN.padEdge.some(e => e[k]); };

const PADMAP = { a1: [0], a2: [2], grab: [4, 5], a3: [3], def: [1] };

class HumanCtrl {
  constructor(scheme, padIndex) {
    this.s = SCHEMES[scheme]; this.scheme = scheme; this.pad = padIndex; this.human = true;
    this.out = { mx: 0, mz: 0, p: {}, h: {} };
    this.flash = {}; this.moving = false; // para iluminar las teclas en pantalla
  }
  read(match, i, firstTick) {
    const o = this.out, s = this.s, K = IN.keys;
    const down = list => list.some(c => K[c]);
    const hit = list => list.some(c => IN.frameEdge.has(c));
    let ix = (down(s.right) ? 1 : 0) - (down(s.left) ? 1 : 0);
    let iy = (down(s.up) ? 1 : 0) - (down(s.down) ? 1 : 0);
    o.p = {}; o.h = {};
    for (const b of ['a1', 'a2', 'grab', 'a3', 'def']) {
      o.h[b] = down(s[b]);
      if (firstTick && hit(s[b])) o.p[b] = true;
    }
    // joystick táctil (analógico)
    if (IN.stick && (IN.stick.x || IN.stick.y)) { ix = IN.stick.x; iy = IN.stick.y; }
    const pad = this.pad != null ? IN.pads[this.pad] : null;
    if (pad) {
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.22) { ix = ax; iy = -ay; }
      const b = pad.buttons;
      if (b[12] && b[12].pressed) iy = 1; if (b[13] && b[13].pressed) iy = -1;
      if (b[14] && b[14].pressed) ix = -1; if (b[15] && b[15].pressed) ix = 1;
      const pe = IN.padEdge[this.pad] || [];
      for (const k in PADMAP) {
        if (PADMAP[k].some(n => b[n] && b[n].pressed)) o.h[k] = true;
        if (firstTick && PADMAP[k].some(n => pe[n])) o.p[k] = true;
      }
    }
    const len = Math.hypot(ix, iy);
    if (len > 1) { ix /= len; iy /= len; }
    const now = performance.now();
    for (const b in o.p) if (o.p[b]) this.flash[b] = now;
    this.moving = len > 0.2;
    const ca = G.camAxes();
    o.mx = ca.rx * ix + ca.fx * iy;
    o.mz = ca.rz * ix + ca.fz * iy;
    return o;
  }
  // Etiquetas para las ayudas en pantalla
  label(b) {
    const k = G.keyName(this.s[b][0]);
    if (this.pad != null && IN.pads[this.pad]) return PADNAME[b];
    return k;
  }
}
G.HumanCtrl = HumanCtrl;
})();
