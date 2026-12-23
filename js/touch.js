/* Controles táctiles: joystick flotante a la izquierda y botones a la derecha.
   Escriben en G.input como si fueran teclas (códigos T_*), así la lógica del juego no cambia.
   Cada botón muestra lo que hace en ese momento (lo actualiza ui.js con G.touchUI.update). */
(function () {
'use strict';
const G = window.G, IN = G.input;
const qs = new URLSearchParams(location.search);
G.app = qs.has('android') || /LuchaOlimpicaApp/.test(navigator.userAgent);
let coarse = false;
try { coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches; } catch (e) { /* */ }
G.touch = G.app || qs.has('touch') || (coarse && navigator.maxTouchPoints > 0);
if (G.app) document.documentElement.classList.add('app');
if (!G.touch) return;
document.documentElement.classList.add('touch');

// Nombres de los botones (aparecen en consejos y ayudas)
const NAMES = { a1: 'A', a2: 'B', a3: 'C', grab: 'Agarre', def: 'Def' };
const BTNS = ['a1', 'a2', 'a3', 'grab', 'def'];
const S = G.SCHEMES.solo;
for (const b of BTNS) S[b].unshift('T_' + b);
S.up.unshift('T_up'); S.down.unshift('T_down'); S.left.unshift('T_left'); S.right.unshift('T_right');
const kn = G.keyName;
G.keyName = c => {
  if (c === 'T_up') return 'Joystick';
  if (c === 'T_down' || c === 'T_left' || c === 'T_right') return '';
  if (c.startsWith('T_')) return NAMES[c.slice(2)] || c;
  return kn(c);
};
G.touchNames = NAMES;
IN.stick = { x: 0, y: 0 };

const root = document.createElement('div');
root.id = 'touch';
root.className = 'hidden';
root.innerHTML = `
  <div class="tzone" id="tzone"><div class="tbase" id="tbase"><div class="tknob" id="tknob"></div></div><div class="tcap" id="tcapMv"></div></div>
  <div class="tbtns">${BTNS.map(b => `<button class="tb tb-${b}" data-b="${b}" aria-label="${NAMES[b]}"><b>${NAMES[b]}</b><small></small></button>`).join('')}</div>
  <div class="ttop"><button id="tPause" aria-label="Pausa"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg></button><button id="tCam" aria-label="Cambiar cámara"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h3l2-3h8l2 3h3v11H3z"/><circle cx="12" cy="13" r="3.5"/></svg></button></div>`;
document.body.appendChild(root);
const $ = id => document.getElementById(id);
const zone = $('tzone'), base = $('tbase'), knob = $('tknob');

// --- joystick ---
const R = 56;
let stickId = null, cx = 0, cy = 0;
function setStick(x, y) {
  let dx = x - cx, dy = y - cy;
  const d = Math.hypot(dx, dy);
  if (d > R) { dx *= R / d; dy *= R / d; }
  knob.style.transform = `translate(${dx}px,${dy}px)`;
  const nx = dx / R, ny = -dy / R, m = Math.hypot(nx, ny);
  IN.stick.x = m < 0.18 ? 0 : nx; IN.stick.y = m < 0.18 ? 0 : ny;
}
zone.addEventListener('pointerdown', e => {
  if (stickId !== null) return;
  e.preventDefault();
  stickId = e.pointerId; try { zone.setPointerCapture(e.pointerId); } catch (er) { /* sin captura */ }
  const zr = zone.getBoundingClientRect();
  cx = Math.min(Math.max(e.clientX, zr.left + R + 8), zr.right - R - 8);
  cy = Math.min(Math.max(e.clientY, zr.top + R + 8), zr.bottom - R - 8);
  base.style.left = (cx - zr.left) + 'px'; base.style.top = (cy - zr.top) + 'px';
  base.classList.add('on');
  setStick(e.clientX, e.clientY);
});
zone.addEventListener('pointermove', e => { if (e.pointerId === stickId) setStick(e.clientX, e.clientY); });
const endStick = e => {
  if (e.pointerId !== stickId) return;
  stickId = null; IN.stick.x = 0; IN.stick.y = 0;
  knob.style.transform = ''; base.classList.remove('on'); base.style.left = ''; base.style.top = '';
};
zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);

// --- botones ---
const vib = () => { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* */ } };
root.querySelectorAll('.tb').forEach(el => {
  const code = 'T_' + el.dataset.b;
  const ids = new Set();
  const down = e => {
    e.preventDefault();
    if (!G.audio.ctx) { G.audio.init(); G.audio.playSong(G.inMatch ? 'match' : 'menu'); }
    try { el.setPointerCapture(e.pointerId); } catch (_) { /* */ }
    ids.add(e.pointerId);
    if (!IN.keys[code]) IN.edge.add(code);
    IN.keys[code] = true; el.classList.add('down'); vib();
  };
  const up = e => {
    ids.delete(e.pointerId);
    if (ids.size) return;
    IN.keys[code] = false; el.classList.remove('down');
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('contextmenu', e => e.preventDefault());
});
$('tPause').addEventListener('click', () => { if (G.inMatch) G.setPaused(true); });
$('tCam').addEventListener('click', () => { if (G.inMatch) { G.cycleCam(); G.ui.camLabel(); G.ui.toast('Cámara: ' + G.camModeName()); } });
window.addEventListener('blur', () => { for (const b of BTNS) IN.keys['T_' + b] = false; IN.stick.x = IN.stick.y = 0; });

// --- leyendas según la situación ---
const btnEls = {};
root.querySelectorAll('.tb').forEach(el => { btnEls[el.dataset.b] = { el, cap: el.querySelector('small'), sig: null }; });
const capMv = $('tcapMv');
let mvSig = null;
G.touchUI = {
  show(on) { root.classList.toggle('hidden', !on); if (!on) { IN.stick.x = IN.stick.y = 0; for (const b of BTNS) IN.keys['T_' + b] = false; } },
  update(list) {
    const map = {};
    let mv = '';
    for (const [k, t, on, b] of list || []) {
      if (b === 'mv') mv = (k === 'Joystick' ? '' : k + ' ') + t;
      else if (b && !map[b]) map[b] = { t, on: on !== false };
    }
    for (const b of BTNS) {
      const e = btnEls[b], v = map[b];
      const sig = v ? v.t + (v.on ? '' : '~') : '';
      if (sig === e.sig) continue;
      e.sig = sig;
      e.cap.textContent = v ? v.t.replace(/^¡|!$/g, '') : '';
      e.el.classList.toggle('idle', !v || !v.on);
      e.el.classList.toggle('hot', !!v && /^¡/.test(v.t));
    }
    if (mv !== mvSig) { mvSig = mv; capMv.textContent = mv; capMv.classList.toggle('hot', /¡/.test(mv)); }
  }
};
})();
