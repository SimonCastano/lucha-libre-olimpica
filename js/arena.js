/* Escena: renderizador, luces, colchoneta reglamentaria, público, cámara y partículas */
(function () {
'use strict';
const G = window.G;
const T = THREE;

G.initScene = function (canvas, quality) {
  const hi = quality !== 'low';
  if (T.ColorManagement) T.ColorManagement.legacyMode = false;
  const renderer = new T.WebGLRenderer({ canvas, antialias: hi, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hi ? 2 : 1));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = hi ? T.PCFSoftShadowMap : T.PCFShadowMap;
  G.renderer = renderer;

  const scene = new T.Scene();
  scene.background = new T.Color(0x05070d);
  scene.fog = new T.Fog(0x05070d, 18, 46);
  G.scene = scene;

  const camera = new T.PerspectiveCamera(42, 1, 0.1, 120);
  G.camera = camera;

  // ---------- Luces ----------
  scene.add(new T.HemisphereLight(0x9db4ff, 0x2a2018, 0.55));
  const key = new T.SpotLight(0xfff3e0, 1.55, 40, Math.PI * 0.2, 0.7, 1.2);
  key.position.set(1.5, 15, 2.5);
  key.target.position.set(0, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.02;
  key.shadow.camera.near = 6; key.shadow.camera.far = 24;
  scene.add(key, key.target);
  const fill = new T.DirectionalLight(0xb9cdff, 0.55); fill.position.set(-8, 7, -6); scene.add(fill);
  const rim1 = new T.SpotLight(0x6fa2ff, 1.4, 30, Math.PI * 0.18, 0.6, 1.5); rim1.position.set(-9, 9, 7); rim1.target.position.set(0, 1, 0); scene.add(rim1, rim1.target);
  const rim2 = new T.SpotLight(0xffb36b, 1.2, 30, Math.PI * 0.18, 0.6, 1.5); rim2.position.set(9, 9, -7); rim2.target.position.set(0, 1, 0); scene.add(rim2, rim2.target);

  buildMat(scene, renderer);
  buildArena(scene, hi);
  buildParticles(scene);
  G.resize();
};

G.resize = function () {
  const w = window.innerWidth, h = window.innerHeight;
  G.renderer.setSize(w, h, false);
  G.camera.aspect = w / h;
  G.camera.fov = w / h < 1 ? 58 : 42;
  G.camera.updateProjectionMatrix();
};

/* ---------- Colchoneta (textura generada en canvas) ---------- */
function buildMat(scene, renderer) {
  const S = 2048, size = 12; // 12 m x 12 m
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d');
  const px = m => (m / size) * S; // metros -> píxeles
  const cx = S / 2;
  c.fillStyle = '#163a8f'; c.fillRect(0, 0, S, S);
  // esquinas roja y azul
  c.fillStyle = '#c4182d';
  c.beginPath(); c.moveTo(0, 0); c.lineTo(px(2.2), 0); c.lineTo(0, px(2.2)); c.fill();
  c.fillStyle = '#1e56cf';
  c.beginPath(); c.moveTo(S, S); c.lineTo(S - px(2.2), S); c.lineTo(S, S - px(2.2)); c.fill();
  // zona de pasividad naranja (radio 3.5 a 4.5) y área central amarilla
  c.fillStyle = '#e8622c'; c.beginPath(); c.arc(cx, cx, px(4.5), 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f2b929'; c.beginPath(); c.arc(cx, cx, px(3.5), 0, Math.PI * 2); c.fill();
  // borde del área
  c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = px(0.05);
  c.beginPath(); c.arc(cx, cx, px(4.5), 0, Math.PI * 2); c.stroke();
  // círculo central (1 m de diámetro), mitad roja mitad azul
  c.lineWidth = px(0.1);
  c.strokeStyle = '#c4182d'; c.beginPath(); c.arc(cx, cx, px(0.5), Math.PI * 0.5, Math.PI * 1.5); c.stroke();
  c.strokeStyle = '#1e56cf'; c.beginPath(); c.arc(cx, cx, px(0.5), -Math.PI * 0.5, Math.PI * 0.5); c.stroke();
  // rotulación
  c.fillStyle = 'rgba(255,255,255,.85)';
  c.font = `800 ${px(0.42)}px "Barlow Condensed", Arial Narrow, sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const txt = 'LUCHA OLÍMPICA · ESTILO LIBRE · ';
  for (let k = 0; k < 2; k++) {
    c.save(); c.translate(cx, cx); c.rotate(k ? Math.PI : 0);
    c.fillText('ESTILO LIBRE', 0, px(5.25));
    c.restore();
  }
  c.save(); c.translate(cx, cx); c.rotate(-Math.PI / 2); c.fillText('LUCHA OLÍMPICA', 0, px(5.25)); c.rotate(Math.PI); c.fillText('LUCHA OLÍMPICA', 0, px(5.25)); c.restore();
  void txt;
  // grano del vinilo
  const img = c.getImageData(0, 0, S, S), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  c.putImageData(img, 0, 0);
  const tex = new T.CanvasTexture(cv);
  tex.encoding = T.sRGBEncoding;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  // mapa de rugosidad con desgaste suave en el centro
  const rc = document.createElement('canvas'); rc.width = rc.height = 512;
  const r = rc.getContext('2d');
  r.fillStyle = '#8a8a8a'; r.fillRect(0, 0, 512, 512);
  const grd = r.createRadialGradient(256, 256, 10, 256, 256, 200);
  grd.addColorStop(0, '#5c5c5c'); grd.addColorStop(1, 'rgba(138,138,138,0)');
  r.fillStyle = grd; r.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2500; i++) { r.fillStyle = `rgba(${Math.random() < 0.5 ? 255 : 0},${Math.random() < 0.5 ? 255 : 0},0,0.05)`; r.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
  const rtex = new T.CanvasTexture(rc);
  const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.55, roughnessMap: rtex, metalness: 0.0 });
  // la colchoneta es una losa con canto
  const top = new T.Mesh(new T.PlaneGeometry(size, size), mat);
  top.rotation.x = -Math.PI / 2; top.position.y = 0.0; top.receiveShadow = true;
  scene.add(top);
  const edge = new T.Mesh(new T.BoxGeometry(size, 0.1, size), new T.MeshStandardMaterial({ color: 0x12306f, roughness: 0.7 }));
  edge.position.y = -0.051; edge.receiveShadow = true; scene.add(edge);
  // tarima
  const stage = new T.Mesh(new T.BoxGeometry(size + 1.6, 0.55, size + 1.6), new T.MeshStandardMaterial({ color: 0x0f1422, roughness: 0.85 }));
  stage.position.y = -0.38; stage.receiveShadow = true; scene.add(stage);
  const floor = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshStandardMaterial({ color: 0x0a0d16, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.65; floor.receiveShadow = true; scene.add(floor);
}

/* ---------- Arena: vallas LED, gradas, focos ---------- */
function buildArena(scene, hi) {
  // vallas LED con texto desplazable
  const lc = document.createElement('canvas'); lc.width = 2048; lc.height = 128;
  const l = lc.getContext('2d');
  const grad = l.createLinearGradient(0, 0, 2048, 0);
  grad.addColorStop(0, '#0b1c4a'); grad.addColorStop(0.5, '#151f3a'); grad.addColorStop(1, '#0b1c4a');
  l.fillStyle = grad; l.fillRect(0, 0, 2048, 128);
  l.font = '800 74px "Barlow Condensed", Arial Narrow, sans-serif'; l.textBaseline = 'middle';
  const words = ['ESTILO LIBRE', '★', 'CAMPEONATO DE LUCHA', '★', 'FREESTYLE', '★', 'ARENA CENTRAL', '★'];
  let x = 20;
  for (let rep = 0; rep < 3; rep++) for (const w of words) {
    l.fillStyle = w === '★' ? '#f2c230' : (rep % 2 ? '#ffffff' : '#9fc0ff');
    l.fillText(w, x, 66); x += l.measureText(w).width + 46;
    if (x > 2048) break;
  }
  const ltex = new T.CanvasTexture(lc); ltex.encoding = T.sRGBEncoding; ltex.wrapS = T.RepeatWrapping; ltex.repeat.set(2, 1);
  G.ledTex = ltex;
  const ledMat = new T.MeshBasicMaterial({ map: ltex, toneMapped: false });
  const ledGeo = new T.BoxGeometry(17, 0.9, 0.15);
  for (let i = 0; i < 4; i++) {
    const m = new T.Mesh(ledGeo, ledMat);
    const a = i * Math.PI / 2;
    m.position.set(Math.sin(a) * 9.2, -0.2, Math.cos(a) * 9.2);
    m.rotation.y = a + Math.PI;
    scene.add(m);
  }

  // Gradas y público (instanciado)
  const rows = hi ? 9 : 6, perRow = hi ? 46 : 30;
  const total = rows * perRow * 4;
  const bodyGeo = new T.CylinderGeometry(0.2, 0.25, 0.62, 7);
  const headGeo = new T.SphereGeometry(0.13, 8, 6);
  const bodyMat = new T.MeshLambertMaterial({ color: 0xffffff });
  const headMat = new T.MeshLambertMaterial({ color: 0xffffff });
  const bodies = new T.InstancedMesh(bodyGeo, bodyMat, total);
  const heads = new T.InstancedMesh(headGeo, headMat, total);
  const shirts = [0xd7263d, 0x1f5fd6, 0xf2f2f2, 0x222a3a, 0xf2c230, 0x3d8b4f, 0x7c3aed, 0xe76f51, 0x2b2d42, 0x8d99ae];
  const skins = [0xf1c27d, 0xc68642, 0x8d5524, 0xe0ac69, 0xffdbac, 0x5c3a21];
  const people = [];
  const col = new T.Color();
  const stepMat = new T.MeshStandardMaterial({ color: 0x141a2b, roughness: 0.9 });
  let idx = 0;
  for (let side = 0; side < 4; side++) {
    const a = side * Math.PI / 2;
    for (let r = 0; r < rows; r++) {
      const dist = 11 + r * 0.95, y = -0.3 + r * 0.55;
      const step = new T.Mesh(new T.BoxGeometry(23 + r * 1.9, 0.55, 0.95), stepMat);
      step.position.set(Math.sin(a) * dist, y - 0.32, Math.cos(a) * dist);
      step.rotation.y = a; step.receiveShadow = false; scene.add(step);
      for (let k = 0; k < perRow; k++) {
        if (Math.random() < 0.08) continue;
        const along = -11 - r * 0.9 + (k + 0.5) * ((22 + r * 1.8) / perRow) + (Math.random() - 0.5) * 0.15;
        const px = Math.sin(a) * dist + Math.cos(a) * along;
        const pz = Math.cos(a) * dist - Math.sin(a) * along;
        people.push({ x: px, z: pz, y: y + 0.31, ph: Math.random() * 6.28, sp: 4 + Math.random() * 4, hot: Math.random() });
        col.setHex(shirts[(Math.random() * shirts.length) | 0]); bodies.setColorAt(idx, col);
        col.setHex(skins[(Math.random() * skins.length) | 0]); heads.setColorAt(idx, col);
        idx++;
      }
    }
  }
  bodies.count = heads.count = idx;
  G.crowd = { bodies, heads, people, excite: 0, m: new T.Matrix4() };
  scene.add(bodies, heads);
  updateCrowd(0);

  // Focos del techo con conos de luz falsos
  const coneMat = new T.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0.045, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    const cone = new T.Mesh(new T.ConeGeometry(3.2, 14, 32, 1, true), coneMat);
    cone.position.set(Math.sin(a) * 2.2, 7, Math.cos(a) * 2.2);
    scene.add(cone);
    const lamp = new T.Mesh(new T.CylinderGeometry(0.35, 0.45, 0.4, 16), new T.MeshBasicMaterial({ color: 0xfff6e8 }));
    lamp.position.set(Math.sin(a) * 2.2, 14.2, Math.cos(a) * 2.2); scene.add(lamp);
  }
  buildOfficials(scene);
}

/* ---------- Mesa de jueces y paramédicos ---------- */
function buildOfficials(scene) {
  const FLOOR = -0.65;
  const box = (w, h, d, color, x, y, z, rough) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color, roughness: rough == null ? 0.6 : rough }));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  };
  // Personaje estático: se posa y se fusiona en una malla por material (pocas llamadas de dibujo)
  const person = (look, pose, x, z, yaw, glow) => {
    const r = new G.Rig(look); const res = G.poseRes(pose);
    r.apply(res); r.root.position.set(x, FLOOR + res.h, z); r.root.rotation.y = yaw;
    r.root.updateMatrixWorld(true);
    const groups = new Map();
    r.root.traverse(m => {
      if (!m.isMesh) return;
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      if (!groups.has(m.material)) groups.set(m.material, []);
      groups.get(m.material).push(g);
    });
    const out = new T.Group();
    for (const [mat, list] of groups) {
      let n = 0; for (const g of list) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
      let o = 0;
      for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; g.dispose(); }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
      if (glow) { mat.emissive = new T.Color(mat.color).multiplyScalar(glow); }
      const mesh = new T.Mesh(geo, mat); mesh.receiveShadow = true; out.add(mesh);
    }
    scene.add(out); return { root: out };
  };
  // Mesa oficial frente a la colchoneta
  const TZ = -7.75, TOP = FLOOR + 0.76;
  box(3.8, 0.05, 0.78, 0x20283c, 0, TOP - 0.025, TZ - 0.05, 0.4);
  const fc = document.createElement('canvas'); fc.width = 1024; fc.height = 192;
  const f = fc.getContext('2d');
  const g = f.createLinearGradient(0, 0, 1024, 0); g.addColorStop(0, '#0d2a6b'); g.addColorStop(0.5, '#173c8f'); g.addColorStop(1, '#0d2a6b');
  f.fillStyle = g; f.fillRect(0, 0, 1024, 192);
  f.fillStyle = '#f2c230'; f.fillRect(0, 170, 1024, 22);
  f.font = '800 92px "Barlow Condensed", Arial Narrow, sans-serif'; f.textAlign = 'center'; f.textBaseline = 'middle';
  f.fillStyle = '#ffffff'; f.fillText('MESA OFICIAL · JUECES', 512, 88);
  const ftex = new T.CanvasTexture(fc); ftex.encoding = T.sRGBEncoding;
  const front = new T.Mesh(new T.PlaneGeometry(3.8, 0.71), new T.MeshStandardMaterial({ map: ftex, roughness: 0.7 }));
  front.position.set(0, FLOOR + 0.36, TZ + 0.34); front.receiveShadow = true; scene.add(front);
  box(3.8, 0.71, 0.03, 0x0d1730, 0, FLOOR + 0.36, TZ + 0.325);
  for (const sx of [-1.87, 1.87]) box(0.05, 0.71, 0.7, 0x0d1730, sx, FLOOR + 0.36, TZ - 0.05);
  // Jueces sentados (el del centro es el jefe de mesa)
  const judges = [
    { x: -1.15, look: { ref: true, cuffs: false, shirt: 0x1c2740, pantsC: 0x141824, skin: 0xd9a27a, hair: 0x2b2b2b }, pose: 'judgeWrite' },
    { x: 0, look: { ref: true, cuffs: false, shirt: 0x272c36, pantsC: 0x141824, skin: 0xc68e64, hair: 0x9a9a9a }, pose: 'judgeSit' },
    { x: 1.15, look: { ref: true, cuffs: false, shirt: 0x1c2740, pantsC: 0x141824, skin: 0xe6b893, hair: 0x4a2c16 }, pose: 'judgeSit' }
  ];
  const tabletMat = new T.MeshStandardMaterial({ color: 0x1a1f2a, roughness: 0.4 });
  const screenMat = new T.MeshBasicMaterial({ color: 0x7fa8ff });
  for (const j of judges) {
    const cz = TZ - 0.62;
    box(0.46, 0.05, 0.44, 0x2a2f3a, j.x, FLOOR + 0.45, cz);              // asiento
    box(0.46, 0.5, 0.05, 0x2a2f3a, j.x, FLOOR + 0.72, cz - 0.21);        // respaldo
    for (const lx of [-0.2, 0.2]) for (const lz of [-0.19, 0.19]) box(0.03, 0.45, 0.03, 0x111318, j.x + lx, FLOOR + 0.225, cz + lz, 0.3);
    j.rig = person(j.look, j.pose, j.x, cz + 0.02, 0);
    // pantalla / tableta de puntuación
    const scr = new T.Mesh(new T.BoxGeometry(0.34, 0.22, 0.015), tabletMat);
    scr.position.set(j.x + 0.02, TOP + 0.12, TZ + 0.12); scr.rotation.x = -0.35; scene.add(scr);
    const glow = new T.Mesh(new T.PlaneGeometry(0.3, 0.18), screenMat); glow.position.z = -0.009; glow.rotation.y = Math.PI; scr.add(glow);
    box(0.36, 0.015, 0.2, 0x111318, j.x + 0.02, TOP + 0.008, TZ + 0.04, 0.3);
  }
  // Paleta de desafío y botellas
  box(0.12, 0.2, 0.08, 0x2a7de1, 1.62, TOP + 0.1, TZ + 0.1, 0.2);
  box(0.12, 0.2, 0.08, 0xd7263d, -1.62, TOP + 0.1, TZ + 0.1, 0.2);
  G.judges = judges;

  // Paramédicos en la esquina, con camilla y maletín
  const MX = 7.75, MZ = 7.2;
  const medic = { ref: true, cuffs: false, shirt: 0xc8322b, pantsC: 0x1d2a44, stripe: 0xf3f36a };
  const face = (x, z) => Math.atan2(-x, -z);
  G.medics = [
    person(Object.assign({ skin: 0xd6a07a, hair: 0x1a120c }, medic), 'medicArms', 7.35, 7.85, face(7.35, 7.85) + 0.15, 0.22),
    person(Object.assign({ skin: 0xb47a52, hair: 0x0e0b09, build: 1.05 }, medic), 'medicHips', 7.75, 6.7, face(7.75, 6.7) - 0.2, 0.22)
  ];
  // camilla plegada en el suelo
  const st = new T.Group();
  const frame = new T.MeshStandardMaterial({ color: 0xb9bec8, metalness: 0.7, roughness: 0.35 });
  const fabric = new T.MeshStandardMaterial({ color: 0xe8692a, roughness: 0.8 });
  const bed = new T.Mesh(new T.BoxGeometry(0.58, 0.06, 1.95), fabric); bed.position.y = 0.2; bed.castShadow = true; st.add(bed);
  for (const sx of [-0.31, 0.31]) { const rail = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 2.25, 8), frame); rail.rotation.x = Math.PI / 2; rail.position.set(sx, 0.22, 0); st.add(rail); }
  for (const sz of [-0.8, 0.8]) for (const sx of [-0.26, 0.26]) { const leg = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.2, 6), frame); leg.position.set(sx, 0.1, sz); st.add(leg); }
  st.position.set(8.55, FLOOR, 7.15); scene.add(st);
  // maletín con cruz
  const bag = new T.Group();
  const bagM = new T.Mesh(new T.BoxGeometry(0.46, 0.3, 0.26), new T.MeshStandardMaterial({ color: 0xc8322b, roughness: 0.6 })); bagM.position.y = 0.15; bagM.castShadow = true; bag.add(bagM);
  const wm = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const c1 = new T.Mesh(new T.BoxGeometry(0.16, 0.05, 0.005), wm); c1.position.set(0, 0.16, 0.132); bag.add(c1);
  const c2 = new T.Mesh(new T.BoxGeometry(0.05, 0.16, 0.005), wm); c2.position.set(0, 0.16, 0.132); bag.add(c2);
  bag.position.set(8.15, FLOOR, 8.45); bag.rotation.y = face(MX, MZ); scene.add(bag);
}

function updateCrowd(t) {
  const C = G.crowd; if (!C) return;
  const m = C.m, e = C.excite;
  for (let i = 0; i < C.people.length; i++) {
    const p = C.people[i];
    const jump = e > 0.05 && p.hot < e ? Math.max(0, Math.sin(t * p.sp + p.ph)) * 0.22 * e : Math.sin(t * 1.3 + p.ph) * 0.015;
    m.makeTranslation(p.x, p.y + jump, p.z); C.bodies.setMatrixAt(i, m);
    m.makeTranslation(p.x, p.y + 0.44 + jump, p.z); C.heads.setMatrixAt(i, m);
  }
  C.bodies.instanceMatrix.needsUpdate = true;
  C.heads.instanceMatrix.needsUpdate = true;
}
G.updateArena = function (dt, t) {
  if (G.ledTex) G.ledTex.offset.x = (G.ledTex.offset.x + dt * 0.03) % 1;
  if (G.crowd) {
    G.crowd.excite = Math.max(0, G.crowd.excite - dt * 0.25);
    updateCrowd(t);
  }
  updateParticles(dt);
};
G.excite = function (a) { if (G.crowd) G.crowd.excite = Math.min(1, Math.max(G.crowd.excite, a)); };

/* ---------- Partículas (polvo/sudor en los impactos) ---------- */
let parts = [];
function buildParticles(scene) {
  const tc = document.createElement('canvas'); tc.width = tc.height = 64;
  const g = tc.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  const tex = new T.CanvasTexture(tc);
  for (let i = 0; i < 40; i++) {
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, color: 0xfff6e0, transparent: true, opacity: 0, depthWrite: false }));
    sp.visible = false; scene.add(sp);
    parts.push({ sp, life: 0, v: new T.Vector3() });
  }
}
G.burst = function (x, y, z, power) {
  let n = Math.floor(8 + power * 10);
  for (const p of parts) {
    if (n <= 0) break;
    if (p.life > 0) continue;
    n--;
    p.life = 0.6 + Math.random() * 0.5; p.max = p.life;
    p.sp.position.set(x + (Math.random() - 0.5) * 0.5, y + 0.05, z + (Math.random() - 0.5) * 0.5);
    const a = Math.random() * Math.PI * 2, s = 0.6 + Math.random() * 1.6 * power;
    p.v.set(Math.cos(a) * s, 0.5 + Math.random() * 1.2, Math.sin(a) * s);
    p.sp.visible = true;
  }
};
function updateParticles(dt) {
  for (const p of parts) {
    if (p.life <= 0) continue;
    p.life -= dt;
    p.v.y -= 2.5 * dt; p.v.multiplyScalar(1 - dt * 2.5);
    p.sp.position.addScaledVector(p.v, dt);
    const k = p.life / p.max;
    p.sp.material.opacity = 0.35 * k;
    const s = 0.25 + (1 - k) * 0.6; p.sp.scale.set(s, s, s);
    if (p.life <= 0) p.sp.visible = false;
  }
}

/* ---------- Cámara ---------- */
const cam = (G.cam = { mode: 'auto', yaw: Math.PI * 0.5, yawT: Math.PI * 0.5, pitch: 0.62, dist: 7, distT: 7, target: new T.Vector3(0, 0.8, 0), user: 0, zoom: 1, shake: 0, lock: false, side: 1 });
const MODES = { auto: 'Transmisión', diag: 'Diagonal fija', top: 'Cenital' };
G.camModeName = () => MODES[cam.mode];
G.cycleCam = function () {
  const order = ['auto', 'diag', 'top'];
  cam.mode = order[(order.indexOf(cam.mode) + 1) % 3];
  return MODES[cam.mode];
};
// a, b: puntos de los dos luchadores. p1 = índice del jugador 1 para mantenerlo a la izquierda
G.updateCamera = function (dt, a, b, opts) {
  opts = opts || {};
  const mid = new T.Vector3((a.x + b.x) / 2, 0.75, (a.z + b.z) / 2);
  cam.target.lerp(mid, 1 - Math.exp(-dt * 4));
  const sep = Math.hypot(a.x - b.x, a.z - b.z);
  let pitch = 0.6, baseDist = 6.6 + sep * 0.9;
  if (cam.mode === 'top') { pitch = 1.22; baseDist = 8 + sep * 0.8; }
  if (cam.mode === 'diag') { pitch = 0.72; }
  if (opts.close) baseDist *= 0.82;
  if (opts.orbit) { cam.yawT += dt * 0.12; pitch = 0.42; baseDist = 9.5; }
  else if (cam.mode === 'auto' && !opts.freeze && sep > 0.45) {
    // perpendicular al eje de lucha, con el jugador 1 a la izquierda de la pantalla
    const ax = Math.atan2(b.x - a.x, b.z - a.z); // ángulo de a hacia b
    const want = ax + Math.PI / 2;               // la cámara mira con a a la izquierda
    let d = want - cam.yawT;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    if (Math.abs(d) > 0.25) cam.yawT += Math.sign(d) * Math.min(Math.abs(d) - 0.25, dt * 1.1);
  }
  cam.yawT += cam.user; cam.user = 0;
  let dy = cam.yawT - cam.yaw;
  cam.yaw += dy * (1 - Math.exp(-dt * 5));
  cam.pitch += (pitch - cam.pitch) * (1 - Math.exp(-dt * 3));
  cam.distT = baseDist * cam.zoom;
  cam.dist += (cam.distT - cam.dist) * (1 - Math.exp(-dt * 3));
  // posición: la cámara mira en dirección (sin yaw, cos yaw)
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const C = G.camera;
  C.position.set(cam.target.x - fx * cp * cam.dist, cam.target.y + sp * cam.dist, cam.target.z - fz * cp * cam.dist);
  if (cam.shake > 0) {
    cam.shake = Math.max(0, cam.shake - dt * 2.2);
    const s = cam.shake * cam.shake * 0.12;
    C.position.x += (Math.random() - 0.5) * s; C.position.y += (Math.random() - 0.5) * s; C.position.z += (Math.random() - 0.5) * s;
  }
  C.lookAt(cam.target);
};
// Vectores de la cámara sobre el suelo (para movimiento relativo a la pantalla)
G.camAxes = function () {
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
  return { fx, fz, rx: -fz, rz: fx };
};
})();
