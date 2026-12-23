/* Menús, marcador, ayudas contextuales y pantallas */
(function () {
'use strict';
const G = window.G;
const $ = id => document.getElementById(id);
const UI = (G.ui = {});
const SAVE_KEY = 'lucha-freestyle-v1';

const RED = 0xc41e2a, BLUE = 0x1d4fc4;
// Rivales del torneo, de menor a mayor dificultad (lv = nivel de la IA)
G.ROSTER = [
  ['Edilson Bedoya', 1, 0xc08a62, 0x15100c, 0.98, 0.95],
  ['Esteban Taborda', 1, 0xd9a47c, 0x2a1a10, 0.97, 1.0],
  ['Esteban Martínez', 1, 0xe0b08a, 0x3b2414, 1.0, 0.92],
  ['Sebastián Tilano', 2, 0xb47a52, 0x0e0b09, 1.02, 0.9],
  ['Simón Morales', 2, 0xd6a07a, 0x1a120c, 1.0, 0.96],
  ['Iván Duque Arango', 2, 0xe6b893, 0x4a2c16, 1.04, 0.85],
  ['Kevin Gómez', 3, 0xa86e48, 0x0b0b0b, 1.01, 0.98],
  ['Johan Pino', 3, 0xc99266, 0x1a120c, 1.05, 0.88],
  ['David Gutiérrez', 3, 0xdcaa84, 0x241811, 1.06, 0.84],
  ['Maicol Toro', 4, 0xb98258, 0x120d0a, 1.08, 0.8],
  ['Andrés Muñoz', 4, 0xe2b48c, 0x2e1c10, 1.07, 0.86],
  ['Carlos Izquierdo', 5, 0xcf9a70, 0x15100c, 1.09, 0.8],
  ['Simón Castaño', 5, 0xc68e64, 0x14100c, 1.1, 0.82]
].map(([name, lv, skin, hair, build, voice]) => ({ name, country: 'Club de lucha', lv, look: { suit: BLUE, skin, hair, build }, voice }));
G.rivalFor = lv => { const c = G.ROSTER.filter(r => r.lv === lv); return c[Math.floor(Math.random() * c.length)]; };
G.PLAYER_LOOK = { suit: RED, skin: 0xb9805a, hair: 0x14100c, build: 1.02 };
G.P2_LOOK = { suit: BLUE, skin: 0xe0ac85, hair: 0x3b2414, build: 1.02 };

/* ---------- Guardado ---------- */
UI.save = { ladder: 0, beaten: [], opts: { music: 55, sfx: 85, period: 120, cam: 'auto', q: G.touch ? 'low' : 'high' } };
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s) {
  UI.save.ladder = s.lad13 | 0; Object.assign(UI.save.opts, s.opts || {});
  // rivales vencidos (antes solo se guardaba cuántos en orden)
  UI.save.beaten = Array.isArray(s.bt13) ? s.bt13.filter(i => i >= 0 && i < 13) : Array.from({ length: Math.min(13, UI.save.ladder) }, (_, i) => i);
} } catch (e) { /* sin almacenamiento */ }
UI.persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ lad13: UI.save.ladder, bt13: UI.save.beaten, opts: UI.save.opts })); } catch (e) { /* ignorado */ } };

/* ---------- Pantallas ---------- */
const SCREENS = ['menu', 'ladder', 'quick', 'tutor', 'controls', 'options', 'pause', 'result'];
let backTo = 'menu';
UI.show = function (name) {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name);
  if (name) {
    const first = $(name).querySelector('button');
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 30);
  }
  UI.current = name;
  if (G.touchUI) G.touchUI.show(!name && G.inMatch);
};
UI.hud = on => { $('hud').classList.toggle('hidden', !on); if (G.touchUI) G.touchUI.show(on && !UI.current); };

UI.init = function () {
  if (G.touch) {
    // En pantalla táctil no hay modo de 2 jugadores (un solo teléfono)
    const duo = document.querySelector('[data-go=duo]'); if (duo) duo.remove();
    const foot = document.querySelector('#menu .foot'); if (foot) foot.textContent = 'Arrastra en la parte de arriba de la pantalla para girar la cámara.';
  }
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { G.audio.click(); go(b.dataset.go); }));
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => { G.audio.click(); UI.show(backTo); if (backTo === 'pause') renderControls(); }));
  $('ladderGo').addEventListener('click', () => { G.audio.click(); startLadder(); });
  $('ladderReset').addEventListener('click', () => { UI.save.ladder = 0; UI.save.beaten = []; UI.selRung = null; UI.persist(); renderLadder(); });
  $('ladderList').addEventListener('click', e => {
    const r = e.target.closest('[data-rung]'); if (!r) return;
    G.audio.click(); UI.selRung = +r.dataset.rung; renderLadder();
  });
  $('ladderList').addEventListener('dblclick', e => { if (e.target.closest('[data-rung]')) startLadder(); });
  $('pResume').addEventListener('click', () => G.setPaused(false));
  $('pControls').addEventListener('click', () => { backTo = 'pause'; renderControls(); UI.show('controls'); });
  $('pQuit').addEventListener('click', () => { G.setPaused(false, true); G.toMenu(); });
  // opciones
  const o = UI.save.opts;
  $('optMusic').value = o.music; $('optSfx').value = o.sfx;
  const applyVol = () => {
    G.audio.setVolumes(o.musicOff ? 0 : o.music / 100, o.sfxOff ? 0 : o.sfx / 100);
    document.querySelectorAll('[data-snd] button').forEach(b => {
      const off = !!o[b.dataset.k];
      b.classList.toggle('mute', off); b.setAttribute('aria-pressed', String(!off));
      b.querySelector('i').textContent = off ? 'Apagada' : 'Encendida';
      if (b.dataset.k === 'sfxOff') b.querySelector('i').textContent = off ? 'Apagados' : 'Encendidos';
    });
    $('snd').classList.toggle('off', !!(o.musicOff && o.sfxOff));
  };
  const vol = () => { o.music = +$('optMusic').value; o.sfx = +$('optSfx').value; applyVol(); UI.persist(); };
  // Botón flotante de sonido (sin robar el foco, para que Espacio siga siendo una tecla del juego)
  const keepFocus = e => e.preventDefault();
  $('sndBtn').addEventListener('mousedown', keepFocus);
  $('sndBtn').addEventListener('click', e => {
    const open = !$('snd').classList.contains('open');
    $('snd').classList.toggle('open', open); $('sndBtn').setAttribute('aria-expanded', String(open)); e.currentTarget.blur();
  });
  document.querySelectorAll('[data-snd] button').forEach(b => {
    b.addEventListener('mousedown', keepFocus);
    b.addEventListener('click', () => {
      const k = b.dataset.k; o[k] = !o[k]; applyVol(); UI.persist(); b.blur();
      if (!o.sfxOff) G.audio.click();
      UI.toast((k === 'musicOff' ? 'Música ' : 'Efectos ') + (o[k] ? 'apagados' : 'encendidos').replace(/os$/, k === 'musicOff' ? 'a' : 'os'));
    });
  });
  document.addEventListener('pointerdown', e => { if (!$('snd').contains(e.target)) { $('snd').classList.remove('open'); $('sndBtn').setAttribute('aria-expanded', 'false'); } });
  $('optMusic').addEventListener('input', vol); $('optSfx').addEventListener('input', vol);
  seg('optPeriod', String(o.period), v => { o.period = +v; });
  seg('optCam', o.cam, v => { o.cam = v; G.cam.mode = v; });
  seg('optQ', o.q, v => { o.q = v; UI.toast('Se aplicará al recargar la página'); });
  G.cam.mode = o.cam;
  applyVol();
  renderControls();
  // dificultad
  $('diffList').innerHTML = [1, 2, 3, 4, 5].map(l => {
    const c = ['#46d38a', '#9bd34a', '#f2c230', '#ff8a3c', '#ff3b3b'][l - 1];
    return `<button data-lv="${l}" style="--c:${c}"><b>${G.AI_LEVELS[l].name}</b><span>Nivel ${l}</span></button>`;
  }).join('');
  $('diffList').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    G.audio.click();
    const lv = +b.dataset.lv;
    const opp = G.rivalFor(lv);
    G.startMatch({ mode: 'solo', kind: 'quick', level: lv, opp });
  }));
};
function seg(id, cur, fn) {
  const el = $(id);
  el.querySelectorAll('button').forEach(b => {
    b.classList.toggle('on', b.dataset.v === cur);
    b.addEventListener('click', () => {
      el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      fn(b.dataset.v); UI.persist(); G.audio.click();
    });
  });
}
function go(where) {
  backTo = 'menu';
  if (where === 'ladder') { renderLadder(); UI.show('ladder'); }
  else if (where === 'quick') UI.show('quick');
  else if (where === 'duo') G.startMatch({ mode: 'duo', kind: 'duo' });
  else if (where === 'train') G.startMatch({ mode: 'train', kind: 'train', level: 0, opp: { name: 'Compañero', country: 'Entrenamiento', look: { suit: BLUE, skin: 0xd6a07a, hair: 0x241811 } } });
  else if (where === 'tutor') G.tutor.openList();
  else if (where === 'controls') { renderControls(); UI.show('controls'); }
  else if (where === 'options') UI.show('options');
}

// Cualquier rival se puede elegir; los vencidos llevan una marca
const isBeaten = i => UI.save.beaten.includes(i);
const firstOpen = () => { for (let i = 0; i < G.ROSTER.length; i++) if (!isBeaten(i)) return i; return G.ROSTER.length - 1; };
function renderLadder() {
  if (UI.selRung == null) UI.selRung = firstOpen();
  const sel = UI.selRung, nb = UI.save.beaten.length;
  $('ladderList').innerHTML = G.ROSTER.map((r, i) => {
    const done = isBeaten(i);
    const cls = (done ? 'done' : '') + (i === sel ? ' sel' : '');
    const tag = done ? '✓ Ganado' : i === firstOpen() ? 'Siguiente' : '';
    return `<button class="rung ${cls}" data-rung="${i}" aria-pressed="${i === sel}"><div class="lv">${done ? '✓' : i + 1}</div><div><b>${esc(r.name)}</b><span>Nivel ${r.lv} · ${G.AI_LEVELS[r.lv].name}</span></div><i>${tag}</i></button>`;
  }).join('');
  $('ladderProg').textContent = nb >= G.ROSTER.length ? '¡Venciste a los 13! Eres el campeón del club.' : `Vencidos: ${nb} de ${G.ROSTER.length}. Toca un rival para elegirlo.`;
  $('ladderGo').textContent = 'Luchar contra ' + G.ROSTER[sel].name.split(' ')[0] + (isBeaten(sel) ? ' (revancha)' : '');
}
function startLadder() {
  const n = UI.selRung == null ? firstOpen() : UI.selRung;
  const opp = G.ROSTER[n];
  G.startMatch({ mode: 'solo', kind: 'ladder', level: opp.lv, opp, rung: n });
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function kb(list) { return list.map(c => `<kbd>${esc(G.keyName(c))}</kbd>`).join(''); }
function renderControls() {
  const S = G.SCHEMES;
  const rows = s => [
    ['Moverse / empujar', kb([s.up[0], s.left[0], s.down[0], s.right[0]])],
    ['Doble pierna · <i>en agarre:</i> lanzamiento de brazo', kb(s.a1)],
    ['Pierna simple · <i>en agarre:</i> cadera', kb(s.a2)],
    ['Pierna por fuera: pierna simple + dirección hacia un lado', kb(s.a2)],
    ['Agarre · <i>en agarre:</i> mejorar el agarre', kb(s.grab)],
    ['Finta · <i>en agarre:</i> suplex · <i>contra:</i> uchimata / suplex de espaldas', kb(s.a3)],
    ['Sprawl / bloquear / escapar', kb(s.def)]
  ].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  const touchRows = G.touch ? `<div><h3>Pantalla táctil</h3><table>
      <tr><td>Moverse / empujar</td><td>Joystick: toca y arrastra en la mitad izquierda</td></tr>
      <tr><td>Doble pierna · <i>en agarre:</i> brazo</td><td><kbd>A</kbd></td></tr>
      <tr><td>Pierna simple · <i>en agarre:</i> cadera</td><td><kbd>B</kbd></td></tr>
      <tr><td>Pierna por fuera</td><td>joystick hacia un lado + <kbd>B</kbd></td></tr>
      <tr><td>Finta · <i>en agarre:</i> suplex · <i>contra:</i> uchimata / suplex de espaldas</td><td><kbd>C</kbd></td></tr>
      <tr><td>Agarre · <i>en agarre:</i> mejorar el agarre</td><td><kbd>Agarre</kbd></td></tr>
      <tr><td>Sprawl / bloquear / escapar</td><td><kbd>Def</kbd></td></tr>
      <tr><td>Cada botón muestra lo que hace en ese momento</td><td></td></tr>
      <tr><td>Pausa y cámara</td><td>botones de arriba a la izquierda</td></tr>
      <tr><td>Girar la cámara</td><td>arrastra en la parte de arriba</td></tr></table></div>` : '';
  $('ctlBody').innerHTML = touchRows + (G.touch ? '' : `
    <div><h3>1 jugador</h3><table>${rows(S.solo)}</table></div>
    <div><h3>2 jugadores · Rojo</h3><table>${rows(S.p1)}</table></div>
    <div><h3>2 jugadores · Azul</h3><table>${rows(S.p2)}</table></div>
    <div><h3>Mando</h3><table>
      <tr><td>Moverse</td><td>Stick izquierdo / cruceta</td></tr>
      <tr><td>Doble pierna / brazo</td><td><kbd>A</kbd></td></tr>
      <tr><td>Pierna simple / cadera</td><td><kbd>X</kbd></td></tr>
      <tr><td>Agarre</td><td><kbd>LB</kbd> <kbd>RB</kbd></td></tr>
      <tr><td>Finta / suplex</td><td><kbd>Y</kbd></td></tr>
      <tr><td>Sprawl / bloquear</td><td><kbd>B</kbd></td></tr>
      <tr><td>Pausa</td><td><kbd>Start</kbd></td></tr></table></div>`) + `
    <div><h3>En el suelo</h3><table>
      <tr><td>Arriba: giro de cintura (mantén una dirección para elegir el lado)</td><td>doble pierna + dirección</td></tr>
      <tr><td>Arriba: barrida de tobillos</td><td>pierna simple</td></tr>
      <tr><td>Arriba: media nelson → tocado (machaca)</td><td>finta / suplex</td></tr>
      <tr><td>Arriba: soltar y levantarse</td><td>agarre</td></tr>
      <tr><td>Abajo: escapar (machacar) y bloquear</td><td>sprawl</td></tr>
      <tr><td>Abajo: reversión</td><td>doble pierna</td></tr>
      <tr><td>Abajo: contra el giro, haz base hacia la flecha</td><td>dirección</td></tr>
      <tr><td>Abajo: contra la media nelson (machaca)</td><td>sprawl</td></tr></table></div>
    <div><h3>Contraataques</h3><table>
      <tr><td>Te lanzan cadera: cuando te da la espalda</td><td>suplex de espaldas (+4)</td></tr>
      <tr><td>Te atacan las piernas</td><td>sprawl o uchimata (+4)</td></tr>
      <tr><td>Te levantan una pierna: forcejeo con barras (machaca sprawl) o uchimata</td><td>sprawl / finta</td></tr>
      <tr><td>Levantas la pierna del rival: machaca para terminar el derribo</td><td>pierna simple</td></tr>
      <tr><td>Tras tu sprawl (front headlock): cocodrilo / corbata al lado (+2)</td><td>finta + dirección</td></tr>
      <tr><td>Derribo desde lejos: hay forcejeo, tiempo extra para defender</td><td></td></tr>
      <tr><td>Retroceder sin atacar: aviso y luego periodo de actividad (30 s)</td><td></td></tr></table></div>
    ` + (G.touch ? '' : `<div><h3>Cámara y partida</h3><table>
      <tr><td>Cambiar plano</td><td><kbd>C</kbd></td></tr>
      <tr><td>Girar la cámara</td><td><kbd>Q</kbd> <kbd>E</kbd> o arrastrar con el ratón</td></tr>
      <tr><td>Zoom</td><td>Rueda del ratón</td></tr>
      <tr><td>Pausa</td><td><kbd>Esc</kbd> <kbd>P</kbd></td></tr></table></div>`);
}
UI.openControlsFromPause = renderControls;

/* ---------- Mensajes ---------- */
let msgTimer = 0, toastTimer = 0;
UI.msg = function (text, sub, cls) {
  const m = $('msg');
  m.innerHTML = `<div class="m ${cls || ''}">${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { m.innerHTML = ''; }, 1900);
};
UI.toast = function (text) {
  const t = $('toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1300);
};

/* ---------- HUD ---------- */
function fmt(s) { if (!isFinite(s)) return '∞'; s = Math.ceil(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
const hudEls = {};
UI.setupHud = function (m) {
  const set = (id, f) => { const el = $(id); el.querySelector('b').textContent = f.info.name; el.querySelector('span').textContent = f.info.country || ''; };
  set('bR', m.f[0]); set('bB', m.f[1]);
  hudEls.sR = $('bR').querySelector('.sc'); hudEls.sB = $('bB').querySelector('.sc');
  hudEls.stR = $('mR').querySelector('.bar i'); hudEls.stB = $('mB').querySelector('.bar i');
  hudEls.pR = $('mR').querySelectorAll('.pas i'); hudEls.pB = $('mB').querySelectorAll('.pas i');
  $('hintR').classList.toggle('hidden', m.mode !== 'duo');
  $('tip').classList.toggle('hidden', m.mode !== 'train');
  if (G.tutor) G.tutor.show(!!m.tutor);
  $('hud').classList.toggle('tutor', !!m.tutor);
  UI.lastHint = ['', ''];
  UI.tipIdx = -1; UI.tipT = 0;
  UI.camLabel();
};
UI.camLabel = () => { $('cam').textContent = 'Cámara: ' + G.camModeName() + (G.touch ? '' : ' (C)'); };

const TIPS = s => [
  `Muévete con ${G.touch ? 'el joystick (toca y arrastra a la izquierda)' : G.keyName(s.up[0]) + G.keyName(s.left[0]) + G.keyName(s.down[0]) + G.keyName(s.right[0])}. La cámara te deja a la izquierda: derecha es hacia el rival.`,
  `${G.keyName(s.a1[0])}: derribo a doble pierna. Funciona entre 1 y 1,8 m del rival.`,
  `${G.keyName(s.a2[0])}: pierna simple, más corta y rápida. Más difícil de frenar.`,
  `${G.keyName(s.def[0])} justo cuando el rival se lanza = sprawl. Después ${G.keyName(s.a1[0])} para pasar a su espalda (+2) o ${G.keyName(s.a3[0])} + dirección para el cocodrilo (+2).`,
  `${G.keyName(s.grab[0])}: agarre de cuello. Púlsalo otra vez para subir: underhook y luego body lock.`,
  `En agarre: ${G.keyName(s.a1[0])} brazo (+4), ${G.keyName(s.a2[0])} cadera con underhook (+4), ${G.keyName(s.a3[0])} suplex con body lock (+5).`,
  `Empuja al rival fuera del círculo de 9 m: cada salida vale 1 punto.`,
  `En el suelo, encima: ${G.keyName(s.a1[0])} + dirección = giro de cintura hacia ese lado (+2). ${G.keyName(s.a2[0])} barrida, ${G.keyName(s.a3[0])} media nelson.`,
  `Debajo: si te giran, empuja hacia la flecha para hacer base. Contra la media nelson, machaca ${G.keyName(s.def[0])}.`,
  `Si el rival entra de cadera, por un instante te da la espalda: ${G.keyName(s.a3[0])} = suplex de espaldas (+4).`,
  `Si te atacan las piernas: ${G.keyName(s.def[0])} sprawl o ${G.keyName(s.a3[0])} uchimata. Si tira desde lejos hay forcejeo y más tiempo.`,
  `Tras una proyección el rival queda de espaldas: el medidor de tocado se llena solo. ¡Si lo llenas, ganas!`
];

// Cada ayuda: [tecla, texto, activa, botón]. El botón permite iluminar la tecla al pulsarla.
function hintsFor(m, i) {
  const f = m.f[i], o = m.f[1 - i], it = m.inter, c = f.ctrl;
  if (!c.human || m.phase !== 'live') return null;
  const K = b => c.label(b);
  const mv = c.scheme === 'p2' ? '←↑↓→' : G.touch ? 'Joystick' : 'WASD';
  if (!it) {
    if (o.st === 'whiff') return [[K('a1'), '¡Pasar a la espalda!', 1, 'a1']];
    return [[mv, 'Moverse', 1, 'mv'], [K('a1'), 'Doble pierna', 1, 'a1'], [K('a2'), 'Pierna simple', 1, 'a2'], [K('a2') + ' + lado', 'Pierna por fuera', 1, 'a2x'], [K('grab'), 'Agarre', 1, 'grab'], [K('a3'), 'Finta', 1, 'a3'], [K('def'), 'Sprawl', 1, 'def']];
  }
  if (it.type === 'clinch') {
    const g = it.grip[f.idx];
    if (it.setup && it.setup.by === o.idx && it.setup.kind === 'hipToss' && !it.setup.ctr)
      return [[K('a3'), '¡Te da la espalda: SUPLEX!', 1, 'a3'], [K('def'), 'Bloquear', 1, 'def']];
    return [[K('a1'), 'Brazo', g >= 1, 'a1'], [K('a2'), 'Cadera', g >= 2, 'a2'], [K('a3'), 'Suplex', g >= 3, 'a3'], [K('grab'), 'Mejorar agarre', 1, 'grab'], [K('def'), 'Bloquear', 1, 'def'], [mv, 'Empujar / alejarse', 1, 'mv']];
  }
  if (it.type === 'ground') {
    const s = it.setup;
    if (it.top === f) {
      if (s && s.kind === 'halfNelson') return [[K('a3'), '¡MACHACA: aprieta la nelson!', 1, 'a3']];
      return [[K('a1') + ' + ' + mv, 'Giro de cintura al lado', 1, 'a1'], [K('a2'), 'Barrida de tobillos', 1, 'a2'], [K('a3'), 'Media nelson', 1, 'a3'], [K('grab'), 'Levantarse', 1, 'grab']];
    }
    if (s && s.kind === 'gutWrench') return [[G.ui.arrowFor(G.latAxis(it.frame), s.side), '¡HAZ BASE HACIA ESE LADO!', 1, 'mv']];
    if (s && s.kind === 'halfNelson') return [[K('def'), '¡MACHACA: resiste la nelson!', 1, 'def']];
    return [[K('def'), 'Machaca: escapar / bloquear', 1, 'def'], [K('a1'), 'Reversión', 1, 'a1'], [mv, 'Base contra el giro', 1, 'mv']];
  }
  if (it.type === 'pin') {
    if (it.top === f) return [[K('a1'), 'Machaca: aprieta el tocado', 1, 'a1']];
    return [[K('def'), '¡MACHACA PARA PUENTEAR!', 1, 'def']];
  }
  if (it.type === 'scramble') {
    if (it.top === f) return [[K('a1'), '¡Pasar a la espalda!', 1, 'a1'], [K('a3') + ' + ' + mv, 'Cocodrilo al lado', 1, 'a3']];
    if (it.setup) return [[UI.arrowFor(G.latAxis(it.frame), it.setup.side), '¡HAZ BASE HACIA ESE LADO!', 1, 'mv']];
    return [[K('def'), 'Recuperar posición', 1, 'def']];
  }
  if (it.type === 'leg') {
    if (it.A === f) return [[K('a2'), '¡MACHACA: termina el derribo!', 1, 'a2']];
    return [[K('def'), '¡MACHACA: libera la pierna!', 1, 'def'], [K('a3'), 'Uchimata', !it.uchiTried, 'a3']];
  }
  if (it.type === 'contact') {
    if (it.D === f) return [[K('def'), '¡SPRAWL!', 1, 'def'], [K('a3'), 'Uchimata', 1, 'a3']];
    if (it.far) return [[K('a1'), '¡Machaca: termina el derribo!', 1, 'a1']];
  }
  return [];
}
// Flecha en pantalla para una dirección lateral del marco (según la cámara)
UI.arrowFor = function (lat, side) {
  const ca = G.camAxes(), vx = lat.x * side, vz = lat.z * side;
  const r = vx * ca.rx + vz * ca.rz, fw = vx * ca.fx + vz * ca.fz;
  return Math.abs(r) >= Math.abs(fw) ? (r > 0 ? '→' : '←') : (fw > 0 ? '↑' : '↓');
};
function renderHint(el, list, key) {
  const sig = list ? list.map(x => x.join('|')).join(';') : '';
  if (sig === key) return key;
  el.innerHTML = (list || []).map(([k, t, on, b]) => `<span class="k ${on === false ? 'off' : ''}" data-b="${b || ''}"><kbd>${esc(k)}</kbd> ${esc(t)}</span>`).join('');
  el.style.visibility = list && list.length ? 'visible' : 'hidden';
  el._keys = el.querySelectorAll('.k');
  return sig;
}
// Ilumina la tecla que se acaba de pulsar
function flashHint(el, ctrl) {
  if (!el._keys || !ctrl || !ctrl.human) return;
  const now = performance.now();
  for (const k of el._keys) {
    const b = k.dataset.b;
    const on = b === 'mv' ? ctrl.moving : (now - (ctrl.flash[b] || -1e9) < 170);
    if (on !== k._on) { k._on = on; k.classList.toggle('hit', on); }
  }
}
// Panel pequeño con el estado de la acción en curso
function statusBox(m) {
  const it = m.inter, el = $('act');
  let html = '';
  if (it && m.phase === 'live') {
    const col = f => f.idx === 0 ? 'r' : 'b';
    const bar = (cls, v, label) => `<div class="ab ${cls}"><span>${label}</span><div class="bar"><i style="width:${Math.round(Math.min(1, Math.max(0, v)) * 100)}%"></i></div></div>`;
    if (it.type === 'ground') {
      const s = it.setup;
      if (s && s.kind === 'halfNelson') {
        html = `<b>Media nelson</b>` + bar(col(it.top), s.cA, 'Aprieta') + bar(col(it.bot), s.cD, 'Resiste');
      } else if (s && s.kind === 'gutWrench') {
        const arrow = UI.arrowFor(G.latAxis(it.frame), s.side);
        html = `<b>Giro de cintura <em>${arrow}</em></b>` + bar(col(it.bot), s.base / 0.1, 'Base');
      } else {
        html = `<b>Par terre</b>` + bar(col(it.bot), it.esc, 'Escape');
      }
    } else if (it.type === 'scramble' && it.setup) {
      const arrow = UI.arrowFor(G.latAxis(it.frame), it.setup.side);
      html = `<b>Cocodrilo <em>${arrow}</em></b>` + bar(col(it.bot), it.setup.base / 0.1, 'Base');
    } else if (it.type === 'scramble') {
      html = `<b>Front headlock</b>`;
    } else if (it.type === 'leg') {
      html = `<b>${it.out ? 'Pierna por fuera' : 'Pierna arriba'}</b>` + bar(col(it.A), it.cA, 'Derribo') + bar(col(it.D), it.cD, 'Libera');
    } else if (it.type === 'contact' && it.far) {
      html = `<b>¡Forcejeo!</b>` + bar(col(it.A), it.t / it.grace, 'Derribo');
    } else if (it.type === 'clinch' && it.setup) {
      const s = it.setup, A = m.f[s.by];
      const name = { armThrow: 'Brazo', hipToss: 'Cadera', suplex: 'Suplex' }[s.kind];
      html = `<b>${name}${s.kind === 'hipToss' ? ' · da la espalda' : ''}</b>` + bar(col(A), s.t / s.dur, 'Carga');
    }
  }
  if (el._h !== html) { el._h = html; el.innerHTML = html; el.classList.toggle('hidden', !html); }
}

UI.update = function (m, dt) {
  if (!m || m.demo) return;
  $('clk').textContent = m.train ? '∞' : fmt(m.clock);
  if (m.tutor && G.tutor) G.tutor.update(m, dt);
  $('per').textContent = m.tutor ? 'Tutorial' : m.train ? 'Entrenamiento' : m.phase === 'break' ? 'Descanso'
    : m.actPer ? `Actividad ${m.f[m.actPer.idx].info.name.split(' ')[0]} ${Math.ceil(m.actPer.t)}s` : 'Periodo ' + m.period;
  hudEls.sR.textContent = m.score[0]; hudEls.sB.textContent = m.score[1];
  hudEls.stR.style.width = m.f[0].stam + '%'; hudEls.stB.style.width = m.f[1].stam + '%';
  hudEls.pR.forEach((e, k) => e.classList.toggle('on', m.passCalls[0] > k));
  hudEls.pB.forEach((e, k) => e.classList.toggle('on', m.passCalls[1] > k));
  // agarre
  const it = m.inter;
  const grip = $('grip');
  if (it && it.type === 'clinch' && m.phase === 'live') {
    grip.classList.remove('hidden');
    const name = ['', 'Cuello', 'Underhook', 'Body lock'];
    const g = i => `<div class="g ${i ? 'b' : 'r'}"><span>${name[it.grip[i]]}</span><span class="pip">${[1, 2, 3].map(k => `<i class="${it.grip[i] >= k ? 'on' : ''}"></i>`).join('')}</span></div>`;
    const html = g(0) + g(1);
    if (grip._h !== html) { grip.innerHTML = html; grip._h = html; }
  } else grip.classList.add('hidden');
  // tocado
  const pb = $('pinbox');
  if (it && it.type === 'pin' && m.phase === 'live') {
    pb.classList.remove('hidden');
    pb.querySelector('.fall i').style.width = Math.min(100, it.prog * 100) + '%';
    pb.querySelector('.esc i').style.width = Math.min(100, it.esc * 100) + '%';
    const human = it.bot.ctrl.human;
    pb.querySelector('small').textContent = human ? `¡Machaca ${it.bot.ctrl.label('def')} para puentear!` : 'Mantén el control del tocado';
  } else pb.classList.add('hidden');
  // ayudas
  if (G.touchUI) G.touchUI.update(hintsFor(m, 0));
  else { UI.lastHint[0] = renderHint($('hintL'), hintsFor(m, 0), UI.lastHint[0]); flashHint($('hintL'), m.f[0].ctrl); }
  if (m.mode === 'duo') { UI.lastHint[1] = renderHint($('hintR'), hintsFor(m, 1), UI.lastHint[1]); flashHint($('hintR'), m.f[1].ctrl); }
  statusBox(m);
  // consejos de entrenamiento
  if (m.train) {
    UI.tipT -= dt;
    if (UI.tipT <= 0) {
      const tips = TIPS(m.f[0].ctrl.s);
      UI.tipIdx = (UI.tipIdx + 1) % tips.length; UI.tipT = 7;
      $('tip').textContent = tips[UI.tipIdx];
    }
  }
};

/* ---------- Resultado ---------- */
UI.result = function (m, cfg) {
  const w = m.result.winner, solo = m.mode === 'solo';
  const youWin = w === 0;
  let title = m.mode === 'duo' ? (w === 0 ? 'Gana Rojo' : 'Gana Azul') : (youWin ? '¡Victoria!' : 'Derrota');
  const method = { fall: 'por tocado', tech: 'por superioridad técnica', points: 'por puntos', criteria: 'por criterios de desempate' }[m.result.method];
  let champion = false;
  if (cfg.kind === 'ladder' && youWin) {
    const before = UI.save.beaten.length;
    if (!UI.save.beaten.includes(cfg.rung)) UI.save.beaten.push(cfg.rung);
    UI.save.ladder = Math.max(UI.save.ladder, cfg.rung + 1);
    UI.persist();
    if (before < G.ROSTER.length && UI.save.beaten.length === G.ROSTER.length) { title = '¡Campeón del club!'; champion = true; }
    UI.selRung = firstOpen();
  }
  $('resTitle').textContent = title;
  $('resTitle').style.color = m.mode === 'duo' ? (w === 0 ? '#ff5a6c' : '#6c9dff') : (youWin ? 'var(--gold)' : '#c9cfdc');
  $('resMethod').textContent = (m.f[w].info.name === 'Tú' ? 'Ganas ' : m.f[w].info.name + ' gana ') + method;
  $('resR').textContent = m.score[0]; $('resB').textContent = m.score[1];
  const s = m.stats[0];
  $('resStats').textContent = solo ? `Tus ataques: ${s.att} · derribos: ${s.td} · proyecciones: ${s.thr} · exposiciones: ${s.exp}` : '';
  const btns = [];
  if (cfg.kind === 'ladder') {
    if (youWin && UI.save.beaten.length < G.ROSTER.length) btns.push(['Siguiente rival', () => { const n = firstOpen(); G.startMatch({ mode: 'solo', kind: 'ladder', level: G.ROSTER[n].lv, opp: G.ROSTER[n], rung: n }); }]);
    else btns.push([youWin ? 'Revancha' : 'Revancha', () => G.startMatch(cfg)]);
    btns.push(['Elegir rival', () => { G.toMenu(); renderLadder(); UI.show('ladder'); }]);
  } else btns.push(['Revancha', () => G.startMatch(cfg)]);
  btns.push(['Menú', () => G.toMenu()]);
  $('resBtns').innerHTML = btns.map((b, i) => `<button class="btn ${i ? 'ghost' : ''}" data-i="${i}">${esc(b[0])}</button>`).join('');
  $('resBtns').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { G.audio.click(); btns[+b.dataset.i][1](); }));
  UI.hud(false);
  UI.show('result');
  if (youWin || m.mode === 'duo') G.audio.playSong('win');
};
})();
