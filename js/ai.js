/* Rival controlado por la máquina. Produce las mismas entradas que un jugador. */
(function () {
'use strict';
const G = window.G;

// think: segundos entre decisiones · react: tiempo de reacción · sprawl/block: probabilidad de defender
G.AI_LEVELS = [
  { name: 'Entrenamiento', think: 1.2, aggr: 0, tie: 0, feint: 0, sprawl: 0, react: 9, block: 0, mash: 0, throwP: 0, goBehind: 0, groundAtk: 0, pummel: 0, keep: 1.6, counter: 0 },
  { name: 'Novato', think: 0.7, aggr: 0.16, tie: 0.16, feint: 0.02, sprawl: 0.16, react: 0.4, block: 0.08, mash: 3.6, throwP: 0.12, goBehind: 0.25, groundAtk: 0.18, pummel: 0.16, keep: 1.5, counter: 0.03 },
  { name: 'Regional', think: 0.58, aggr: 0.22, tie: 0.22, feint: 0.04, sprawl: 0.26, react: 0.33, block: 0.15, mash: 4.6, throwP: 0.17, goBehind: 0.36, groundAtk: 0.24, pummel: 0.22, keep: 1.45, counter: 0.06 },
  { name: 'Nacional', think: 0.47, aggr: 0.28, tie: 0.27, feint: 0.06, sprawl: 0.37, react: 0.27, block: 0.24, mash: 5.7, throwP: 0.22, goBehind: 0.47, groundAtk: 0.31, pummel: 0.29, keep: 1.4, counter: 0.1 },
  { name: 'Internacional', think: 0.37, aggr: 0.35, tie: 0.32, feint: 0.09, sprawl: 0.5, react: 0.21, block: 0.35, mash: 7, throwP: 0.29, goBehind: 0.6, groundAtk: 0.39, pummel: 0.37, keep: 1.33, counter: 0.15 },
  { name: 'Campeón olímpico', think: 0.27, aggr: 0.43, tie: 0.37, feint: 0.13, sprawl: 0.64, react: 0.16, block: 0.48, mash: 8.6, throwP: 0.37, goBehind: 0.75, groundAtk: 0.48, pummel: 0.45, keep: 1.27, counter: 0.22 }
];

const rnd = Math.random;

class AICtrl {
  constructor(level) {
    this.lv = level; this.L = G.AI_LEVELS[level];
    this.human = false;
    this.out = { mx: 0, mz: 0, p: {}, h: {} };
    this.th = 0; this.circ = rnd() < 0.5 ? 1 : -1; this.queue = [];
    this.mashAcc = 0; this.seen = {}; this.wantDist = this.L.keep; this.push = { x: 0, z: 0 };
    this.holdDef = 0;
  }
  press(b, delay) { this.queue.push({ b, t: delay || 0 }); }
  read(m, i) {
    const o = this.out, dt = G.DT, L = this.L;
    o.p = {}; o.h = {};
    for (let k = this.queue.length - 1; k >= 0; k--) {
      const e = this.queue[k]; e.t -= dt;
      if (e.t <= 0) { o.p[e.b] = true; this.queue.splice(k, 1); }
    }
    const me = m.f[i], op = m.f[1 - i];
    if (m.phase !== 'live') { o.mx = o.mz = 0; this.queue.length = 0; this.seen = {}; return o; }
    const it = m.inter;
    this.th -= dt;
    const think = this.th <= 0;
    if (think) this.th = L.think * (0.7 + rnd() * 0.6);
    if (!it) this.neutral(m, me, op, o, think);
    else {
      o.mx = o.mz = 0;
      if (it.type === 'clinch') this.clinch(m, me, op, o, think, it);
      else if (it.type === 'ground') this.ground(m, me, op, o, think, it);
      else if (it.type === 'pin') this.mash(o, it.bot === me ? L.mash * 1.25 : L.mash * 0.5, it.bot === me ? 'def' : 'a1');
      else if (it.type === 'scramble') this.scramble(m, me, op, o, it);
      else if (it.type === 'contact') this.contact(m, me, op, o, it);
      else if (it.type === 'leg') this.leg(m, me, op, o, it);
    }
    return o;
  }
  once(key) { if (this.seen[key]) return false; this.seen[key] = true; return true; }
  mash(o, rate, btn) {
    if (rate <= 0) return;
    this.mashAcc += G.DT * rate * (0.8 + rnd() * 0.4);
    if (this.mashAcc >= 1) { this.mashAcc -= 1; o.p[btn] = true; }
  }

  neutral(m, me, op, o, think) {
    const L = this.L;
    const dx = op.x - me.x, dz = op.z - me.z, d = Math.hypot(dx, dz) || 1;
    const ux = dx / d, uz = dz / d;
    // Reacción a ataques del rival
    if ((op.st === 'wind' || op.st === 'shoot' || op.st === 'feint') && this.once('atk' + op.stId)) {
      const fooled = op.st === 'feint' ? 0.7 : 1;
      if (rnd() < L.sprawl * fooled && me.st === 'stance') this.press('def', L.react * (0.6 + rnd() * 0.7));
    }
    if (op.st === 'whiff' && d < 1.5 && this.once('wh' + op.stId) && rnd() < L.goBehind) this.press('a1', L.react * (0.8 + rnd() * 0.6) + 0.1);
    if (me.st !== 'stance') { o.mx = o.mz = 0; return; }

    // Movimiento: mantener distancia, rodear, evitar el borde
    if (think) {
      if (rnd() < 0.25) this.circ = -this.circ;
      this.wantDist = L.keep * (0.85 + rnd() * 0.3) - (rnd() < L.aggr ? 0.35 : 0);
    }
    let mx = 0, mz = 0;
    const err = d - this.wantDist;
    mx += ux * Math.max(-1, Math.min(1, err * 2.2)); mz += uz * Math.max(-1, Math.min(1, err * 2.2));
    mx += -uz * this.circ * 0.55; mz += ux * this.circ * 0.55;
    const r = Math.hypot(me.x, me.z);
    if (r > 3.3) { const k = (r - 3.3) * 1.6; mx -= me.x / r * k; mz -= me.z / r * k; }
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    o.mx = mx * (L.aggr > 0 ? 0.85 : 0.35); o.mz = mz * (L.aggr > 0 ? 0.85 : 0.35);
    // a veces la pierna simple es por fuera: se entra moviéndose hacia un lado
    if (o.p.a2 && rnd() < 0.35) { o.mx = -uz * this.circ; o.mz = ux * this.circ; }

    if (!think || L.aggr <= 0 || me.stam < 18) return;
    // Castigar un sprawl en recuperación
    const punish = op.st === 'sprawl' && op.stT > 0.3;
    const opEdge = Math.hypot(op.x, op.z) > 3.2;
    const roll = rnd();
    if ((punish || roll < L.aggr * 0.5) && d > 0.95 && d < 1.85) {
      this.press(d > 1.35 || rnd() < 0.45 ? 'a1' : 'a2', 0);
    } else if (d < 1.25 && rnd() < L.tie * (opEdge ? 1.6 : 1)) {
      this.press('grab', 0);
    } else if (rnd() < L.feint) {
      this.press('a3', 0);
    }
  }

  clinch(m, me, op, o, think, it) {
    const L = this.L;
    const s = it.setup;
    if (s && s.by === op.idx && this.once('set' + s.id)) {
      if (s.kind === 'hipToss' && rnd() < L.counter * 2) this.press('a3', 0.1 + L.react * 0.6 * rnd());
      else if (rnd() < L.block) this.press('def', Math.min(0.27, L.react * 0.75) * (0.6 + rnd() * 0.6));
    }
    // empujar hacia el borde si el rival está cerca
    const r = Math.hypot(op.x, op.z), rm = Math.hypot(me.x, me.z);
    if (think) {
      if (rm > 3.7) { this.push.x = -me.x / rm; this.push.z = -me.z / rm; }
      else if (r > 3.0 && L.aggr > 0) { this.push.x = op.x / r; this.push.z = op.z / r; }
      else { const a = rnd() * 6.283; const k = rnd() < 0.5 ? 0 : 0.6; this.push.x = Math.cos(a) * k; this.push.z = Math.sin(a) * k; }
    }
    o.mx = this.push.x; o.mz = this.push.z;
    if (!think || s || L.aggr <= 0) return;
    const g = it.grip[me.idx];
    const roll = rnd();
    if (roll < L.throwP) {
      if (g >= 3) this.press('a3');
      else if (g >= 2) this.press(rnd() < 0.7 ? 'a2' : 'a1');
      else this.press(rnd() < 0.45 ? 'a1' : 'grab');
    } else if (roll < L.throwP + L.pummel) this.press('grab');
    else if (rnd() < 0.06) { this.push.x = (me.x - op.x) * 2; this.push.z = (me.z - op.z) * 2; }
  }

  ground(m, me, op, o, think, it) {
    const L = this.L, s = it.setup, lat = G.latAxis(it.frame);
    if (it.bot === me) {
      if (s && this.once('gs' + s.id)) {
        if (s.kind === 'gutWrench') {
          // hacer base: al lado correcto con probabilidad de bloqueo, a veces al lado equivocado
          const r = rnd();
          this.baseDir = r < L.block ? s.side : r < L.block + 0.25 ? -s.side : 0;
          this.baseAt = m.time + L.react * (0.8 + rnd() * 0.8);
        } else if (s.kind === 'legLace' && rnd() < L.block * 0.9) this.press('def', Math.min(0.28, L.react * 0.8) * (0.6 + rnd() * 0.6));
      }
      if (s && s.kind === 'gutWrench' && this.baseDir && m.time >= this.baseAt) { o.mx = lat.x * this.baseDir; o.mz = lat.z * this.baseDir; }
      if (s && s.kind === 'halfNelson') this.mash(o, L.mash * 0.95, 'def');
      if (think) this.burst = rnd() < 0.45;
      if (this.burst && !s) this.mash(o, L.mash * 0.8, 'def');
      if (think && rnd() < L.groundAtk * 0.12) this.press('a1');
    } else {
      if (s && s.kind === 'halfNelson') { this.mash(o, L.mash * 0.85, 'a3'); return; }
      if (think) this.topSide = rnd() < 0.5 ? 1 : -1;
      o.mx = lat.x * (this.topSide || 1) * 0.6; o.mz = lat.z * (this.topSide || 1) * 0.6;
      if (think && !s && L.groundAtk > 0) {
        const roll = rnd();
        if (roll < L.groundAtk) {
          const r2 = rnd();
          this.press(r2 < 0.6 ? 'a1' : r2 < 0.85 ? 'a2' : 'a3');
        } else if (it.t > 4 && rnd() < 0.1) this.press('grab');
      }
    }
  }
  scramble(m, me, op, o, it) {
    const L = this.L, s = it.setup, lat = G.latAxis(it.frame);
    if (it.top === me) {
      if (this.once('sc' + it.id)) {
        this.topSide = rnd() < 0.5 ? 1 : -1;
        const r = rnd();
        if (r < L.goBehind * 0.65) this.press('a1', L.react * (0.8 + rnd() * 0.5) + 0.12);
        else if (r < L.goBehind) this.press('a3', L.react * (0.8 + rnd() * 0.5) + 0.15);
      }
      o.mx = lat.x * (this.topSide || 1) * 0.6; o.mz = lat.z * (this.topSide || 1) * 0.6;
    } else {
      if (s && this.once('cb' + s.id)) {
        const r = rnd();
        this.baseDir = r < L.block ? s.side : r < L.block + 0.25 ? -s.side : 0;
        this.baseAt = m.time + L.react * (0.8 + rnd() * 0.8);
      }
      if (s && this.baseDir && m.time >= this.baseAt) { o.mx = lat.x * this.baseDir; o.mz = lat.z * this.baseDir; return; }
      if (!s && this.once('sb' + it.id) && rnd() < 0.5 + L.block * 0.4) this.press('def', 0.25 + L.react * 2 * rnd());
    }
  }
  leg(m, me, op, o, it) {
    const L = this.L;
    if (it.D === me) {
      if (this.once('lg' + it.id) && rnd() < L.counter * 1.6) this.press('a3', 0.15 + L.react * rnd());
      this.mash(o, L.mash * (it.out ? 1 : 0.85), 'def');
    } else this.mash(o, L.mash * 0.9, 'a2');
  }
  contact(m, me, op, o, it) {
    // sprawl de último momento
    const L = this.L;
    if (it.D === me && this.once('ct' + it.id)) {
      if (it.far) { // forcejeo: hay tiempo para defender
        const r = rnd();
        if (r < L.counter * 1.5) this.press('a3', 0.1 + L.react * rnd());
        else if (r < L.counter * 1.5 + L.sprawl * 0.7) this.press('def', Math.min(0.4, L.react * (0.6 + rnd() * 0.6)));
      } else if (rnd() < L.sprawl * 0.35) this.press('def', Math.max(0, L.react - 0.12));
    }
    if (it.A === me && it.far) this.mash(o, L.mash * 0.7, 'a1');
  }
}
G.AICtrl = AICtrl;
})();
