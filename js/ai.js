/* Rival controlado por la máquina. Produce las mismas entradas que un jugador. */
(function () {
'use strict';
const G = window.G;

// think: segundos entre decisiones · react: tiempo de reacción · sprawl/block: probabilidad de defender
G.AI_LEVELS = [
  { name: 'Entrenamiento', think: 1.2, aggr: 0, tie: 0, feint: 0, sprawl: 0, react: 9, block: 0, mash: 0, throwP: 0, goBehind: 0, groundAtk: 0, pummel: 0, keep: 1.6 },
  { name: 'Novato', think: 0.6, aggr: 0.22, tie: 0.2, feint: 0.02, sprawl: 0.3, react: 0.3, block: 0.15, mash: 4.5, throwP: 0.18, goBehind: 0.35, groundAtk: 0.25, pummel: 0.2, keep: 1.5 },
  { name: 'Regional', think: 0.48, aggr: 0.3, tie: 0.28, feint: 0.05, sprawl: 0.45, react: 0.24, block: 0.3, mash: 6, throwP: 0.26, goBehind: 0.5, groundAtk: 0.35, pummel: 0.3, keep: 1.4 },
  { name: 'Nacional', think: 0.38, aggr: 0.38, tie: 0.32, feint: 0.08, sprawl: 0.6, react: 0.19, block: 0.45, mash: 7.5, throwP: 0.33, goBehind: 0.65, groundAtk: 0.45, pummel: 0.38, keep: 1.35 },
  { name: 'Internacional', think: 0.3, aggr: 0.45, tie: 0.36, feint: 0.11, sprawl: 0.72, react: 0.15, block: 0.58, mash: 9, throwP: 0.4, goBehind: 0.78, groundAtk: 0.55, pummel: 0.45, keep: 1.3 },
  { name: 'Campeón olímpico', think: 0.22, aggr: 0.52, tie: 0.4, feint: 0.14, sprawl: 0.84, react: 0.11, block: 0.7, mash: 10.5, throwP: 0.48, goBehind: 0.9, groundAtk: 0.65, pummel: 0.52, keep: 1.25 }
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
      if (rnd() < L.block) this.press('def', Math.min(0.27, L.react * 0.75) * (0.6 + rnd() * 0.6));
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
    const L = this.L;
    if (it.bot === me) {
      if (it.setup && this.once('gs' + it.setup.id) && rnd() < L.block * 0.9) this.press('def', Math.min(0.28, L.react * 0.8) * (0.6 + rnd() * 0.6));
      if (think) this.burst = rnd() < 0.45;
      if (this.burst && !it.setup) this.mash(o, L.mash * 0.8, 'def');
      if (think && rnd() < L.groundAtk * 0.12) this.press('a1');
    } else if (think && !it.setup && L.groundAtk > 0) {
      const roll = rnd();
      if (roll < L.groundAtk) {
        const r2 = rnd();
        this.press(r2 < 0.6 ? 'a1' : r2 < 0.85 ? 'a2' : 'a3');
      } else if (it.t > 4 && rnd() < 0.1) this.press('grab');
    }
  }
  scramble(m, me, op, o, it) {
    const L = this.L;
    if (it.top === me) { if (this.once('sc' + it.id) && rnd() < L.goBehind) this.press('a1', L.react * (0.8 + rnd() * 0.5) + 0.12); }
    else { if (this.once('sb' + it.id) && rnd() < 0.5 + L.block * 0.4) this.press('def', 0.25 + L.react * 2 * rnd()); }
  }
  contact(m, me, op, o, it) {
    // sprawl de último momento
    if (it.D === me && this.once('ct' + it.id) && rnd() < this.L.sprawl * 0.35) this.press('def', Math.max(0, this.L.react - 0.12));
  }
}
G.AICtrl = AICtrl;
})();
