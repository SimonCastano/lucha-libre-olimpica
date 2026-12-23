/* Técnicas a dos cuerpos: fotogramas clave del atacante (a) y del defensor (d) en un marco local.
   Cada cuerpo: [x, y, z, guiñada, cabeceo, alabeo, giro-propio, pose]. Ángulos en grados.
   Marco: atacante en el origen mirando a +Z. */
(function () {
'use strict';
const G = window.G;

// Configuraciones estándar
G.STD = {
  ground: { d: [0, 0.52, 0, 0, 0, 0, 0, 'allFours'], a: [0.3, 0.52, -0.32, -10, 0, 0, 0, 'topRide'] },
  pin: { d: [0, 0.14, 0, 180, -90, 0, 0, 'onBack'], a: [0.36, 0.31, 0.3, -90, 72, 0, 0, 'pinTop'] },
  scramble: { a: [0, 0.42, 0, 0, 0, 0, 0, 'sprawl'], d: [0, 0.47, 0.8, 180, 0, 0, 0, 'kneelDown'] },
  contact: { a: [0, 0.5, 0, 0, 0, 0, 0, 'penetrate'], d: [0, 0.84, 0.56, 180, 0, 0, 0, 'dlCaught'] }
};

const M = (G.MOVES = {});

M.doubleLeg = {
  label: 'Derribo a doble pierna', pts: 2, dur: 1.3,
  end: { type: 'ground', top: 'a', at: [0, 1.45], yaw: 0 },
  kf: [
    { t: 0, a: [0, 0.5, 0, 0, 0, 0, 0, 'penetrate'], d: [0, 0.84, 0.55, 180, 0, 0, 0, 'dlCaught'], ev: 'grip' },
    { t: 0.18, a: [0, 0.55, 0.18, 0, 0, 0, 0, 'dlGrab'], d: [0, 0.86, 0.6, 180, -6, 0, 0, 'dlCaught'], ev: 'gruntA' },
    { t: 0.42, a: [0, 0.74, 0.3, 0, 8, 0, 0, 'dlLift'], d: [0, 1.12, 0.62, 180, -22, 0, 0, 'lifted'] },
    { t: 0.62, a: [0, 0.62, 0.62, 0, 10, 0, 0, 'drive'], d: [0, 0.75, 1.05, 180, -60, 0, 0, 'falling'], ev: 'whoosh' },
    { t: 0.78, a: [0, 0.45, 0.95, 0, 45, 0, 0, 'diveTop'], d: [0, 0.17, 1.4, 180, -90, 0, 0, 'onBack'], ev: 'slam' },
    { t: 0.9, a: [0.15, 0.5, 1.02, 0, 35, 0, 0, 'topRide'], d: [0, 0.17, 1.45, 180, -90, 0, 90, 'onBack'] },
    { t: 1, a: [0.3, 0.52, 1.12, -10, 0, 0, 0, 'topRide'], d: [0, 0.18, 1.45, 180, -90, 0, 180, 'flat'] }
  ]
};

M.singleLeg = {
  label: 'Derribo a pierna simple', pts: 2, dur: 1.3,
  end: { type: 'ground', top: 'a', at: [0.5, 1.1], yaw: 25 },
  kf: [
    { t: 0, a: [0, 0.5, 0, 0, 0, 0, 0, 'penetrate'], d: [0, 0.84, 0.55, 180, 0, 0, 0, 'dlCaught'], ev: 'grip' },
    { t: 0.2, a: [0, 0.78, 0.2, 0, 0, 0, 0, 'slHold'], d: [0.02, 0.88, 0.62, 180, -4, 0, 0, 'slHop'], ev: 'gruntA' },
    { t: 0.45, a: [0.12, 0.76, 0.28, 30, 0, 0, 0, 'slHold'], d: [0.2, 0.86, 0.62, 205, -8, 0, 0, 'slHop'] },
    { t: 0.62, a: [0.22, 0.58, 0.5, 35, 10, 0, 0, 'drive'], d: [0.42, 0.6, 0.85, 205, -55, 10, 0, 'falling'], ev: 'whoosh' },
    { t: 0.78, a: [0.35, 0.45, 0.72, 30, 45, 0, 0, 'diveTop'], d: [0.5, 0.17, 1.05, 205, -90, 0, 0, 'onBack'], ev: 'slam' },
    { t: 1, a: [0.64, 0.52, 0.68, 15, 0, 0, 0, 'topRide'], d: [0.5, 0.18, 1.1, 205, -90, 0, 180, 'flat'] }
  ]
};

// Pierna por fuera (outside single): se entra por el lado; espejo de la pierna simple
M.outsideSingle = (function () {
  const m = s => [-s[0], s[1], s[2], -s[3], s[4], -s[5], -s[6], s[7]];
  return {
    label: 'Pierna por fuera', pts: 2, dur: 1.35,
    end: { type: 'ground', top: 'a', at: [-0.5, 1.1], yaw: -25 },
    kf: M.singleLeg.kf.map(k => Object.assign({}, k, { a: m(k.a), d: m(k.d) }))
  };
})();

M.goBehind = {
  label: 'Pasada a la espalda', pts: 2, dur: 0.95,
  end: { type: 'ground', top: 'a', at: [0, 0.8], yaw: 180 },
  kf: [
    { t: 0, a: [0, 0.42, 0, 0, 0, 0, 0, 'sprawl'], d: [0, 0.47, 0.8, 180, 0, 0, 0, 'kneelDown'] },
    { t: 0.3, a: [-0.45, 0.45, 0.38, 50, 0, 0, 0, 'spin'], d: [0, 0.47, 0.8, 180, 0, 0, 0, 'kneelDown'], ev: 'grip' },
    { t: 0.62, a: [-0.62, 0.48, 1.0, 110, 0, 0, 0, 'spin'], d: [0, 0.5, 0.8, 180, 0, 0, 0, 'allFours'], ev: 'gruntA' },
    { t: 1, a: [-0.3, 0.52, 1.12, 170, 0, 0, 0, 'topRide'], d: [0, 0.52, 0.8, 180, 0, 0, 0, 'allFours'] }
  ]
};

M.armThrow = {
  label: 'Lanzamiento de brazo', pts: 4, dur: 1.65, slow: [0.42, 0.62], big: true,
  end: { type: 'pin', top: 'a', at: [0.05, -0.62], yaw: 0 },
  kf: [
    { t: 0, a: [0, 0.82, 0, 0, 0, 0, 0, 'clinch1'], d: [0, 0.82, 0.62, 180, 0, 0, 0, 'clinch1'] },
    { t: 0.16, a: [0.05, 0.74, 0.25, 90, 0, 0, 0, 'turnIn'], d: [0, 0.85, 0.66, 180, 8, 0, 0, 'grabbedArm'], ev: 'grip' },
    { t: 0.32, a: [0.02, 0.62, 0.38, 175, 8, 0, 0, 'armLoad'], d: [0, 0.92, 0.72, 180, 28, 0, 0, 'overBack'], ev: 'gruntA' },
    { t: 0.5, a: [0, 0.47, 0.36, 180, 22, 0, 0, 'armDrop'], d: [0.04, 1.32, 0.42, 180, 110, 0, 0, 'flying'], ev: 'whoosh' },
    { t: 0.66, a: [0, 0.45, 0.32, 180, 32, 0, 0, 'armDrop'], d: [0.05, 0.95, -0.15, 180, 200, 0, 0, 'flying'] },
    { t: 0.78, a: [0, 0.46, 0.3, 180, 25, 0, 0, 'armDrop'], d: [0.05, 0.17, -0.6, 180, 270, 0, 0, 'onBack'], ev: 'slamBig' },
    { t: 1, a: [0.41, 0.31, -0.32, 270, 72, 0, 0, 'pinTop'], d: [0.05, 0.15, -0.62, 180, 270, 0, 0, 'onBack'] }
  ]
};

M.hipToss = {
  label: 'Lanzamiento de cadera', pts: 4, dur: 1.6, slow: [0.42, 0.62], big: true,
  end: { type: 'pin', top: 'a', at: [-0.35, -0.57], yaw: 20 },
  kf: [
    { t: 0, a: [0, 0.82, 0, 0, 0, 0, 0, 'clinch2'], d: [0, 0.82, 0.62, 180, 0, 0, 0, 'clinch2'] },
    { t: 0.16, a: [-0.05, 0.72, 0.3, -100, 0, 0, 0, 'hipIn'], d: [0, 0.85, 0.64, 180, 10, 0, 0, 'grabbedArm'], ev: 'grip' },
    { t: 0.34, a: [-0.08, 0.66, 0.42, -170, 12, 0, 0, 'hipLoad'], d: [0.02, 0.98, 0.62, 180, 30, -10, 0, 'overHip'], ev: 'gruntA' },
    { t: 0.52, a: [-0.08, 0.6, 0.4, -175, 24, -10, 0, 'hipThrow'], d: [-0.15, 1.25, 0.35, 190, 110, -35, 0, 'flying'], ev: 'whoosh' },
    { t: 0.68, a: [-0.08, 0.56, 0.36, -175, 28, -10, 0, 'hipThrow'], d: [-0.3, 0.85, -0.15, 200, 200, -25, 0, 'flying'] },
    { t: 0.8, a: [-0.05, 0.55, 0.3, -175, 22, 0, 0, 'hipThrow'], d: [-0.35, 0.17, -0.55, 200, 270, 0, 0, 'onBack'], ev: 'slamBig' },
    { t: 1, a: [0.08, 0.31, -0.43, -70, 72, 0, 0, 'pinTop'], d: [-0.35, 0.15, -0.57, 200, 270, 0, 0, 'onBack'] }
  ]
};

M.suplex = {
  label: 'Suplex de gran amplitud', pts: 5, dur: 1.9, slow: [0.4, 0.66], big: true,
  end: { type: 'pin', top: 'a', at: [0, -1.1], yaw: 0 },
  kf: [
    { t: 0, a: [0, 0.82, 0, 0, 0, 0, 0, 'clinch3'], d: [0, 0.84, 0.55, 180, 0, 0, 0, 'bodyLocked'] },
    { t: 0.15, a: [0, 0.66, 0.1, 0, -4, 0, 0, 'suplexDip'], d: [0, 0.84, 0.48, 180, 6, 0, 0, 'bodyLocked'], ev: 'grip' },
    { t: 0.32, a: [0, 0.88, 0.05, 0, -18, 0, 0, 'suplexLift'], d: [0, 1.22, 0.3, 180, -8, 0, 0, 'lifted'], ev: 'gruntA' },
    { t: 0.5, a: [0, 0.78, -0.05, 0, -60, 0, 0, 'suplexArch'], d: [0, 1.6, -0.12, 180, 85, 0, 0, 'flying'], ev: 'whoosh' },
    { t: 0.64, a: [0, 0.5, -0.15, 0, -95, 0, 0, 'archBridge'], d: [0, 1.15, -0.72, 180, 175, 0, 0, 'flying'] },
    { t: 0.76, a: [0, 0.32, -0.25, 0, -98, 0, 0, 'archBridge'], d: [0, 0.17, -1.1, 180, 270, 0, 0, 'onBack'], ev: 'slamHuge' },
    { t: 0.88, a: [0.25, 0.3, -0.55, 0, -90, 0, -90, 'onBack'], d: [0, 0.15, -1.1, 180, 270, 0, 0, 'onBack'] },
    { t: 1, a: [0.36, 0.31, -0.8, -90, 72, 0, 0, 'pinTop'], d: [0, 0.15, -1.1, 180, 270, 0, 0, 'onBack'] }
  ]
};

// Rodada abrazado: los dos cuerpos giran juntos alrededor del eje de la columna del de abajo.
// s = -1 rueda hacia -x (el de arriba está a la derecha), s = +1 hacia +x (el de arriba se cruza antes).
function gutRoll(s) {
  const D2 = Math.PI / 180;
  const steps = [[0.18, 0], [0.32, 50], [0.45, 120], [0.58, 180], [0.7, 250], [0.82, 320], [0.92, 360]];
  const ox = -s * 0.26, oy = 0.08, oz = -0.24;
  const kf = [{ t: 0, a: [0.3, 0.52, -0.32, -10, 0, 0, 0, 'topRide'], d: [0, 0.52, 0, 0, 0, 0, 0, 'allFours'] }];
  for (const [t, th] of steps) {
    const P = -s * th, r = P * D2;
    const cx = s * 0.75 * th / 360;
    const cy = 0.52 - 0.22 * Math.min(1, 1.7 * Math.sin(th * D2 / 2));
    const ax = cx + ox * Math.cos(r) - oy * Math.sin(r), ay = cy + ox * Math.sin(r) + oy * Math.cos(r);
    const lock = s < 0 ? 'gutLock' : 'gutLockL';
    const k = {
      t,
      a: [ax, Math.max(0.3, ay + (th > 0 && th < 360 ? 0 : 0.03)), oz, -10, 0, P, 0, th === 360 ? 'topRide' : lock],
      d: [cx, Math.max(0.3, cy), 0, 0, 0, P, 0, th === 0 || th === 360 ? 'allFours' : 'tuck']
    };
    if (th === 0) k.ev = 'grip'; else if (th === 50) k.ev = 'gruntA'; else if (th === 180) k.ev = 'slam';
    kf.push(k);
  }
  const ex = s * 0.75;
  kf.push({ t: 1, a: [ex + 0.3, 0.52, -0.32, -10, 0, -s * 360, 0, 'topRide'], d: [ex, 0.52, 0, 0, 0, -s * 360, 0, 'allFours'] });
  return { label: 'Giro de cintura', pts: 2, dur: 1.55, ground: true, end: { type: 'ground', top: 'a', at: [ex, 0], yaw: 0 }, kf };
}
M.gutWrench = gutRoll(-1);
M.gutWrenchR = gutRoll(1);

// Cocodrilo (corbata): desde el front headlock tras un sprawl, agarrando cabeza y brazo,
// los dos ruedan juntos; el de abajo expone la espalda (+2) y el de arriba termina detrás.
// Marco: el de arriba en el origen mirando a +Z, el de abajo delante mirando hacia él.
function crocRoll(s) {
  const D2 = Math.PI / 180;
  const kf = [
    { t: 0, a: [0, 0.42, 0, 0, 0, 0, 0, 'sprawl'], d: [0, 0.47, 0.8, 180, 0, 0, 0, 'kneelDown'] },
    { t: 0.16, a: [0, 0.42, 0.2, 0, 0, 0, 0, 'frontLock'], d: [0, 0.47, 0.74, 180, 0, 0, 0, 'kneelDown'], ev: 'grip' }
  ];
  const steps = [[0.3, 60], [0.42, 120], [0.54, 180], [0.66, 250], [0.76, 320], [0.84, 360]];
  for (const [t, th] of steps) {
    const P = -s * th, r = P * D2;
    const cx = s * 0.6 * th / 360;
    const cy = 0.45 - 0.13 * Math.min(1, 1.7 * Math.sin(th * D2 / 2));
    const k = {
      t,
      a: [cx - 0.1 * Math.sin(r), Math.max(0.3, cy + 0.1 * Math.cos(r)), 0.24, 0, 0, P, 0, th === 360 ? 'frontLock' : 'croc'],
      d: [cx + 0.02 * Math.sin(r), Math.max(0.3, cy - 0.02 * Math.cos(r)), 0.74, 180, 0, -P, 0, th === 360 ? 'allFours' : 'tuck']
    };
    if (th === 60) k.ev = 'gruntA'; else if (th === 180) k.ev = 'slam';
    kf.push(k);
  }
  const bx = s * 0.6, R = -s * 360;
  kf.push({ t: 0.92, a: [bx - 0.62, 0.5, 0.74, 90, 0, R, 0, 'spin'], d: [bx, 0.52, 0.74, 180, 0, -R, 0, 'allFours'], ev: 'grip' });
  kf.push({ t: 1, a: [bx - 0.3, 0.52, 0.74 + 0.32, 170, 0, R, 0, 'topRide'], d: [bx, 0.52, 0.74, 180, 0, -R, 0, 'allFours'] });
  return { label: 'Cocodrilo', pts: 2, dur: 1.7, ground: true, slow: [0.4, 0.6], end: { type: 'ground', top: 'a', at: [bx, 0.74], yaw: 180 }, kf };
}
M.cocodrilo = crocRoll(-1);
M.cocodriloR = crocRoll(1);

M.legLace = {
  label: 'Barrida de tobillos', pts: 2, dur: 1.5, ground: true,
  end: { type: 'ground', top: 'a', at: [0.75, 0], yaw: 0 },
  kf: [
    { t: 0, a: [0.3, 0.52, -0.32, -10, 0, 0, 0, 'topRide'], d: [0, 0.52, 0, 0, 0, 0, 0, 'allFours'] },
    { t: 0.22, a: [0.05, 0.5, -0.62, 0, 0, 0, 0, 'laceSet'], d: [0, 0.5, 0, 0, 0, 0, 0, 'allFours'], ev: 'grip' },
    { t: 0.45, a: [0.15, 0.36, -0.62, 0, 0, -90, 0, 'tuck'], d: [0.15, 0.36, 0, 0, 0, -90, 0, 'tuck'], ev: 'gruntA' },
    { t: 0.62, a: [0.32, 0.3, -0.62, 0, 0, -180, 0, 'tuck'], d: [0.35, 0.3, 0, 0, 0, -180, 0, 'tuck'] },
    { t: 0.8, a: [0.52, 0.32, -0.6, 0, 0, -290, 0, 'tuck'], d: [0.55, 0.32, 0, 0, 0, -290, 0, 'tuck'], ev: 'slam' },
    { t: 1, a: [1.05, 0.52, -0.32, -10, 0, -360, 0, 'topRide'], d: [0.75, 0.52, 0, 0, 0, -360, 0, 'allFours'] }
  ]
};

M.halfNelson = {
  label: 'Media nelson', pts: 2, dur: 1.25, ground: true,
  end: { type: 'pin', top: 'a', at: [-0.3, 0.05], yaw: 0 },
  kf: [
    { t: 0, a: [0.3, 0.52, -0.32, -10, 0, 0, 0, 'topRide'], d: [0, 0.52, 0, 0, 0, 0, 0, 'allFours'] },
    { t: 0.25, a: [0.3, 0.55, -0.12, -25, 8, 0, 0, 'nelson'], d: [0, 0.48, 0, 0, 10, 0, 0, 'allFours'], ev: 'grip' },
    { t: 0.5, a: [0.28, 0.55, 0.0, -40, 15, 0, 0, 'nelson'], d: [-0.05, 0.45, 0, 0, 5, 45, 0, 'allFours'], ev: 'gruntA' },
    { t: 0.75, a: [0.3, 0.45, 0.15, -70, 40, 0, 0, 'pinTop'], d: [-0.22, 0.32, 0.05, 0, 0, 135, 0, 'tuck'] },
    { t: 1, a: [0.06, 0.31, 0.35, -90, 72, 0, 0, 'pinTop'], d: [-0.3, 0.2, 0.05, 0, 0, 180, 0, 'tuck'], ev: 'slam' }
  ]
};

M.switchRev = {
  label: 'Reversión', pts: 1, dur: 1.0, ground: true,
  end: { type: 'ground', top: 'a', at: [0.25, -0.25], yaw: 0 },
  kf: [
    { t: 0, a: [0, 0.52, 0, 0, 0, 0, 0, 'allFours'], d: [0.3, 0.52, -0.32, -10, 0, 0, 0, 'topRide'] },
    { t: 0.3, a: [0.1, 0.42, -0.05, 40, 0, 0, 0, 'sitOut'], d: [0.3, 0.5, -0.25, -10, 0, 0, 0, 'topRide'], ev: 'gruntA' },
    { t: 0.6, a: [0.45, 0.5, -0.45, 120, 0, 0, 0, 'gutLock'], d: [0.25, 0.5, -0.25, 0, 0, 0, 0, 'allFours'], ev: 'grip' },
    { t: 1, a: [0.55, 0.52, -0.57, 350, 0, 0, 0, 'topRide'], d: [0.25, 0.52, -0.25, 0, 0, 0, 0, 'allFours'] }
  ]
};

M.throwCounter = {
  label: 'Contraataque', pts: 2, dur: 1.1, scorer: 'd',
  end: { type: 'ground', top: 'd', at: [0.03, 0.25], yaw: 180 },
  kf: [
    { t: 0, a: [0, 0.82, 0, 0, 0, 0, 0, 'clinch1'], d: [0, 0.82, 0.62, 180, 0, 0, 0, 'clinch1'] },
    { t: 0.25, a: [0.03, 0.72, 0.28, 120, 0, 0, 0, 'turnIn'], d: [0, 0.8, 0.75, 180, 0, 0, 0, 'block'], ev: 'grip' },
    { t: 0.5, a: [0.03, 0.5, 0.3, 175, 20, 0, 0, 'armDrop'], d: [0, 0.62, 0.85, 180, 0, 0, 0, 'block'], ev: 'gruntD' },
    { t: 0.72, a: [0.03, 0.5, 0.25, 180, 0, 0, 0, 'allFours'], d: [0, 0.45, 0.75, 180, 0, 0, 0, 'sprawl'], ev: 'slam' },
    { t: 1, a: [0.03, 0.52, 0.25, 180, 0, 0, 0, 'allFours'], d: [-0.27, 0.52, 0.57, 170, 0, 0, 0, 'topRide'] }
  ]
};

// Contra del lanzamiento de cadera: el rival da la espalda y se le hace un suplex por detrás.
// Aquí el atacante (a) es quien contraataca, con el rival de espaldas delante.
M.backSuplex = {
  label: 'Suplex de espaldas', pts: 4, dur: 1.85, slow: [0.38, 0.66], big: true,
  end: { type: 'pin', top: 'a', at: [0, -1.1], yaw: 0 },
  kf: [
    { t: 0, a: [0, 0.82, 0, 0, 0, 0, 0, 'clinch2'], d: [0, 0.74, 0.4, 180, 0, 0, 180, 'hipIn'], ev: 'grip' },
    { t: 0.15, a: [0, 0.66, 0.08, 0, -4, 0, 0, 'suplexDip'], d: [0, 0.84, 0.4, 180, 6, 0, 180, 'lifted'], ev: 'gruntA' },
    { t: 0.32, a: [0, 0.88, 0.05, 0, -18, 0, 0, 'suplexLift'], d: [0, 1.22, 0.3, 180, -8, 0, 180, 'lifted'] },
    { t: 0.5, a: [0, 0.78, -0.05, 0, -60, 0, 0, 'suplexArch'], d: [0, 1.6, -0.12, 180, 85, 0, 230, 'flying'], ev: 'whoosh' },
    { t: 0.64, a: [0, 0.5, -0.15, 0, -95, 0, 0, 'archBridge'], d: [0, 1.15, -0.72, 180, 175, 0, 300, 'flying'] },
    { t: 0.76, a: [0, 0.32, -0.25, 0, -98, 0, 0, 'archBridge'], d: [0, 0.17, -1.1, 180, 270, 0, 360, 'onBack'], ev: 'slamHuge' },
    { t: 0.88, a: [0.25, 0.3, -0.55, 0, -90, 0, -90, 'onBack'], d: [0, 0.15, -1.1, 180, 270, 0, 360, 'onBack'] },
    { t: 1, a: [0.36, 0.31, -0.8, -90, 72, 0, 0, 'pinTop'], d: [0, 0.15, -1.1, 180, 270, 0, 360, 'onBack'] }
  ]
};

// Contra del derribo: uchimata. El atacante (a) es quien defendía el derribo; el rival llega agachado.
M.uchimata = {
  label: 'Uchimata', pts: 4, dur: 1.55, slow: [0.4, 0.62], big: true,
  end: { type: 'pin', top: 'a', at: [-0.35, -0.57], yaw: 20 },
  kf: [
    { t: 0, a: [0, 0.84, 0, 0, 0, 0, 0, 'dlCaught'], d: [0, 0.5, 0.56, 180, 0, 0, 0, 'penetrate'], ev: 'grip' },
    { t: 0.14, a: [-0.05, 0.74, 0.25, -100, 0, 0, 0, 'hipIn'], d: [0, 0.62, 0.55, 180, 15, 0, 0, 'overHip'], ev: 'gruntA' },
    { t: 0.32, a: [-0.08, 0.66, 0.38, -170, 12, 0, 0, 'hipLoad'], d: [0.02, 1.0, 0.55, 180, 40, -10, 0, 'overHip'] },
    { t: 0.5, a: [-0.08, 0.6, 0.4, -175, 24, -10, 0, 'hipThrow'], d: [-0.15, 1.25, 0.35, 190, 110, -35, 0, 'flying'], ev: 'whoosh' },
    { t: 0.68, a: [-0.08, 0.56, 0.36, -175, 28, -10, 0, 'hipThrow'], d: [-0.3, 0.85, -0.15, 200, 200, -25, 0, 'flying'] },
    { t: 0.8, a: [-0.05, 0.55, 0.3, -175, 22, 0, 0, 'hipThrow'], d: [-0.35, 0.17, -0.55, 200, 270, 0, 0, 'onBack'], ev: 'slamBig' },
    { t: 1, a: [0.08, 0.31, -0.43, -70, 72, 0, 0, 'pinTop'], d: [-0.35, 0.15, -0.57, 200, 270, 0, 0, 'onBack'] }
  ]
};

// Normaliza: resuelve poses en resultados cacheados
for (const k in M) {
  M[k].key = k;
  for (const f of M[k].kf) { f.aRes = null; f.dRes = null; }
}

function ease(x) { return x * x * (3 - 2 * x); }

// Muestra una técnica en u (0..1). Devuelve transformaciones locales y pose mezclada de cada cuerpo.
G.sampleMove = function (def, u, out) {
  const kf = def.kf;
  let i = 0;
  while (i < kf.length - 2 && u > kf[i + 1].t) i++;
  const k0 = kf[i], k1 = kf[i + 1];
  const e = ease(THREE.MathUtils.clamp((u - k0.t) / Math.max(1e-4, k1.t - k0.t), 0, 1));
  out = out || { a: { p: new THREE.Vector3(), r: [0, 0, 0, 0], pose: null }, d: { p: new THREE.Vector3(), r: [0, 0, 0, 0], pose: null } };
  for (const w of ['a', 'd']) {
    const A = k0[w], B = k1[w];
    out[w].p.set(A[0] + (B[0] - A[0]) * e, A[1] + (B[1] - A[1]) * e, A[2] + (B[2] - A[2]) * e);
    for (let j = 0; j < 4; j++) out[w].r[j] = A[3 + j] + (B[3 + j] - A[3 + j]) * e;
    out[w].pose = G.blendPose(G.poseRes(A[7]), G.poseRes(B[7]), e, out[w].pose || undefined);
  }
  out.seg = i;
  return out;
};
})();
