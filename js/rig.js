/* Esqueleto articulado, sistema de poses con IK de dos huesos y modelo 3D del luchador */
(function () {
'use strict';
const G = (window.G = window.G || {});
const T = THREE;
const D2R = Math.PI / 180;

// Medidas del esqueleto (metros). La raíz del luchador es el centro de la cadera.
const DIM = {
  hipW: 0.095, hipDrop: 0.06, thigh: 0.43, shin: 0.43, ankle: 0.075,
  spineUp: 0.085, chestUp: 0.2, shoulderUp: 0.185, shoulderW: 0.185,
  neckUp: 0.235, headUp: 0.07, uarm: 0.295, farm: 0.275
};
G.DIM = DIM;
G.D2R = D2R;

const VX = new T.Vector3(1, 0, 0), VY = new T.Vector3(0, 1, 0), VZ = new T.Vector3(0, 0, 1), VNY = new T.Vector3(0, -1, 0);
G.VX = VX; G.VY = VY; G.VZ = VZ;

const JOINTS = ['pelvis', 'spine', 'chest', 'neck', 'head',
  'uArmL', 'fArmL', 'handL', 'uArmR', 'fArmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
G.JOINTS = JOINTS;

const _eu = new T.Euler();
function qE(a) {
  const q = new T.Quaternion();
  if (!a) return q;
  _eu.set(a[0] * D2R, a[1] * D2R, a[2] * D2R, 'XYZ');
  return q.setFromEuler(_eu);
}
function qX(rad) { return new T.Quaternion().setFromAxisAngle(VX, rad); }

// IK analítica de dos huesos. v: vector desde la articulación raíz hasta el objetivo (espacio del padre).
// sign -1: rodilla hacia delante (piernas). sign +1: codo hacia abajo/atrás (brazos).
function ik2(v, L1, L2, sign, twistDeg) {
  let d = v.length();
  const dmax = L1 + L2 - 0.002;
  if (d > dmax) d = dmax;
  if (d < 0.06) d = 0.06;
  const a = Math.acos(T.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const b = Math.acos(T.MathUtils.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
  const dir = v.clone().normalize();
  if (dir.lengthSq() < 0.5) dir.copy(VNY);
  const q1 = new T.Quaternion().setFromUnitVectors(VNY, dir);
  const qb = new T.Quaternion().setFromAxisAngle(VX, sign * a);
  const qt = new T.Quaternion().setFromAxisAngle(dir, (twistDeg || 0) * D2R);
  return { q: qt.multiply(q1).multiply(qb), bend: Math.PI - b };
}

/*
  Especificación de pose (grados, espacio raíz: +Z delante, +Y arriba, +X izquierda del luchador):
   h            altura de la cadera (solo para pies apoyados)
   pel sp ch nk hd   rotaciones Euler de pelvis, columna, pecho, cuello, cabeza
   lf / rf      objetivo del pie: [x,z] apoyado en el suelo, o [x,y,z] libre  (IK)
   lt lk la     muslo (euler), rodilla (grados), pie (euler)        (FK, si no hay lf)
   lh / rh      objetivo de la mano [x,y,z] (IK)   let/ret: codo hacia fuera
   lu le        brazo (euler), codo (grados)                         (FK, si no hay lh)
*/
function evalPose(p) {
  const h = p.h == null ? 0.9 : p.h;
  const q = {};
  const qPel = qE(p.pel), qSp = qE(p.sp), qCh = qE(p.ch);
  q.pelvis = qPel; q.spine = qSp; q.chest = qCh; q.neck = qE(p.nk); q.head = qE(p.hd);
  const qPelI = qPel.clone().invert();
  for (let s = 1; s >= -1; s -= 2) {
    const L = s > 0 ? 'L' : 'R', k = s > 0 ? 'l' : 'r';
    const ft = p[k + 'f'];
    if (ft) {
      const tgt = ft.length === 2 ? new T.Vector3(ft[0], -h + DIM.ankle, ft[1]) : new T.Vector3(ft[0], ft[1], ft[2]);
      const v = tgt.applyQuaternion(qPelI).sub(new T.Vector3(s * DIM.hipW, -DIM.hipDrop, 0));
      const kt = p[k + 'kt'] == null ? 12 : p[k + 'kt'];
      const sol = ik2(v, DIM.thigh, DIM.shin, -1, -s * kt);
      q['thigh' + L] = sol.q;
      q['shin' + L] = qX(sol.bend);
      const par = qPel.clone().multiply(sol.q).multiply(q['shin' + L]);
      q['foot' + L] = par.invert().multiply(qE(p[k + 'fa'] || [0, s * 10, 0]));
    } else {
      q['thigh' + L] = qE(p[k + 't']);
      q['shin' + L] = qX((p[k + 'k'] || 0) * D2R);
      q['foot' + L] = qE(p[k + 'a']);
    }
  }
  const mC = new T.Matrix4().makeRotationFromQuaternion(qPel)
    .multiply(new T.Matrix4().makeTranslation(0, DIM.spineUp, 0))
    .multiply(new T.Matrix4().makeRotationFromQuaternion(qSp))
    .multiply(new T.Matrix4().makeTranslation(0, DIM.chestUp, 0))
    .multiply(new T.Matrix4().makeRotationFromQuaternion(qCh));
  const qCWI = qPel.clone().multiply(qSp).multiply(qCh).invert();
  for (let s = 1; s >= -1; s -= 2) {
    const L = s > 0 ? 'L' : 'R', k = s > 0 ? 'l' : 'r';
    const ht = p[k + 'h'];
    if (ht) {
      const sh = new T.Vector3(s * DIM.shoulderW, DIM.shoulderUp, 0).applyMatrix4(mC);
      const v = new T.Vector3(ht[0], ht[1], ht[2]).sub(sh).applyQuaternion(qCWI);
      const et = p[k + 'et'] == null ? 30 : p[k + 'et'];
      const sol = ik2(v, DIM.uarm, DIM.farm, 1, s * et);
      q['uArm' + L] = sol.q;
      q['fArm' + L] = qX(-sol.bend);
    } else {
      q['uArm' + L] = qE(p[k + 'u']);
      q['fArm' + L] = qX(-(p[k + 'e'] || 0) * D2R);
    }
    q['hand' + L] = qE(p[k + 'w']);
  }
  return { h, q };
}

function blendPose(a, b, t, out) {
  out = out || { h: 0, q: {} };
  out.h = a.h + (b.h - a.h) * t;
  for (let i = 0; i < JOINTS.length; i++) {
    const j = JOINTS[i];
    const o = out.q[j] || (out.q[j] = new T.Quaternion());
    o.copy(a.q[j]).slerp(b.q[j], t);
  }
  return out;
}
function clonePose(a) { return blendPose(a, a, 0); }

const cache = new Map();
// Evalúa una pose (objeto o nombre) con caché para las poses estáticas
function poseRes(p) {
  if (typeof p === 'string') {
    let r = cache.get(p);
    if (!r) {
      const spec = G.P[p];
      if (!spec) { console.warn('pose desconocida', p); return poseRes('stance'); }
      r = evalPose(spec);
      cache.set(p, r);
    }
    return r;
  }
  return evalPose(p);
}
G.clearPoseCache = () => cache.clear();

G.qE = qE; G.evalPose = evalPose; G.blendPose = blendPose; G.clonePose = clonePose; G.poseRes = poseRes;

/* ---------------- Modelo ---------------- */
const SPH = new T.SphereGeometry(1, 24, 18);
const HAIR = new T.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
const geoCache = new Map();
function limbGeo(len, r0, r1, bulge, peak) {
  const key = [len, r0, r1, bulge, peak].join('|');
  if (geoCache.has(key)) return geoCache.get(key);
  const pts = [];
  const n = 14;
  pts.push(new T.Vector2(0.0005, -len - r1 * 0.55));
  for (let i = n; i >= 0; i--) {
    const t = i / n;
    const r = r0 + (r1 - r0) * t + bulge * Math.sin(Math.PI * Math.pow(t, peak));
    pts.push(new T.Vector2(r, -len * t));
  }
  pts.push(new T.Vector2(0.0005, r0 * 0.55));
  const g = new T.LatheGeometry(pts, 18);
  g.computeVertexNormals();
  geoCache.set(key, g);
  return g;
}

function shade(hex, f) { const c = new T.Color(hex); c.multiplyScalar(f); return c; }

class Rig {
  constructor(look) {
    this.root = new T.Group();
    this.n = {};
    const n = this.n;
    const mk = (name, parent, x, y, z) => {
      const o = new T.Group();
      o.position.set(x, y, z);
      (parent ? n[parent] : this.root).add(o);
      n[name] = o;
      return o;
    };
    mk('pelvis', null, 0, 0, 0);
    mk('spine', 'pelvis', 0, DIM.spineUp, 0);
    mk('chest', 'spine', 0, DIM.chestUp, 0);
    mk('neck', 'chest', 0, DIM.neckUp, 0);
    mk('head', 'neck', 0, DIM.headUp, 0);
    for (let s = 1; s >= -1; s -= 2) {
      const L = s > 0 ? 'L' : 'R';
      mk('uArm' + L, 'chest', s * DIM.shoulderW, DIM.shoulderUp, 0);
      mk('fArm' + L, 'uArm' + L, 0, -DIM.uarm, 0);
      mk('hand' + L, 'fArm' + L, 0, -DIM.farm, 0);
      mk('thigh' + L, 'pelvis', s * DIM.hipW, -DIM.hipDrop, 0);
      mk('shin' + L, 'thigh' + L, 0, -DIM.thigh, 0);
      mk('foot' + L, 'shin' + L, 0, -DIM.shin, 0);
    }
    this.build(look);
  }

  build(look) {
    const n = this.n;
    const ref = !!look.ref;
    const skin = new T.MeshStandardMaterial({ color: look.skin, roughness: 0.58, metalness: 0.0 });
    const suit = ref
      ? new T.MeshStandardMaterial({ color: look.shirt || 0xf2f2f2, roughness: 0.8 })
      : new T.MeshPhysicalMaterial({ color: look.suit, roughness: 0.5, metalness: 0.0, sheen: 0.5, sheenRoughness: 0.6, sheenColor: shade(look.suit, 1.3) });
    const trim = new T.MeshStandardMaterial({ color: look.trim || 0xffffff, roughness: 0.5 });
    const pants = ref ? new T.MeshStandardMaterial({ color: look.pantsC || 0x1b1d24, roughness: 0.75 }) : suit;
    const shoe = new T.MeshStandardMaterial({ color: ref ? 0x111111 : (look.shoe || look.suit), roughness: 0.45, metalness: 0.05 });
    const sole = new T.MeshStandardMaterial({ color: 0xf1f1f1, roughness: 0.7 });
    const hair = new T.MeshStandardMaterial({ color: look.hair || 0x1a120c, roughness: 0.9 });
    const eye = new T.MeshStandardMaterial({ color: 0x101010, roughness: 0.3 });
    this.mats = { skin, suit, trim, shoe, hair };
    const B = look.build || 1; // musculatura

    const ell = (mat, sx, sy, sz, x, y, z, parent, geo) => {
      const m = new T.Mesh(geo || SPH, mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      n[parent].add(m);
      return m;
    };
    const limb = (mat, len, r0, r1, bulge, peak, parent, y0) => {
      const m = new T.Mesh(limbGeo(len, r0, r1, bulge, peak), mat);
      m.position.y = y0 || 0;
      m.castShadow = true;
      m.receiveShadow = true;
      n[parent].add(m);
      return m;
    };

    // Pelvis y tronco
    ell(pants, 0.16, 0.13, 0.12, 0, -0.01, 0, 'pelvis');
    ell(pants, 0.08, 0.085, 0.08, 0.068, -0.06, -0.045, 'pelvis');
    ell(pants, 0.08, 0.085, 0.08, -0.068, -0.06, -0.045, 'pelvis');
    ell(suit, 0.15 * B, 0.17, 0.112, 0, 0.07, 0.004, 'spine');
    ell(suit, 0.17 * B, 0.12, 0.112, 0, 0.0, 0, 'chest');
    ell(suit, 0.188 * B, 0.165, 0.122, 0, 0.1, 0, 'chest');
    ell(suit, 0.2 * B, 0.11, 0.1, 0, 0.07, -0.012, 'chest');
    ell(ref ? suit : skin, 0.158 * B, 0.07, 0.108, 0, 0.2, 0.014, 'chest');
    ell(ref ? suit : skin, 0.12 * B, 0.062, 0.075, 0, 0.245, -0.028, 'chest');
    for (let s = 1; s >= -1; s -= 2) {
      ell(ref ? suit : skin, 0.072 * B, 0.078, 0.072, s * 0.183, 0.178, 0, 'chest');
      if (!ref) ell(suit, 0.03, 0.02, 0.105, s * 0.098, 0.252, 0, 'chest');
    }
    if (!ref) { // franja lateral de la malla
      ell(trim, 0.012, 0.15, 0.06, 0.183, 0.09, 0, 'chest');
      ell(trim, 0.012, 0.15, 0.06, -0.183, 0.09, 0, 'chest');
    } else if (look.stripe) { // bandas reflectivas (paramédicos)
      const st = new T.MeshStandardMaterial({ color: look.stripe, roughness: 0.35, emissive: look.stripe, emissiveIntensity: 0.15 });
      ell(st, 0.19 * B, 0.022, 0.125, 0, 0.02, 0, 'chest');
      ell(st, 0.07, 0.03, 0.07, 0, -0.03, 0, 'uArmL'); ell(st, 0.07, 0.03, 0.07, 0, -0.03, 0, 'uArmR');
      ell(st, 0.064, 0.02, 0.064, 0, -0.3, 0, 'shinL'); ell(st, 0.064, 0.02, 0.064, 0, -0.3, 0, 'shinR');
      const cr = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
      ell(cr, 0.008, 0.05, 0.016, 0, -0.06, 0, 'uArmL'); ell(cr, 0.008, 0.016, 0.05, 0, -0.06, 0, 'uArmL');
    } else if (look.cuffs !== false) {
      // puños rojo / azul del árbitro
      const rc = new T.MeshStandardMaterial({ color: 0xd7263d, roughness: 0.6 });
      const bc = new T.MeshStandardMaterial({ color: 0x1f5fd6, roughness: 0.6 });
      ell(rc, 0.04, 0.035, 0.04, 0, -0.245, 0, 'fArmL');
      ell(bc, 0.04, 0.035, 0.04, 0, -0.245, 0, 'fArmR');
    }

    // Cuello y cabeza
    const neck = new T.Mesh(new T.CylinderGeometry(0.056, 0.064, 0.13, 16), skin);
    neck.position.y = 0.035; neck.castShadow = true; n.neck.add(neck);
    ell(skin, 0.092, 0.112, 0.102, 0, 0.1, 0.012, 'head');
    ell(skin, 0.074, 0.05, 0.08, 0, 0.045, 0.032, 'head');
    ell(hair, 0.097, 0.118, 0.108, 0, 0.104, 0.004, 'head', HAIR);
    for (let s = 1; s >= -1; s -= 2) {
      ell(skin, 0.02, 0.032, 0.016, s * 0.092, 0.09, -0.002, 'head');
      ell(eye, 0.012, 0.011, 0.008, s * 0.032, 0.112, 0.097, 'head');
      ell(hair, 0.024, 0.006, 0.01, s * 0.033, 0.13, 0.098, 'head');
    }
    ell(skin, 0.015, 0.026, 0.02, 0, 0.088, 0.11, 'head');

    // Brazos
    for (let s = 1; s >= -1; s -= 2) {
      const L = s > 0 ? 'L' : 'R';
      limb(ref ? suit : skin, DIM.uarm, 0.058 * B, 0.043, 0.012 * B, 0.45, 'uArm' + L);
      limb(skin, DIM.farm, 0.046, 0.031, 0.009 * B, 0.3, 'fArm' + L);
      ell(skin, 0.036, 0.055, 0.026, 0, -0.045, 0.006, 'hand' + L);
      ell(skin, 0.013, 0.03, 0.013, s * 0.03, -0.03, 0.02, 'hand' + L);
      // Piernas
      limb(skin, DIM.thigh, 0.086 * B, 0.054, 0.008 * B, 0.3, 'thigh' + L);
      limb(pants, ref ? DIM.thigh - 0.02 : 0.17, 0.093 * B, ref ? 0.062 : 0.084 * B, 0, 0.5, 'thigh' + L, 0.01);
      limb(ref ? pants : skin, DIM.shin, 0.056, 0.036, 0.013 * B, 0.25, 'shin' + L);
      if (!ref) limb(shoe, 0.2, 0.05, 0.046, 0, 0.5, 'shin' + L, -0.235);
      ell(shoe, 0.049, 0.045, 0.122, 0, -0.028, 0.045, 'foot' + L);
      ell(sole, 0.052, 0.014, 0.126, 0, -0.066, 0.045, 'foot' + L);
      if (!ref) ell(trim, 0.03, 0.012, 0.05, 0, 0.006, 0.07, 'foot' + L);
    }
  }

  apply(res) {
    for (let i = 0; i < JOINTS.length; i++) this.n[JOINTS[i]].quaternion.copy(res.q[JOINTS[i]]);
  }
}
G.Rig = Rig;
})();
