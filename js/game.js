/* Lógica del combate: estados de los luchadores, interacciones a dos cuerpos y reglas de estilo libre */
(function () {
'use strict';
const G = window.G;
const T = THREE;
const D2R = Math.PI / 180;
const DT = (G.DT = 1 / 60);
const R_MAT = (G.R_MAT = 4.5);
let UID = 1;
const AU = () => G.audio;
const rnd = Math.random;

const _q = new T.Quaternion();
function rootQuat(r, frameYaw, out) {
  out = out || new T.Quaternion();
  out.setFromAxisAngle(G.VY, frameYaw + r[0] * D2R);
  _q.setFromAxisAngle(G.VX, r[1] * D2R); out.multiply(_q);
  _q.setFromAxisAngle(G.VZ, r[2] * D2R); out.multiply(_q);
  _q.setFromAxisAngle(G.VY, (r[3] || 0) * D2R); out.multiply(_q);
  return out;
}
function toWorld(fr, lx, ly, lz, out) {
  const c = Math.cos(fr.yaw), s = Math.sin(fr.yaw);
  return out.set(fr.x + lx * c + lz * s, ly, fr.z - lx * s + lz * c);
}
function wrap(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
function turn(a, b, step) { const d = wrap(b - a); return Math.abs(d) <= step ? b : a + Math.sign(d) * step; }
function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
// Eje lateral (+x local) de un marco en el mundo
function latAxis(fr) { return { x: Math.cos(fr.yaw), z: -Math.sin(fr.yaw) }; }
G.rootQuat = rootQuat; G.toWorld = toWorld; G.latAxis = latAxis;

/* ---------------- Luchador ---------------- */
class Fighter {
  constructor(idx, info, ctrl) {
    this.idx = idx; this.info = info; this.ctrl = ctrl;
    this.rig = new G.Rig(info.look);
    G.scene.add(this.rig.root);
    this.cur = G.clonePose(G.poseRes('idle'));
    this.tRes = this.cur;
    this.rootPos = new T.Vector3(); this.rootQuat = new T.Quaternion();
    this.tPos = new T.Vector3(); this.tQuat = new T.Quaternion();
    this.kPose = 10; this.kRoot = 12;
    this.voice = info.voice || (idx ? 0.88 : 1.08);
    this.stam = 100; this.passive = 0; this.stId = 0; this.jolt = 0;
    this.reset(0, 0, 0);
  }
  reset(x, z, yaw) {
    this.x = x; this.z = z; this.yaw = yaw; this.vx = 0; this.vz = 0;
    this.setState('stance'); this.kind = null; this.cd = 0; this.cdSwitch = 0;
    this.gait = { ph: 0, amp: 0, lx: 0, lz: 0 }; this.sprawlAt = -99; this.stepAcc = 0;
  }
  setState(s) { this.st = s; this.stT = 0; this.stId = UID++; }
  activity(k) { this.passive = Math.max(0, this.passive - 9 * (k == null ? 1 : k)); }
  bump(k) { this.jolt = Math.max(this.jolt, k == null ? 1 : k); } // sacudida visible al pulsar
  canTie() { return this.st === 'stance' || this.st === 'feint' || this.st === 'reach' || this.st === 'stagger'; }
  snap() {
    this.rootPos.copy(this.tPos); this.rootQuat.copy(this.tQuat);
    G.blendPose(this.tRes, this.tRes, 0, this.cur);
  }
  render(dt) {
    const a = 1 - Math.exp(-this.kPose * dt);
    G.blendPose(this.cur, this.tRes, a, this.cur);
    const b = 1 - Math.exp(-this.kRoot * dt);
    this.rootPos.lerp(this.tPos, b);
    this.rootQuat.slerp(this.tQuat, b);
    this.rig.root.position.copy(this.rootPos);
    this.rig.root.quaternion.copy(this.rootQuat);
    this.rig.apply(this.cur);
  }
  // Aplica una configuración [x,y,z,yaw,pitch,roll,twist,pose] de un marco local
  cfg(arr, fr, k, res) {
    toWorld(fr, arr[0], arr[1], arr[2], this.tPos);
    rootQuat([arr[3], arr[4], arr[5], arr[6]], fr.yaw, this.tQuat);
    this.tRes = res || G.poseRes(arr[7]);
    this.kRoot = k || 12; this.kPose = k || 12;
    this.x = this.tPos.x; this.z = this.tPos.z; this.yaw = fr.yaw + arr[3] * D2R;
  }
  dispose() { G.scene.remove(this.rig.root); }
}

/* ---------------- Árbitro ---------------- */
class Referee {
  constructor() {
    this.rig = new G.Rig({ ref: true, skin: 0xd9a27a, hair: 0x2b2b2b });
    G.scene.add(this.rig.root);
    this.x = 0; this.z = 2.4; this.yaw = Math.PI; this.cur = G.clonePose(G.poseRes('refStand'));
    this.gait = 0; this.sig = null; this.sigT = 0; this.kneel = false;
    this.pos = new T.Vector3(0, 0.97, 2.4);
  }
  signal(idx) { this.sig = idx; this.sigT = 1.6; }
  update(dt, m) {
    const a = m.f[0], b = m.f[1];
    const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2;
    const ca = G.camAxes();
    let tx = cx + ca.fx * 2.3 + ca.rx * 0.6, tz = cz + ca.fz * 2.3 + ca.rz * 0.6;
    const r = Math.hypot(tx, tz);
    if (r > 5.3) { tx *= 5.3 / r; tz *= 5.3 / r; }
    this.kneel = m.inter && m.inter.type === 'pin';
    if (this.kneel) { tx = cx + ca.fx * 1.0 + ca.rx * 0.9; tz = cz + ca.fz * 1.0 + ca.rz * 0.9; }
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    const sp = Math.min(d * 2.2, 2.2);
    if (d > 0.05) { this.x += dx / d * sp * dt; this.z += dz / d * sp * dt; }
    this.yaw = turn(this.yaw, Math.atan2(cx - this.x, cz - this.z), dt * 5);
    this.gait += dt * sp * 6;
    this.sigT -= dt;
    let pose;
    if (this.kneel) pose = G.poseRes('refPin');
    else if (this.sigT > 0 && this.sig != null) pose = G.poseRes(this.sig === 0 ? 'refRed' : 'refBlue');
    else if (m.inter && m.inter.type === 'clinch' && m.inter.t > 12) pose = G.poseRes('refBreak');
    else {
      const amp = Math.min(1, sp / 1.2), s = Math.sin(this.gait);
      const P = Object.assign({}, G.P.refStand);
      const lift = v => Math.max(0, v) * 0.08 * amp;
      P.lf = [0.13, -0.97 + G.DIM.ankle + lift(Math.cos(this.gait)), 0.02 + s * 0.18 * amp];
      P.rf = [-0.13, -0.97 + G.DIM.ankle + lift(-Math.cos(this.gait)), -0.02 - s * 0.18 * amp];
      P.lu = [-s * 18 * amp, 0, 9]; P.ru = [s * 18 * amp, 0, -9];
      pose = G.evalPose(P);
    }
    G.blendPose(this.cur, pose, 1 - Math.exp(-dt * 8), this.cur);
    this.pos.lerp(new T.Vector3(this.x, this.cur.h, this.z), 1 - Math.exp(-dt * 10));
    this.rig.root.position.copy(this.pos);
    this.rig.root.quaternion.setFromAxisAngle(G.VY, this.yaw);
    this.rig.apply(this.cur);
  }
  dispose() { G.scene.remove(this.rig.root); }
}

/* ---------------- Combate ---------------- */
class Match {
  /* opts: { mode: 'solo'|'duo'|'train'|'demo', p: [info, info], ctrl: [c0, c1], period: s, onEnd } */
  constructor(opts) {
    this.opts = opts;
    this.mode = opts.mode;
    this.demo = opts.mode === 'demo';
    this.tutor = opts.mode === 'tutor';
    this.train = opts.mode === 'train' || this.tutor;
    this.f = [new Fighter(0, opts.p[0], opts.ctrl[0]), new Fighter(1, opts.p[1], opts.ctrl[1])];
    this.ref = new Referee();
    this.score = [0, 0]; this.moves = [[], []]; this.lastScorer = -1;
    this.passCalls = [0, 0]; this.actPer = null;
    this.period = 1; this.periodLen = opts.period || 120; this.clock = this.train ? Infinity : this.periodLen;
    this.time = 0; this.inter = null; this.phase = 'intro'; this.phaseT = 0;
    this.stats = [{ att: 0, td: 0, thr: 0, exp: 0 }, { att: 0, td: 0, thr: 0, exp: 0 }];
    this.resetCenter();
    for (const f of this.f) { f.tRes = G.poseRes('idle'); f.tPos.y = f.tRes.h; f.snap(); }
    if (!this.demo) {
      if (!this.tutor) G.ui && G.ui.msg(this.train ? 'Entrenamiento' : 'Periodo 1', this.f[0].info.name + '  vs  ' + this.f[1].info.name, 'gold');
    }
  }
  dispose() { for (const f of this.f) f.dispose(); this.ref.dispose(); }
  sfx(name, ...a) { if (!this.demo && AU()[name]) AU()[name](...a); }
  ui(fn, ...a) { if (!this.demo && G.ui && G.ui[fn]) G.ui[fn](...a); }
  other(f) { return this.f[1 - f.idx]; }

  resetCenter() {
    const [a, b] = this.f;
    a.reset(-0.85, 0, Math.PI / 2);
    b.reset(0.85, 0, -Math.PI / 2);
    this.inter = null;
    for (const f of this.f) { f.passive = Math.max(0, f.passive - 4); }
  }

  /* ---------------- Bucle ---------------- */
  update(dt, firstTick) {
    this.time += dt; this.phaseT += dt;
    const inp = [this.f[0].ctrl.read(this, 0, firstTick), this.f[1].ctrl.read(this, 1, firstTick)];
    switch (this.phase) {
      case 'intro':
        if (this.phaseT > (this.demo ? 0.5 : 2.2)) this.setPhase('ready');
        break;
      case 'ready':
        if (this.phaseT > (this.demo ? 0.3 : 0.9)) {
          this.setPhase('live');
          this.sfx('whistle');
          this.ui('msg', '¡Lucha!', '', 'gold');
        }
        break;
      case 'live':
        if (!this.inter) this.updateFree(dt, inp);
        else this.updateInter(dt, inp);
        if (this.phase !== 'live') break;
        this.updateClock(dt);
        this.updatePassivity(dt);
        if (this.pendingTech && (!this.inter || this.inter.type !== 'move')) {
          this.pendingTech = false;
          this.endMatch(this.score[0] > this.score[1] ? 0 : 1, 'tech');
        }
        break;
      case 'stop':
        for (const f of this.f) { f.vx *= 0.9; f.vz *= 0.9; f.x += f.vx * dt; f.z += f.vz * dt; f.yaw = turn(f.yaw, Math.atan2(this.other(f).x - f.x, this.other(f).z - f.z), dt * 4); }
        if (this.phaseT > this.stopDur) { this.resetCenter(); this.setPhase('ready'); }
        break;
      case 'break':
        if (this.phaseT > 4) {
          this.period = 2; this.clock = this.periodLen; this.resetCenter(); this.setPhase('ready');
          this.ui('msg', 'Periodo 2', '', 'gold');
        }
        break;
      case 'over':
        if (this.inter && this.inter.type === 'move') this.updateMove(dt);
        if (this.phaseT > 1.2 && !this.celebrated) {
          this.celebrated = true;
          if (this.inter) this.toNeutral(true);
          this.inter = null;
        }
        if (this.phaseT > (this.demo ? 3 : 3.2) && !this.reported) {
          this.reported = true;
          if (this.opts.onEnd) this.opts.onEnd(this);
        }
        break;
    }
    for (const f of this.f) f.stam = clamp(f.stam, 0, 100);
    this.updateVisuals(dt);
  }
  setPhase(p) { this.phase = p; this.phaseT = 0; }
  stopReset(delay) { this.inter = null; for (const f of this.f) { if (f.st !== 'stance') f.setState('stance'); } this.stopDur = delay || 1.5; this.setPhase('stop'); }

  updateClock(dt) {
    if (this.train) return;
    this.clock -= dt;
    if (this.clock <= 0) {
      this.clock = 0;
      if (this.inter && this.inter.type === 'move') return;
      if (this.period === 1) {
        this.sfx('buzzer');
        this.inter = null;
        for (const f of this.f) { f.setState('stance'); f.stam = Math.min(100, f.stam + 35); }
        this.setPhase('break');
        this.ui('msg', 'Fin del periodo 1', 'Descanso de 30 s', 'gold');
      } else {
        this.endByPoints();
      }
    }
  }
  // Pasividad (estilo libre): retroceder o no atacar llena el medidor. 1.ª llamada: aviso.
  // Siguientes: periodo de actividad de 30 s; si nadie puntúa, punto para el rival.
  updatePassivity(dt) {
    if (this.train || this.demo) return;
    const ap = this.actPer;
    if (ap) {
      ap.t -= dt;
      if (ap.t <= 0) {
        this.actPer = null;
        const f = this.f[ap.idx];
        this.award(1 - ap.idx, 1, 'Pasividad de ' + f.info.name, { stop: !this.inter || this.inter.type !== 'move' });
        return;
      }
    }
    if (this.inter) return;
    for (const f of this.f) {
      const o = this.other(f);
      if (ap && ap.idx === f.idx) continue;
      const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) || 1;
      const radial = (f.vx * dx + f.vz * dz) / d;
      const edge = Math.hypot(f.x, f.z) > R_MAT - 1.2;
      let k = 0.35;                                 // sin atacar
      if (radial < -0.3) k = edge ? 4.2 : 3.2;      // huyendo
      else if (radial > 0.35) k = -0.6;             // presionando hacia el rival
      f.passive = Math.max(0, f.passive + dt * k);
      if (f.passive > 20) {
        f.passive = 0;
        this.passCalls[f.idx]++;
        this.ref.signal(o.idx);
        this.sfx('whistle');
        if (this.passCalls[f.idx] === 1) this.ui('msg', 'Pasividad', 'Aviso a ' + f.info.name, f.idx === 0 ? 'red' : 'blue');
        else {
          this.actPer = { idx: f.idx, t: 30 };
          this.ui('msg', 'Periodo de actividad', f.info.name + ' debe puntuar en 30 s', f.idx === 0 ? 'red' : 'blue');
        }
        this.stopReset(1.4);
        return;
      }
    }
  }

  /* ---------------- De pie, sin contacto ---------------- */
  updateFree(dt, inp) {
    for (let i = 0; i < 2; i++) {
      const f = this.f[i], o = this.f[1 - i], c = inp[i];
      f.stT += dt; f.cd -= dt; f.cdSwitch -= dt;
      const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) || 1e-3;
      const face = Math.atan2(dx, dz);
      const stamK = 0.6 + 0.4 * f.stam / 100;
      const damp = k => { f.vx *= Math.pow(k, dt * 60); f.vz *= Math.pow(k, dt * 60); };
      switch (f.st) {
        case 'stance': {
          const sp = 1.75 * stamK;
          const a = Math.min(1, dt * 10);
          f.vx += (c.mx * sp - f.vx) * a; f.vz += (c.mz * sp - f.vz) * a;
          f.yaw = turn(f.yaw, face, dt * 9);
          f.stam += dt * 7;
          if (f.cd > 0) break;
          if ((c.p.a1 || c.p.a2) && o.st === 'whiff' && d < 1.6) {
            this.stats[f.idx].att++;
            this.startMove('goBehind', f, o, { x: f.x, z: f.z, yaw: face });
            return;
          }
          if (c.p.a1 && f.stam >= 8) this.beginShot(f, 'double');
          else if (c.p.a2 && f.stam >= 6) {
            // con la dirección hacia un lado: pierna por fuera (outside single)
            const lat = c.mx * Math.cos(face) - c.mz * Math.sin(face);
            this.beginShot(f, Math.abs(lat) > 0.55 ? 'outside' : 'single', Math.sign(lat));
          }
          else if (c.p.grab) {
            if (d < 1.3 && o.canTie()) { this.startClinch(f, o); return; }
            f.setState('reach'); f.cd = 0.3;
          } else if (c.p.def) { f.setState('sprawl'); f.sprawlAt = this.time; f.stam -= 5; }
          else if (c.p.a3) { f.setState('feint'); f.stam -= 2; f.activity(0.3); }
          break;
        }
        case 'wind':
          damp(0.85);
          f.yaw = turn(f.yaw, face, dt * 12);
          if (f.stT >= (f.kind === 'double' ? 0.14 : f.kind === 'outside' ? 0.1 : 0.08)) {
            f.setState('shoot'); f.shootDir = face + (f.kind === 'outside' ? f.shotSide * 0.5 : 0); this.sfx('grunt', f.voice, 0.6);
          }
          break;
        case 'shoot': {
          const dur = f.kind === 'double' ? 0.36 : f.kind === 'outside' ? 0.32 : 0.28, vmax = f.kind === 'double' ? 4.7 : 4.1;
          f.shootDir = turn(f.shootDir, face, dt * 2.5);
          f.yaw = f.shootDir;
          const v = vmax * (1 - 0.55 * f.stT / dur);
          f.vx = Math.sin(f.shootDir) * v; f.vz = Math.cos(f.shootDir) * v;
          if (d < 0.68) {
            if (o.st === 'shoot' || o.st === 'wind') {
              f.setState('stagger'); o.setState('stagger'); f.vx = -f.vx * 0.3; f.vz = -f.vz * 0.3;
              this.sfx('slam', 0.4); this.ui('toast', 'Choque de cabezas');
              return;
            }
            this.startContact(f, o, f.kind);
            return;
          }
          if (f.stT >= dur) { f.setState('whiff'); f.vx *= 0.25; f.vz *= 0.25; }
          break;
        }
        case 'sprawl': damp(0.86); f.yaw = turn(f.yaw, face, dt * 6); if (f.stT > 0.6) { f.setState('stance'); f.cd = 0.2; } break;
        case 'whiff': damp(0.8); if (f.stT > 0.7) { f.setState('stance'); f.cd = 0.15; } break;
        case 'feint': damp(0.85); f.yaw = turn(f.yaw, face, dt * 9); if (f.stT > 0.32) f.setState('stance'); break;
        case 'reach': damp(0.85); if (f.stT > 0.3) f.setState('stance'); break;
        case 'stagger': damp(0.9); if (f.stT > 0.55) f.setState('stance'); break;
        default: f.setState('stance');
      }
      f.x += f.vx * dt; f.z += f.vz * dt;
    }
    // colisión de cuerpos
    const [a, b] = this.f;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3;
    const minD = (a.st === 'sprawl' || b.st === 'sprawl') ? 0.9 : 0.8;
    if (d < minD && a.st !== 'shoot' && b.st !== 'shoot') {
      const push = (minD - d) / 2;
      a.x -= dx / d * push; a.z -= dz / d * push; b.x += dx / d * push; b.z += dz / d * push;
    }
    for (const f of this.f) {
      if (Math.hypot(f.x, f.z) > R_MAT) { this.stepOut(f); return; }
    }
  }
  beginShot(f, kind, side) {
    const o = this.other(f);
    f.shotSide = side || 1;
    f.shotDist = Math.hypot(o.x - f.x, o.z - f.z);
    f.kind = kind; f.setState('wind');
    f.stam -= kind === 'double' ? 10 : 7;
    f.activity(); this.stats[f.idx].att++;
  }

  /* ---------------- Interacciones ---------------- */
  updateInter(dt, inp) {
    const t = this.inter.type;
    if (t === 'move') this.updateMove(dt);
    else if (t === 'contact') this.updateContact(dt, inp);
    else if (t === 'clinch') this.updateClinch(dt, inp);
    else if (t === 'ground') this.updateGround(dt, inp);
    else if (t === 'pin') this.updatePin(dt, inp);
    else if (t === 'scramble') this.updateScramble(dt, inp);
    else if (t === 'leg') this.updateLeg(dt, inp);
  }
  emit(name, f, extra) { if (this.opts.onEvent) this.opts.onEvent(name, f, extra, this); }

  // Contacto de un derribo: ventana para el sprawl
  startContact(A, D, kind) {
    const yaw = Math.atan2(D.x - A.x, D.z - A.z);
    const far = (A.shotDist || 0) > 1.45; // tiro desde lejos: hay forcejeo antes del derribo
    const it = this.inter = { type: 'contact', id: UID++, A, D, kind, t: 0, frame: { x: A.x, z: A.z, yaw }, far,
      grace: far ? 0.55 : kind === 'double' ? 0.13 : 0.08 };
    A.setState('contact');
    this.emit('contact', A, kind);
    const look = kind === 'double' ? 0.48 : kind === 'outside' ? 0.4 : 0.32;
    if ((D.st === 'sprawl' && this.time - D.sprawlAt <= look) || (this.time - D.sprawlAt <= look * 0.6)) { this.stuff(it); return; }
    D.setState('contact');
    this.sfx('grip');
    if (far) { this.ui('toast', '¡Forcejeo!'); this.sfx('grunt', D.voice, 0.6); }
  }
  updateContact(dt, inp) {
    const it = this.inter;
    it.t += dt;
    const cd = inp[it.D.idx], ca = inp[it.A.idx];
    if (cd.p.def && it.D.stam > 3) { it.D.sprawlAt = this.time; it.D.stam -= 4; this.stuff(it); return; }
    if (cd.p.a3 && it.D.stam > 8 && !it.uchiTried) { // uchimata
      it.uchiTried = true; it.D.stam -= 8; it.D.bump(1);
      const p = (it.far ? 0.72 : 0.5) + (it.kind !== 'double' ? 0.08 : 0);
      if (rnd() < p) {
        this.stats[it.D.idx].att++;
        this.startMove('uchimata', it.D, it.A, { x: it.D.x, z: it.D.z, yaw: Math.atan2(it.A.x - it.D.x, it.A.z - it.D.z) });
        return;
      }
      this.ui('toast', 'No entra la uchimata'); it.t = it.grace;
    }
    if (it.far && (ca.p.a1 || ca.p.a2)) { it.t += 0.09; it.A.bump(0.8); } // empuja para terminar el derribo
    const w = it.far ? Math.sin(it.t * 26) : 0;
    const A0 = G.STD.contact.a, D0 = G.STD.contact.d;
    it.A.cfg(it.far ? [A0[0] + w * 0.03, A0[1], A0[2] - 0.04, A0[3] + w * 8, A0[4], A0[5], A0[6], A0[7]] : A0, it.frame, 16);
    it.D.cfg(it.far ? [D0[0] - w * 0.03, D0[1] - 0.06, D0[2] + 0.06, D0[3] - w * 6, D0[4] + 12, D0[5] + w * 5, D0[6], 'sprawl'] : D0, it.frame, 12,
      it.far ? G.blendPose(G.poseRes('dlCaught'), G.poseRes('sprawl'), 0.35) : null);
    if (it.t >= it.grace) {
      if (it.kind === 'double') { this.stats[it.A.idx].td++; this.startMove('doubleLeg', it.A, it.D, it.frame); }
      else this.startLeg(it);
    }
  }
  // Pierna levantada (pierna simple o por fuera): forcejeo breve con barras.
  // Arriba machaca para terminar; el defensor machaca para liberarse o prueba la uchimata.
  startLeg(c) {
    const out = c.kind === 'outside';
    this.inter = { type: 'leg', id: UID++, A: c.A, D: c.D, kind: c.kind, out, frame: c.frame, t: 0,
      cA: out ? 0.05 : 0.14, cD: 0, uchiTried: false, smp: null };
    c.A.setState('legA'); c.D.setState('legD');
    this.sfx('grip'); this.sfx('grunt', c.D.voice, 0.7);
    this.ui('toast', out ? 'Pierna por fuera: ¡a terminarla!' : '¡Pierna arriba!');
  }
  updateLeg(dt, inp) {
    const it = this.inter, A = it.A, D = it.D, ca = inp[A.idx], cd = inp[D.idx];
    it.t += dt;
    const sA = 0.7 + 0.3 * A.stam / 100, sD = 0.7 + 0.3 * D.stam / 100;
    if (ca.p.a2 || ca.p.a1) { it.cA += (it.out ? 0.095 : 0.12) * sA; A.bump(0.9); D.bump(0.4); A.stam -= 0.6; }
    if (cd.p.def) { it.cD += (it.out ? 0.16 : 0.13) * sD; D.bump(0.9); A.bump(0.3); D.stam -= 0.6; }
    it.cA += dt * (it.out ? 0.05 : 0.1);
    if (cd.p.a3 && !it.uchiTried && D.stam > 8) {
      it.uchiTried = true; D.stam -= 8; D.bump(1);
      if (rnd() < (it.out ? 0.66 : 0.56) * sD) {
        this.stats[D.idx].att++;
        this.ui('toast', '¡Uchimata desde la pierna!');
        this.startMove('uchimata', D, A, { x: D.x, z: D.z, yaw: Math.atan2(A.x - D.x, A.z - D.z) });
        return;
      }
      this.ui('toast', 'No entra la uchimata'); it.cA += 0.15;
    }
    const timeUp = it.t >= 1.6;
    if (it.cA >= 1 || (timeUp && it.cA >= it.cD)) {
      this.stats[A.idx].td++;
      this.startMove(it.out ? 'outsideSingle' : 'singleLeg', A, D, it.frame);
      return;
    }
    if (it.cD >= 1 || timeUp) {
      this.ui('toast', '¡Libera la pierna!'); this.sfx('grunt', D.voice, 0.8);
      this.emit('legFree', D);
      A.stam -= 4; this.toNeutral(true); A.cd = 0.5;
      return;
    }
    // visual: el atacante sostiene la pierna y el defensor salta en un pie; tiemblan al forcejear
    it.smp = G.sampleMove(G.MOVES[it.out ? 'outsideSingle' : 'singleLeg'], 0.3, it.smp);
    const w = Math.sin(it.t * 23), lean = clamp(it.cA - it.cD, -1, 1);
    for (const k of ['a', 'd']) {
      const f = k === 'a' ? A : D, s = it.smp[k];
      toWorld(it.frame, s.p.x + w * 0.025 * (k === 'a' ? 1 : -1), s.p.y - 0.03 * f.jolt, s.p.z + lean * 0.06 * (k === 'a' ? 1 : 1.3), f.tPos);
      rootQuat([s.r[0] + w * 5 * (k === 'a' ? 1 : -1), s.r[1] + (k === 'd' ? lean * 8 : 0), s.r[2], s.r[3]], it.frame.yaw, f.tQuat);
      f.tRes = s.pose; f.kRoot = 12; f.kPose = 14;
      f.x = f.tPos.x; f.z = f.tPos.z;
    }
  }
  stuff(it) {
    const { A, D } = it;
    A.stam -= 8;
    const fr = { x: D.x, z: D.z, yaw: Math.atan2(A.x - D.x, A.z - D.z) };
    this.inter = { type: 'scramble', id: UID++, top: D, bot: A, frame: fr, t: 0 };
    D.setState('scrTop'); A.setState('scrBot');
    this.emit('sprawl', D);
    this.sfx('slam', 0.5); this.sfx('grunt', D.voice, 0.8);
    this.ui('toast', '¡Sprawl!');
    if (!this.demo) AU().ooh();
  }
  // Front headlock tras el sprawl: pasar a la espalda o cocodrilo (con elección de lado)
  updateScramble(dt, inp) {
    const it = this.inter, top = it.top, bot = it.bot;
    it.t += dt; it.cd = (it.cd || 0) - dt;
    const ct = inp[top.idx], cb = inp[bot.idx];
    const lat = latAxis(it.frame);
    const s = it.setup;
    if (s) {
      s.t += dt;
      const dd = (cb.mx * lat.x + cb.mz * lat.z) * s.side;
      if (dd > 0.5) { s.base += dt; bot.bump(0.4); } else if (dd < -0.5) s.base -= dt * 0.6;
      if (s.t >= 0.5) {
        if (s.base >= 0.1) { this.ui('toast', '¡Hace base!'); this.emit('base', bot); this.sfx('grip'); bot.bump(1); it.setup = null; it.cd = 0.6; it.t = Math.min(it.t, 1.4); }
        else if (s.base < -0.05 || rnd() < 0.78 * (0.7 + 0.3 * top.stam / 100)) {
          this.startMove(s.side > 0 ? 'cocodriloR' : 'cocodrilo', top, bot, it.frame); return;
        } else { this.ui('toast', 'Resiste'); it.setup = null; it.cd = 0.6; }
      }
    } else {
      if (it.t > 0.15 && ct.p.a3 && it.cd <= 0 && top.stam >= 8) {
        const d = ct.mx * lat.x + ct.mz * lat.z;
        it.setup = { id: UID++, kind: 'cocodrilo', t: 0, base: 0, side: d > 0.3 ? 1 : d < -0.3 ? -1 : (rnd() < 0.5 ? 1 : -1) };
        top.stam -= 6; top.activity(); top.bump(0.8); this.stats[top.idx].att++;
      } else if (it.t > 0.2 && (ct.p.a1 || ct.p.a2)) { this.startMove('goBehind', top, bot, it.frame); return; }
      else if (it.t > 0.2 && cb.p.def) { bot.bump(1); this.toNeutral(true); this.ui('toast', 'Recupera la posición'); return; }
      if (it.t > 2.2) { this.toNeutral(true); return; }
    }
    // visual: el de arriba cierra el front headlock y carga hacia el lado elegido
    const A = G.STD.scramble.a.slice(), Dd = G.STD.scramble.d.slice();
    let topRes = G.poseRes('sprawl');
    if (it.setup) {
      const k = Math.min(1, it.setup.t / 0.25), sd = it.setup.side;
      topRes = G.blendPose(topRes, G.poseRes('frontLock'), k);
      A[2] += 0.18 * k; A[5] += -sd * 12 * k; Dd[2] -= 0.05 * k; Dd[5] += sd * 10 * k;
      const b = clamp(it.setup.base / 0.1, 0, 1);
      Dd[0] += sd * 0.08 * b; Dd[5] -= sd * 22 * b;
    }
    top.cfg(A, it.frame, 9, topRes);
    bot.cfg(Dd, it.frame, 9);
    bot.tPos.y += 0.04 * bot.jolt; top.tPos.y -= 0.02 * top.jolt;
  }

  // Técnicas con fotogramas clave
  startMove(key, A, D, frame) {
    const def = G.MOVES[key];
    this.inter = { type: 'move', id: UID++, def, A, D, frame: { x: frame.x, z: frame.z, yaw: frame.yaw }, t: 0, fired: 0, smp: null, awarded: false };
    A.setState('move'); D.setState('move');
    A.activity();
    this.emit('move', def.scorer === 'd' ? D : A, key);
    A.stam -= def.big ? 12 : 6;
    D.stam -= def.big ? 8 : 4;
  }
  updateMove(dt) {
    const it = this.inter, def = it.def;
    it.t += dt;
    const u = Math.min(1, it.t / def.dur);
    G.slowTarget = def.slow && u >= def.slow[0] && u <= def.slow[1] && !this.demo ? 0.38 : 1;
    it.smp = G.sampleMove(def, u, it.smp);
    const k = it.t < 0.12 ? 10 : 18;
    for (const w of ['a', 'd']) {
      const f = w === 'a' ? it.A : it.D, s = it.smp[w];
      toWorld(it.frame, s.p.x, s.p.y, s.p.z, f.tPos);
      rootQuat(s.r, it.frame.yaw, f.tQuat);
      f.tRes = s.pose; f.kRoot = k; f.kPose = k + 4;
      f.x = f.tPos.x; f.z = f.tPos.z;
    }
    // eventos
    while (it.fired < def.kf.length && u >= def.kf[it.fired].t) {
      const ev = def.kf[it.fired].ev;
      it.fired++;
      if (ev) this.moveEvent(ev, it);
    }
    if (u >= 1) this.endMove();
  }
  moveEvent(ev, it) {
    const scorer = it.def.scorer === 'd' ? it.D : it.A;
    const victim = scorer === it.A ? it.D : it.A;
    switch (ev) {
      case 'grip': this.sfx('grip'); break;
      case 'gruntA': this.sfx('grunt', it.A.voice, 1); break;
      case 'gruntD': this.sfx('grunt', it.D.voice, 1); break;
      case 'whoosh': this.sfx('whoosh'); break;
      case 'slam': case 'slamBig': case 'slamHuge': {
        const p = ev === 'slam' ? 0.8 : ev === 'slamBig' ? 1.25 : 1.6;
        this.sfx('slam', p);
        if (!this.demo) { G.cam.shake = Math.max(G.cam.shake, p * 0.7); G.burst(victim.tPos.x, 0.05, victim.tPos.z, p); }
        this.sfx('grunt', victim.voice * 0.95, 0.7);
        if (!it.awarded) this.scoreMove(it);
        break;
      }
    }
  }
  scoreMove(it) {
    it.awarded = true;
    const scorer = it.def.scorer === 'd' ? it.D : it.A;
    const st = this.stats[scorer.idx];
    if (it.def.pts >= 4) st.thr++; else if (it.def.ground) st.exp++;
    this.award(scorer.idx, it.def.pts, it.def.label);
  }
  endMove() {
    const it = this.inter, def = it.def, e = def.end;
    G.slowTarget = 1;
    if (!it.awarded) this.scoreMove(it);
    if (this.phase === 'over') return;
    const at = toWorld(it.frame, e.at[0], 0, e.at[1], new T.Vector3());
    const fr = { x: at.x, z: at.z, yaw: it.frame.yaw + e.yaw * D2R };
    const top = e.top === 'a' ? it.A : it.D, bot = top === it.A ? it.D : it.A;
    if (Math.hypot(fr.x, fr.z) > R_MAT + 0.6) { this.toNeutral(true); this.stopReset(1.2); return; }
    if (e.type === 'pin') this.startPin(top, bot, fr);
    else this.startGround(top, bot, fr);
  }

  // Agarre de pie (clinch)
  startClinch(a, b) {
    const it = this.inter = { type: 'clinch', id: UID++, a, b, c: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, ax: Math.atan2(b.x - a.x, b.z - a.z),
      grip: [1, 1], t: 0, setup: null, brk: [0, 0], pumAt: [-9, -9], blockAt: [-9, -9], cd: [0.3, 0.3] };
    a.setState('clinch'); b.setState('clinch');
    a.activity();
    this.emit('clinch', a);
    this.sfx('grip');
    return it;
  }
  updateClinch(dt, inp) {
    const it = this.inter, a = it.a, b = it.b;
    it.t += dt;
    const pw = f => 0.8 * (0.55 + 0.45 * f.stam / 100);
    const ia = inp[a.idx], ib = inp[b.idx];
    if (!it.setup) {
      const max = ia.mx * pw(a), maz = ia.mz * pw(a), mbx = ib.mx * pw(b), mbz = ib.mz * pw(b);
      it.c.x += (max + mbx) * 0.5 * dt; it.c.z += (maz + mbz) * 0.5 * dt;
      const pax = a.x + max * dt * 0.7, paz = a.z + maz * dt * 0.7, pbx = b.x + mbx * dt * 0.7, pbz = b.z + mbz * dt * 0.7;
      it.ax = Math.atan2(pbx - pax, pbz - paz);
    }
    const lock = it.grip[0] === 3 || it.grip[1] === 3;
    const half = (lock ? 0.55 : 0.62) / 2;
    a.x = it.c.x - Math.sin(it.ax) * half; a.z = it.c.z - Math.cos(it.ax) * half; a.yaw = it.ax;
    b.x = it.c.x + Math.sin(it.ax) * half; b.z = it.c.z + Math.cos(it.ax) * half; b.yaw = it.ax + Math.PI;
    for (const f of [a, b]) {
      const c = inp[f.idx], o = this.other(f), k = f.idx;
      it.cd[k] -= dt;
      f.stam += dt * 2;
      const away = -(c.mx * Math.sin(f.yaw) + c.mz * Math.cos(f.yaw));
      it.brk[k] = away > 0.6 ? it.brk[k] + dt : Math.max(0, it.brk[k] - dt * 2);
      if (it.brk[k] > 0.5 && !it.setup) { this.toNeutral(true); return; }
      if (it.setup && it.setup.by === o.idx && it.setup.kind === 'hipToss' && c.p.a3 && it.setup.t >= 0.08 && !it.setup.ctr) {
        it.setup.ctr = true; f.bump(1);
        if (f.stam >= 8 && rnd() < 0.82 * (0.75 + 0.25 * f.stam / 100)) {
          f.stam -= 8; this.stats[f.idx].att++;
          this.ui('toast', '¡Te dio la espalda!');
          this.startMove('backSuplex', f, o, { x: f.x, z: f.z, yaw: f.yaw });
          return;
        }
        this.ui('toast', 'No alcanza la espalda');
      }
      if (c.p.def) {
        f.bump(0.5);
        it.blockAt[k] = this.time; f.stam -= 1.5;
        if (it.setup && it.setup.by === o.idx && it.setup.t <= it.setup.dur && it.setup.blocked == null) it.setup.blocked = it.setup.t;
      }
      if (it.setup || it.cd[k] > 0) continue;
      if (c.p.grab) this.pummel(f, o);
      else if (c.p.a1) this.tryThrow(f, o, 'armThrow', 1);
      else if (c.p.a2) this.tryThrow(f, o, 'hipToss', 2);
      else if (c.p.a3) this.tryThrow(f, o, 'suplex', 3);
    }
    if (it.setup) {
      const s = it.setup; s.t += dt;
      const A = this.f[s.by], D = this.other(A);
      if (s.t >= s.dur) {
        if (s.blocked != null) {
          if (rnd() < 0.35 + 0.5 * (s.dur - s.blocked) / s.dur) {
            this.ui('toast', '¡Contraataque!');
            this.startMove('throwCounter', A, D, { x: A.x, z: A.z, yaw: A.yaw });
          } else {
            this.ui('toast', '¡Bloqueado!');
            this.emit('block', D);
            this.sfx('grip');
            this.toNeutral(true); A.setState('stagger');
          }
          return;
        }
        let p = { armThrow: 0.85, hipToss: 0.85, suplex: 0.9 }[s.kind] * (0.7 + 0.3 * A.stam / 100) * (1.1 - 0.2 * D.stam / 100);
        if (it.grip[D.idx] > it.grip[A.idx]) p *= 0.7;
        if (rnd() < p) { this.startMove(s.kind, A, D, { x: A.x, z: A.z, yaw: A.yaw }); return; }
        this.ui('toast', 'Lo resiste');
        A.stam -= 4; it.setup = null; it.cd[A.idx] = 0.6; it.grip[A.idx] = Math.max(1, it.grip[A.idx] - 1);
        this.sfx('grunt', D.voice, 0.6);
      }
    }
    if (it.t > 14 && !it.setup) { this.ui('toast', 'El árbitro los separa'); this.sfx('whistle'); this.toNeutral(true); return; }
    for (const f of [a, b]) if (Math.hypot(f.x, f.z) > R_MAT) { this.stepOut(f); return; }
  }
  pummel(f, o) {
    const it = this.inter, k = f.idx;
    it.cd[k] = 0.4; f.stam -= 3; f.activity(0.4);
    f.bump(1); o.bump(0.45);
    this.sfx('grip');
    if (this.time - it.pumAt[o.idx] < 0.3) { it.grip[k] = 1; it.grip[o.idx] = 1; }
    else {
      let g = it.grip[k] + 1;
      if (g === 3 && it.grip[o.idx] >= 2) { g = 2; it.grip[o.idx] = 1; }
      else it.grip[o.idx] = Math.max(1, it.grip[o.idx] - 1);
      it.grip[k] = Math.min(3, g);
    }
    it.pumAt[k] = this.time;
    this.emit('grip', f, it.grip[k]);
  }
  tryThrow(f, o, kind, need) {
    const it = this.inter;
    if (it.grip[f.idx] < need) {
      if (f.ctrl.human) this.ui('toast', need === 2 ? 'Necesitas underhook: pelea el agarre' : 'Necesitas body lock: pelea el agarre');
      f.bump(0.5); it.cd[f.idx] = 0.25; return;
    }
    if (f.stam < 10) { if (f.ctrl.human) this.ui('toast', 'Sin energía'); it.cd[f.idx] = 0.4; return; }
    f.stam -= 10; f.activity(); this.stats[f.idx].att++;
    it.setup = { id: UID++, by: f.idx, kind, t: 0, dur: kind === 'hipToss' ? 0.42 : 0.3, blocked: (this.time - it.blockAt[o.idx] < 0.14) ? 0 : null };
    this.sfx('grunt', f.voice, 0.5);
  }

  // Suelo (par terre)
  startGround(top, bot, frame) {
    this.inter = { type: 'ground', id: UID++, top, bot, frame, t: 0, esc: 0, setup: null, cd: this.chain ? 0.9 : 0.45, lastDef: -9 };
    top.setState('top'); bot.setState('bottom');
  }
  updateGround(dt, inp) {
    const it = this.inter, top = it.top, bot = it.bot;
    it.t += dt; it.cd -= dt; bot.cdSwitch -= dt;
    const ct = inp[top.idx], cb = inp[bot.idx];
    const lat = latAxis(it.frame);
    top.stam += dt * 1.5; bot.stam -= dt * 0.8;
    const s = it.setup;
    if (cb.p.def) {
      bot.bump(1);
      if (s && s.kind === 'halfNelson') s.cD += 0.15 * (0.7 + 0.3 * bot.stam / 100);
      else { it.esc += 0.08 * (0.6 + 0.4 * bot.stam / 100); bot.stam -= 0.5; }
      if (s && s.kind === 'legLace' && s.t <= 0.32 && s.blocked == null && !s.spam) s.blocked = true;
      it.lastDef = this.time;
    }
    it.esc = Math.max(0, it.esc - dt * 0.12);
    if (it.esc >= 1) { this.ui('toast', 'Se escapa y se levanta'); this.emit('escape', bot); this.toNeutral(true); return; }
    if (!s && cb.p.a1 && bot.cdSwitch <= 0 && it.t > 0.4) {
      bot.cdSwitch = 1.6; bot.stam -= 6; bot.bump(1);
      if (rnd() < 0.18 * (1.3 - 0.6 * top.stam / 100)) { this.startMove('switchRev', bot, top, it.frame); return; }
      this.ui('toast', 'Reversión fallida');
    }
    if (!s && it.cd <= 0) {
      const kind = ct.p.a1 ? 'gutWrench' : ct.p.a2 ? 'legLace' : ct.p.a3 ? 'halfNelson' : null;
      if (kind && top.stam >= 8) {
        const ns = it.setup = { id: UID++, kind, t: 0, blocked: null, spam: this.time - it.lastDef < 0.3, side: 0, base: 0, cA: 0.08, cD: 0 };
        if (kind === 'gutWrench') {
          const d = ct.mx * lat.x + ct.mz * lat.z;
          ns.side = d > 0.3 ? 1 : d < -0.3 ? -1 : (rnd() < 0.5 ? 1 : -1);
        }
        top.stam -= 6; top.activity(); top.bump(0.8); this.stats[top.idx].att++;
      } else if (ct.p.grab && it.t > 0.4) { this.toNeutral(true); return; }
    }
    if (it.setup) {
      const s = it.setup; s.t += dt;
      const decay = Math.pow(0.7, this.chain || 0);
      let go = null; // true: la técnica entra · false: defendida
      if (s.kind === 'gutWrench') {
        // defensa: hacer base hacia el lado al que te quieren girar
        const dd = (cb.mx * lat.x + cb.mz * lat.z) * s.side;
        if (dd > 0.5) { s.base += dt; if (s.t < 0.5) bot.bump(0.4); } else if (dd < -0.5) s.base -= dt * 0.6;
        if (s.t >= 0.5) {
          if (s.base >= 0.1) { go = false; this.ui('toast', '¡Hace base!'); this.emit('base', bot); }
          else { go = rnd() < (s.base < -0.05 ? 1 : 0.8 * (0.7 + 0.3 * top.stam / 100) * decay); if (!go) this.ui('toast', 'Resiste'); }
        }
      } else if (s.kind === 'halfNelson') {
        // barras de fuerza breves: arriba aprieta, abajo resiste
        if (ct.p.a3 || ct.p.a1 || ct.p.a2) { s.cA += 0.11 * (0.7 + 0.3 * top.stam / 100); top.bump(0.7); }
        s.cA += dt * 0.08 * decay;
        if (s.cA >= 1) go = true;
        else if (s.cD >= 1) { go = false; this.ui('toast', '¡Resiste la media nelson!'); this.emit('resist', bot); }
        else if (s.t >= 1.4) { go = s.cA > s.cD; if (!go) { this.ui('toast', '¡Resiste la media nelson!'); this.emit('resist', bot); } }
      } else if (s.t >= 0.34) {
        if (s.blocked) { go = false; this.ui('toast', '¡Bloqueado!'); }
        else { go = rnd() < 0.48 * (0.7 + 0.3 * top.stam / 100) * (1.15 - 0.3 * bot.stam / 100) * decay; if (!go) this.ui('toast', 'Resiste'); }
      }
      if (go === true) {
        this.chain = (this.chain || 0) + 1;
        this.startMove(s.kind === 'gutWrench' && s.side > 0 ? 'gutWrenchR' : s.kind, top, bot, it.frame);
        return;
      }
      if (go === false) { this.sfx('grip'); it.cd = 0.7; it.esc += 0.12; it.setup = null; bot.bump(1); }
    }
    if (it.t > (this.tutor ? 30 : 5.5) && !it.setup) { this.ui('toast', '¡Arriba! De pie'); this.sfx('whistle'); this.toNeutral(true); return; }
    if (Math.hypot(it.frame.x, it.frame.z) > R_MAT + 0.25) { this.sfx('whistle'); this.ui('toast', 'Fuera: al centro'); this.toNeutral(true); this.stopReset(1.0); return; }
    // visual
    const S = G.STD.ground;
    const br = Math.sin(this.time * 2.2) * 0.008;
    let topRes = G.poseRes('topRide');
    const a = S.a.slice(), d = S.d.slice();
    if (it.setup) {
      const s = it.setup;
      const sp = { gutWrench: 'gutLock', legLace: 'laceSet', halfNelson: 'nelson' }[s.kind];
      const k = s.kind === 'halfNelson' ? Math.min(1, s.cA) : Math.min(1, s.t / 0.25);
      topRes = G.blendPose(topRes, G.poseRes(sp), k);
      if (s.kind === 'gutWrench') {
        // el de arriba carga hacia el lado elegido; el de abajo abre la base hacia ese lado
        a[0] += s.side * 0.12 * k; d[5] += s.side * -14 * Math.min(1, s.t / 0.4);
        const b = clamp(s.base / 0.1, 0, 1);
        d[0] += s.side * 0.08 * b; d[5] += s.side * 18 * b; d[1] -= 0.03 * b;
      } else if (s.kind === 'halfNelson') {
        d[5] += clamp(s.cA - s.cD, -0.5, 1) * 28; d[4] += 6 * Math.min(1, s.cA);
      }
    }
    top.cfg(a, it.frame, 10, topRes);
    bot.cfg(d, it.frame, 10);
    top.tPos.y += br - 0.025 * top.jolt; bot.tPos.y -= br - 0.045 * bot.jolt;
    const fz = { x: Math.sin(it.frame.yaw), z: Math.cos(it.frame.yaw) };
    bot.tPos.x += fz.x * 0.05 * bot.jolt; bot.tPos.z += fz.z * 0.05 * bot.jolt;
  }

  // Tocado
  startPin(top, bot, frame) {
    this.inter = { type: 'pin', id: UID++, top, bot, frame, t: 0, prog: 0, esc: 0, wig: 0 };
    top.setState('pinTop'); bot.setState('pinned');
    if (!this.demo) { AU().ooh(); G.excite(0.8); }
  }
  updatePin(dt, inp) {
    const it = this.inter, top = it.top, bot = it.bot;
    it.t += dt;
    const ct = inp[top.idx], cb = inp[bot.idx];
    if (cb.p.def) { it.esc += 0.085 * (0.55 + 0.45 * bot.stam / 100); it.wig = 1; bot.stam -= 0.5; }
    if (ct.p.a1 || ct.p.a2 || ct.p.def) { it.prog += 0.01; top.bump(0.7); }
    it.esc = Math.max(0, it.esc - dt * 0.18);
    it.wig = Math.max(0, it.wig - dt * 3);
    if (it.t > 0.4) it.prog += dt * 0.36 * (0.75 + 0.25 * top.stam / 100);
    if (it.esc >= 1) {
      this.ui('toast', '¡Puente y se da la vuelta!');
      this.emit('bridge', bot);
      this.sfx('grunt', bot.voice, 1);
      this.startGround(top, bot, { x: it.frame.x, z: it.frame.z, yaw: it.frame.yaw });
      this.inter.cd = 0.8;
      return;
    }
    if (it.prog >= 1) {
      if (this.train) { this.ui('msg', '¡Tocado!', 'Así se gana por caída', 'gold'); this.sfx('whistle', true); this.emit('fall', top); this.stopReset(1.6); return; }
      this.endMatch(top.idx, 'fall');
      return;
    }
    const S = G.STD.pin;
    const w = Math.max(it.wig, 0.25 + 0.25 * Math.sin(this.time * 9)) * (it.esc * 0.8 + 0.2);
    const botRes = G.blendPose(G.poseRes('onBack'), G.poseRes('bridge'), Math.min(1, w));
    const d = S.d.slice(); d[1] += w * 0.1; d[5] = Math.sin(this.time * 7) * 12 * w;
    const a = S.a.slice(); a[1] += w * 0.08;
    bot.cfg(d, it.frame, 14, botRes);
    top.cfg(a, it.frame, 12);
    top.tPos.y -= 0.03 * top.jolt;
  }

  toNeutral(sep) {
    const [a, b] = this.f;
    this.chain = 0;
    for (const f of this.f) {
      f.x = f.tPos.x; f.z = f.tPos.z;
      const r = Math.hypot(f.x, f.z);
      if (r > R_MAT - 0.35) { f.x *= (R_MAT - 0.35) / r; f.z *= (R_MAT - 0.35) / r; }
      f.setState('stance'); f.vx = f.vz = 0; f.cd = 0.35; f.kRoot = 7; f.kPose = 7;
    }
    let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { dx = 1; dz = 0; d = 1; }
    if (sep && d < 1.15) {
      const push = (1.15 - d) / 2;
      a.x -= dx / d * push; a.z -= dz / d * push; b.x += dx / d * push; b.z += dz / d * push;
    }
    a.yaw = Math.atan2(b.x - a.x, b.z - a.z); b.yaw = a.yaw + Math.PI;
    this.inter = null;
  }

  /* ---------------- Puntuación ---------------- */
  award(idx, pts, label, opts) {
    opts = opts || {};
    this.score[idx] += pts; this.moves[idx].push(pts); this.lastScorer = idx;
    if (this.actPer && !/^Pasividad/.test(label)) this.actPer = null;
    this.ref.signal(idx);
    if (!this.demo) {
      G.ui.msg('+' + pts, label, idx === 0 ? 'red' : 'blue');
      AU().ding(pts >= 4);
      AU().cheer(pts >= 4 ? 1.3 : pts >= 2 ? 0.7 : 0.35);
      G.excite(pts >= 4 ? 1 : 0.55);
    }
    if (!this.train && Math.abs(this.score[0] - this.score[1]) >= 10) this.pendingTech = true;
    if (opts.stop) { this.sfx('whistle'); this.stopReset(1.6); }
  }
  stepOut(f) {
    const o = this.other(f);
    this.award(o.idx, 1, 'Salida de ' + f.info.name, { stop: true });
  }
  endByPoints() {
    const s = this.score;
    let w;
    if (s[0] !== s[1]) w = s[0] > s[1] ? 0 : 1;
    else {
      // criterios de desempate: mayor acción, número de acciones grandes, último punto
      const best = i => Math.max(0, ...this.moves[i]);
      const cnt = (i, v) => this.moves[i].filter(x => x === v).length;
      if (best(0) !== best(1)) w = best(0) > best(1) ? 0 : 1;
      else {
        let decided = false;
        for (const v of [5, 4, 2, 1]) if (cnt(0, v) !== cnt(1, v)) { w = cnt(0, v) > cnt(1, v) ? 0 : 1; decided = true; break; }
        if (!decided) w = this.lastScorer >= 0 ? this.lastScorer : (this.passCalls[0] > this.passCalls[1] ? 1 : 0);
      }
    }
    this.endMatch(w, s[0] === s[1] ? 'criteria' : 'points');
  }
  endMatch(winner, method) {
    if (this.phase === 'over') return;
    this.result = { winner, method };
    this.setPhase('over');
    G.slowTarget = 1;
    if (!this.demo) {
      AU().buzzer(); AU().whistle(true); AU().cheer(1.4); G.excite(1);
      const name = this.f[winner].info.name;
      const txt = { fall: '¡Tocado!', tech: 'Superioridad técnica', points: 'Victoria por puntos', criteria: 'Victoria por criterios' }[method];
      G.ui.msg(txt, name, winner === 0 ? 'red' : 'blue');
    }
  }

  /* ---------------- Visuales ---------------- */
  updateVisuals(dt) {
    const over = this.phase === 'over' && this.celebrated;
    for (const f of this.f) f.jolt = Math.max(0, f.jolt - dt * 5);
    for (const f of this.f) {
      if (this.inter && this.phase !== 'stop') continue; // las interacciones fijan sus propios objetivos
      let pose;
      const sp = Math.hypot(f.vx, f.vz);
      const g = f.gait;
      g.amp += (Math.min(1, sp / 1.5) - g.amp) * Math.min(1, dt * 8);
      if (sp > 0.05) {
        const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
        g.lz = (f.vx * fx + f.vz * fz) / sp; g.lx = (f.vx * fz - f.vz * fx) / sp;
      }
      g.ph += dt * (5 + sp * 4.2);
      if (sp > 0.6 && !this.demo) { f.stepAcc += dt * sp; if (f.stepAcc > 0.9) { f.stepAcc = 0; if (rnd() < 0.5) AU().squeak(); } }
      const breathe = Math.sin(this.time * 2.4 + f.idx);
      if (over) pose = this.result.winner === f.idx ? 'celebrate' : 'dejected';
      else if (this.phase === 'intro') pose = 'idle';
      else switch (f.st) {
        case 'wind': case 'feint': pose = 'wind'; break;
        case 'shoot': pose = 'penetrate'; break;
        case 'sprawl': pose = 'sprawl'; break;
        case 'whiff': pose = 'whiff'; break;
        case 'reach': pose = 'reach'; break;
        case 'stagger': pose = 'stagger'; break;
        default: pose = G.stancePose(g, 0, breathe);
      }
      f.tRes = G.poseRes(pose);
      f.tPos.set(f.x, f.tRes.h, f.z);
      f.tQuat.setFromAxisAngle(G.VY, f.yaw);
      const fast = f.st === 'shoot' || f.st === 'sprawl' || f.st === 'wind';
      f.kRoot = Math.max(f.kRoot, fast ? 20 : 14);
      if (f.kRoot < 14) f.kRoot += dt * 6; // tras levantarse, recupera rigidez
      f.kPose = fast ? 18 : 11;
    }
    // poses del clinch
    if (this.inter && this.inter.type === 'clinch') {
      const it = this.inter;
      for (const f of [it.a, it.b]) {
        let res = G.poseRes('clinch' + it.grip[f.idx]);
        if (it.setup && it.setup.by === f.idx) {
          const sp = { armThrow: 'turnIn', hipToss: 'hipIn', suplex: 'suplexDip' }[it.setup.kind];
          res = G.blendPose(res, G.poseRes(sp), Math.min(0.55, it.setup.t / 0.3 * 0.55));
        } else if (it.setup) {
          res = G.blendPose(res, G.poseRes('block'), it.setup.blocked != null ? 0.8 : 0.1);
        } else if (this.time - it.blockAt[f.idx] < 0.35) res = G.blendPose(res, G.poseRes('block'), 0.6);
        f.tRes = res;
        const j = f.jolt, fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
        f.tPos.set(f.x + fx * 0.07 * j, res.h + Math.sin(this.time * 3 + f.idx * 2) * 0.006 - 0.03 * j, f.z + fz * 0.07 * j);
        let yaw = f.yaw + Math.sin(this.time * 31 + f.idx) * 0.1 * j;
        if (it.setup && it.setup.by === f.idx && it.setup.kind === 'hipToss') yaw -= 1.3 * Math.min(1, it.setup.t / it.setup.dur); // da la espalda
        f.tQuat.setFromAxisAngle(G.VY, yaw);
        f.kRoot = 14; f.kPose = 12;
      }
    }
    this.ref.update(dt, this);
  }
  render(dt) { for (const f of this.f) f.render(dt); }
}
G.Match = Match;
})();
