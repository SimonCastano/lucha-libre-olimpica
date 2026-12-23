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
  ['Esteban Martínez', 2, 0xe0b08a, 0x3b2414, 1.0, 0.92],
  ['Sebastián Tilano', 2, 0xb47a52, 0x0e0b09, 1.02, 0.9],
  ['Simón Morales', 3, 0xd6a07a, 0x1a120c, 1.0, 0.96],
  ['Iván Duque Arango', 3, 0xe6b893, 0x4a2c16, 1.04, 0.85],
  ['Kevin Gómez', 3, 0xa86e48, 0x0b0b0b, 1.01, 0.98],
  ['Johan Pino', 4, 0xc99266, 0x1a120c, 1.05, 0.88],
  ['David Gutiérrez', 4, 0xdcaa84, 0x241811, 1.06, 0.84],
  ['Maicol Toro', 4, 0xb98258, 0x120d0a, 1.08, 0.8],
  ['Andrés Muñoz', 5, 0xe2b48c, 0x2e1c10, 1.07, 0.86],
  ['Carlos Izquierdo', 5, 0xcf9a70, 0x15100c, 1.09, 0.8],
  ['Simón Castaño', 5, 0xc68e64, 0x14100c, 1.1, 0.82]
].map(([name, lv, skin, hair, build, voice]) => ({ name, country: 'Club de lucha', lv, look: { suit: BLUE, skin, hair, build }, voice }));
G.rivalFor = lv => { const c = G.ROSTER.filter(r => r.lv === lv); return c[Math.floor(Math.random() * c.length)]; };
G.PLAYER_LOOK = { suit: RED, skin: 0xb9805a, hair: 0x14100c, build: 1.02 };
G.P2_LOOK = { suit: BLUE, skin: 0xe0ac85, hair: 0x3b2414, build: 1.02 };

/* ---------- Guardado ---------- */
UI.save = { ladder: 0, opts: { music: 55, sfx: 85, period: 120, cam: 'auto', q: 'high' } };
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s) { UI.save.ladder = s.lad13 | 0; Object.assign(UI.save.opts, s.opts || {}); } } catch (e) { /* sin almacenamiento */ }
UI.persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ lad13: UI.save.ladder, opts: UI.save.opts })); } catch (e) { /* ignorado */ } };

/* ---------- Pantallas ---------- */
const SCREENS = ['menu', 'ladder', 'quick', 'controls', 'options', 'pause', 'result'];
let backTo = 'menu';
UI.show = function (name) {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name);
  if (name) {
    const first = $(name).querySelector('button');
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 30);
  }
  UI.current = name;
};
UI.hud = on => $('hud').classList.toggle('hidden', !on);

UI.init = function () {
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { G.audio.click(); go(b.dataset.go); }));
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => { G.audio.click(); UI.show(backTo); if (backTo === 'pause') renderControls(); }));
  $('ladderGo').addEventListener('click', () => { G.audio.click(); startLadder(); });
  $('ladderReset').addEventListener('click', () => { UI.save.ladder = 0; UI.persist(); renderLadder(); });
  $('pResume').addEventListener('click', () => G.setPaused(false));
  $('pControls').addEventListener('click', () => { backTo = 'pause'; renderControls(); UI.show('controls'); });
  $('pQuit').addEventListener('click', () => { G.setPaused(false, true); G.toMenu(); });
  // opciones
  const o = UI.save.opts;
  $('optMusic').value = o.music; $('optSfx').value = o.sfx;
  const vol = () => { o.music = +$('optMusic').value; o.sfx = +$('optSfx').value; G.audio.setVolumes(o.music / 100, o.sfx / 100); UI.persist(); };
  $('optMusic').addEventListener('input', vol); $('optSfx').addEventListener('input', vol);
  seg('optPeriod', String(o.period), v => { o.period = +v; });
  seg('optCam', o.cam, v => { o.cam = v; G.cam.mode = v; });
  seg('optQ', o.q, v => { o.q = v; UI.toast('Se aplicará al recargar la página'); });
  G.cam.mode = o.cam;
  G.audio.setVolumes(o.music / 100, o.sfx / 100);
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
  else if (where === 'controls') { renderControls(); UI.show('controls'); }
  else if (where === 'options') UI.show('options');
}

function renderLadder() {
  const n = UI.save.ladder;
  $('ladderList').innerHTML = G.ROSTER.map((r, i) => {
    const cls = i < n ? 'done' : i === n ? 'next' : 'lock';
    const tag = i < n ? 'Ganado' : i === n ? 'Siguiente' : 'Bloqueado';
    return `<div class="rung ${cls}"><div class="lv">${i + 1}</div><div><b>${esc(r.name)}</b><span>Nivel ${r.lv} · ${G.AI_LEVELS[r.lv].name}</span></div><i>${tag}</i></div>`;
  }).join('');
  $('ladderGo').textContent = n >= G.ROSTER.length ? 'Defender el título' : 'Luchar';
}
function startLadder() {
  const n = Math.min(UI.save.ladder, G.ROSTER.length - 1);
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
    ['Agarre · <i>en agarre:</i> mejorar el agarre', kb(s.grab)],
    ['Finta · <i>en agarre:</i> suplex', kb(s.a3)],
    ['Sprawl / bloquear / escapar', kb(s.def)]
  ].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  $('ctlBody').innerHTML = `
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
      <tr><td>Pausa</td><td><kbd>Start</kbd></td></tr></table></div>
    <div><h3>En el suelo</h3><table>
      <tr><td>Arriba: giro de cintura</td><td>doble pierna</td></tr>
      <tr><td>Arriba: barrida de tobillos</td><td>pierna simple</td></tr>
      <tr><td>Arriba: media nelson → tocado</td><td>finta / suplex</td></tr>
      <tr><td>Arriba: soltar y levantarse</td><td>agarre</td></tr>
      <tr><td>Abajo: escapar (machacar) y bloquear</td><td>sprawl</td></tr>
      <tr><td>Abajo: reversión</td><td>doble pierna</td></tr></table></div>
    <div><h3>Cámara y partida</h3><table>
      <tr><td>Cambiar plano</td><td><kbd>C</kbd></td></tr>
      <tr><td>Girar la cámara</td><td><kbd>Q</kbd> <kbd>E</kbd> o arrastrar con el ratón</td></tr>
      <tr><td>Zoom</td><td>Rueda del ratón</td></tr>
      <tr><td>Pausa</td><td><kbd>Esc</kbd> <kbd>P</kbd></td></tr></table></div>`;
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
  UI.lastHint = ['', ''];
  UI.tipIdx = -1; UI.tipT = 0;
  $('cam').textContent = 'Cámara: ' + G.camModeName() + ' (C)';
};
UI.camLabel = () => { $('cam').textContent = 'Cámara: ' + G.camModeName() + ' (C)'; };

const TIPS = s => [
  `Muévete con ${G.keyName(s.up[0])}${G.keyName(s.left[0])}${G.keyName(s.down[0])}${G.keyName(s.right[0])}. La cámara te deja a la izquierda: derecha es hacia el rival.`,
  `${G.keyName(s.a1[0])}: derribo a doble pierna. Funciona entre 1 y 1,8 m del rival.`,
  `${G.keyName(s.a2[0])}: pierna simple, más corta y rápida. Más difícil de frenar.`,
  `${G.keyName(s.def[0])} justo cuando el rival se lanza = sprawl. Después ${G.keyName(s.a1[0])} para pasar a su espalda (+2).`,
  `${G.keyName(s.grab[0])}: agarre de cuello. Púlsalo otra vez para subir: underhook y luego body lock.`,
  `En agarre: ${G.keyName(s.a1[0])} brazo (+4), ${G.keyName(s.a2[0])} cadera con underhook (+4), ${G.keyName(s.a3[0])} suplex con body lock (+5).`,
  `Empuja al rival fuera del círculo de 9 m: cada salida vale 1 punto.`,
  `En el suelo, encima: ${G.keyName(s.a1[0])} giro de cintura (+2), ${G.keyName(s.a2[0])} barrida, ${G.keyName(s.a3[0])} media nelson al tocado.`,
  `Debajo: machaca ${G.keyName(s.def[0])} para escapar o bloquear, ${G.keyName(s.a1[0])} para la reversión.`,
  `Tras una proyección el rival queda de espaldas: el medidor de tocado se llena solo. ¡Si lo llenas, ganas!`
];

function hintsFor(m, i) {
  const f = m.f[i], o = m.f[1 - i], it = m.inter, c = f.ctrl;
  if (!c.human || m.phase !== 'live') return null;
  const K = b => c.label(b);
  const mv = c.scheme === 'p2' ? '←↑↓→' : c.scheme === 'p1' ? 'WASD' : 'WASD';
  if (!it) {
    if (o.st === 'whiff') return [[K('a1'), '¡Pasar a la espalda!', 1]];
    return [[mv, 'Moverse'], [K('a1'), 'Doble pierna'], [K('a2'), 'Pierna simple'], [K('grab'), 'Agarre'], [K('a3'), 'Finta'], [K('def'), 'Sprawl']];
  }
  if (it.type === 'clinch') {
    const g = it.grip[f.idx];
    return [[K('a1'), 'Brazo', g >= 1], [K('a2'), 'Cadera', g >= 2], [K('a3'), 'Suplex', g >= 3], [K('grab'), 'Mejorar agarre'], [K('def'), 'Bloquear'], [mv, 'Empujar / alejarse']];
  }
  if (it.type === 'ground') {
    if (it.top === f) return [[K('a1'), 'Giro de cintura'], [K('a2'), 'Barrida de tobillos'], [K('a3'), 'Media nelson'], [K('grab'), 'Levantarse']];
    return [[K('def'), 'Machaca: escapar / bloquear', 1], [K('a1'), 'Reversión']];
  }
  if (it.type === 'pin') {
    if (it.top === f) return [[K('a1'), 'Machaca: aprieta el tocado', 1]];
    return [[K('def'), '¡MACHACA PARA PUENTEAR!', 1]];
  }
  if (it.type === 'scramble') {
    if (it.top === f) return [[K('a1'), '¡Pasar a la espalda!', 1]];
    return [[K('def'), 'Recuperar posición', 1]];
  }
  if (it.type === 'contact' && it.D === f) return [[K('def'), '¡SPRAWL!', 1]];
  return [];
}
function renderHint(el, list, key) {
  const sig = list ? list.map(x => x.join('|')).join(';') : '';
  if (sig === key) return key;
  el.innerHTML = (list || []).map(([k, t, on]) => `<span class="k ${on === false ? 'off' : ''}"><kbd>${esc(k)}</kbd> ${esc(t)}</span>`).join('');
  el.style.visibility = list && list.length ? 'visible' : 'hidden';
  return sig;
}

UI.update = function (m, dt) {
  if (!m || m.demo) return;
  $('clk').textContent = m.train ? '∞' : fmt(m.clock);
  $('per').textContent = m.train ? 'Entrenamiento' : (m.phase === 'break' ? 'Descanso' : 'Periodo ' + m.period);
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
  UI.lastHint[0] = renderHint($('hintL'), hintsFor(m, 0), UI.lastHint[0]);
  if (m.mode === 'duo') UI.lastHint[1] = renderHint($('hintR'), hintsFor(m, 1), UI.lastHint[1]);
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
    if (cfg.rung >= UI.save.ladder) UI.save.ladder = cfg.rung + 1;
    UI.persist();
    if (cfg.rung === G.ROSTER.length - 1) { title = '¡Campeón!'; champion = true; }
  }
  $('resTitle').textContent = title;
  $('resTitle').style.color = m.mode === 'duo' ? (w === 0 ? '#ff5a6c' : '#6c9dff') : (youWin ? 'var(--gold)' : '#c9cfdc');
  $('resMethod').textContent = (m.f[w].info.name === 'Tú' ? 'Ganas ' : m.f[w].info.name + ' gana ') + method;
  $('resR').textContent = m.score[0]; $('resB').textContent = m.score[1];
  const s = m.stats[0];
  $('resStats').textContent = solo ? `Tus ataques: ${s.att} · derribos: ${s.td} · proyecciones: ${s.thr} · exposiciones: ${s.exp}` : '';
  const btns = [];
  if (cfg.kind === 'ladder') {
    if (youWin && !champion) btns.push(['Siguiente rival', () => { const n = UI.save.ladder; G.startMatch({ mode: 'solo', kind: 'ladder', level: G.ROSTER[n].lv, opp: G.ROSTER[n], rung: n }); }]);
    else btns.push([youWin ? 'Defender el título' : 'Revancha', () => G.startMatch(cfg)]);
  } else btns.push(['Revancha', () => G.startMatch(cfg)]);
  btns.push(['Menú', () => G.toMenu()]);
  $('resBtns').innerHTML = btns.map((b, i) => `<button class="btn ${i ? 'ghost' : ''}" data-i="${i}">${esc(b[0])}</button>`).join('');
  $('resBtns').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { G.audio.click(); btns[+b.dataset.i][1](); }));
  UI.hud(false);
  UI.show('result');
  if (youWin || m.mode === 'duo') G.audio.playSong('win');
};
})();
