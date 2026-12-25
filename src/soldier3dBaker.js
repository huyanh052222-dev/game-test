/**
 * 3D Red Army Soldier Baker (powered by Three.js WebGL offscreen rendering)
 * Ports the procedural 3D soldier rig from linh_hong_quan.html with swappable
 * Mosin-Nagant 91/30, PPSh-41 (drum mag), and DP-27/DP-47 (pan mag) weapons,
 * caching rendered 2D sprite frames for 60 FPS Canvas2D gameplay.
 */

const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const SPRITE_PX = 96;
const DIR_COUNT = 16;

let THREE = null;
let bakerState = 'idle'; // 'idle' | 'loading' | 'ready' | 'failed'
let bakerCtx = null;
const spriteCache = new Map();

export function initSoldier3DBaker() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    bakerState = 'failed';
    return;
  }
  if (bakerState !== 'idle') return;
  bakerState = 'loading';

  import(THREE_CDN)
    .then((mod) => {
      THREE = mod;
      bakerCtx = _createBakerScene();
      bakerState = bakerCtx ? 'ready' : 'failed';
    })
    .catch(() => {
      bakerState = 'failed';
    });
}

function _createBakerScene() {
  try {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(SPRITE_PX, SPRITE_PX);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    if (!renderer.getContext()) return null;

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xe4efff, 0x5c4c34, 0.95));
    const sun = new THREE.DirectionalLight(0xffebd0, 2.3);
    sun.position.set(6, 10, 5);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xcfdcff, 0.75);
    fill.position.set(-5, 6, 7);
    scene.add(fill);

    const camera = new THREE.OrthographicCamera(-1.18, 1.18, 1.18, -1.18, 0.1, 100);
    const pitch = 0.76; // 3/4 tactical camera matching battlefield projection
    camera.position.set(0, Math.sin(pitch) * 18, Math.cos(pitch) * 18);
    camera.lookAt(0, 0.88, 0);

    const rig = _buildSoldierRig(scene);
    return { renderer, scene, camera, rig };
  } catch {
    return null;
  }
}

function _buildSoldierRig(scene) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function canvasTex(size, draw, rep = 1, srgb = true) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const speckle = (base, amp, weave) => (g, s) => {
    g.fillStyle = base;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < (s * s) / 8; i++) {
      const v = rnd() < 0.5 ? 0 : 255;
      g.fillStyle = `rgba(${v},${v},${v},${rnd() * amp})`;
      g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    if (weave) {
      g.fillStyle = 'rgba(0,0,0,.08)';
      for (let i = 0; i < s; i += 4) {
        g.fillRect(i, 0, 1, s);
        g.fillRect(0, i, s, 1);
      }
    }
  };

  const bump = canvasTex(128, speckle('#808080', 0.45, true), 4, false);
  const cloth = (col) =>
    new THREE.MeshStandardMaterial({
      map: canvasTex(128, speckle(col, 0.14, true), 2),
      bumpMap: bump,
      bumpScale: 0.45,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
  const std = (color, roughness = 0.6, metalness = 0, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  const M = {
    tunicSoviet: cloth('#7d6842'),
    tunicSniper: cloth('#49553f'),
    tunicDp27: cloth('#5e5b42'),
    tunicGerman: cloth('#556050'),
    pantsSoviet: cloth('#6e5c3d'),
    pantsGerman: cloth('#465042'),
    capSoviet: cloth('#73643c'),
    helmetSoviet: std(0x525c39, 0.72, 0.15),
    helmetGerman: std(0x313630, 0.68, 0.2),
    helmetSnow: std(0xe4edf5, 0.85, 0.05),
    seam: std(0x5a4a2e, 0.95),
    boot: std(0x161412, 0.48, 0.05),
    belt: std(0x1b1816, 0.45),
    brass: std(0xd8c690, 0.3, 0.85),
    steel: std(0x303338, 0.38, 0.85),
    darkSteel: std(0x1e2124, 0.42, 0.8),
    board: std(0x242621, 0.8),
    red: std(0x9c1f18, 0.55),
    wood: std(0x6b2e16, 0.48),
    skin: std(0xbd8363, 0.62),
  };

  function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  function loft(rings, { seg = 24, n = 2.2, sub = 4, wr = 0, cap = true } = {}) {
    const at = (i, k) => rings[clamp(i, 0, rings.length - 1)][k] || 0;
    const R = [];
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < sub; j++) {
        const t = j / sub;
        const r = [];
        for (let k = 0; k < 5; k++) {
          const a = at(i - 1, k);
          const b = at(i, k);
          const c = at(i + 1, k);
          const d = at(i + 2, k);
          r[k] = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
        }
        R.push(r);
      }
    }
    R.push([0, 1, 2, 3, 4].map((k) => at(rings.length - 1, k)));
    const pos = [];
    const uv = [];
    const idx = [];
    R.forEach(([y, rx, rz, cz, cx]) => {
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        const c = Math.cos(a);
        const q = Math.sin(a);
        const w = 1 + wr * (Math.sin(y * 95 + Math.sin(a * 3) * 2.5) * 0.6 + Math.sin(a * 7 + y * 31) * 0.4);
        pos.push(
          cx + Math.sign(q) * Math.pow(Math.abs(q), 2 / n) * rx * w,
          y,
          cz + Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * rz * w
        );
        uv.push((s / seg) * 2, y * 2.5);
      }
    });
    const up = R[R.length - 1][0] > R[0][0];
    const W = seg + 1;
    for (let i = 0; i < R.length - 1; i++) {
      for (let s = 0; s < seg; s++) {
        const a = i * W + s;
        const b = a + 1;
        const c = a + W;
        const d = c + 1;
        if (up) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    }
    if (cap) {
      for (const [i, top] of [[0, false], [R.length - 1, true]]) {
        const [y, , , cz, cx] = R[i];
        const center = pos.length / 3;
        pos.push(cx, y, cz);
        uv.push(0, 0);
        for (let s = 0; s < seg; s++) {
          const a = i * W + s;
          if (top === up) idx.push(center, a, a + 1);
          else idx.push(center, a + 1, a);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  const ball = (r, mat, p, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const m = mesh(new THREE.SphereGeometry(r, 16, 12), mat, p, x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  };
  const box = (w, h, d, mat, p, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, p, x, y, z);
  const cyl = (r1, r2, h, mat, p, x, y, z, s = 14) => mesh(new THREE.CylinderGeometry(r1, r2, h, s), mat, p, x, y, z);
  const group = (p, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    p.add(g);
    return g;
  };

  const soldier = new THREE.Group();
  scene.add(soldier);
  const body = group(soldier);
  const pelvis = group(body, 0, 0.975, 0);
  const chest = group(pelvis, 0, 0.12, 0);

  const tunicMeshes = [];
  const pantsMeshes = [];
  const regTunic = (m) => {
    tunicMeshes.push(m);
    return m;
  };
  const regPants = (m) => {
    pantsMeshes.push(m);
    return m;
  };

  // Pelvis, belt & ammo pouch
  regPants(mesh(loft([[-0.17, 0.075, 0.07, 0], [-0.11, 0.15, 0.105, -0.005], [-0.02, 0.163, 0.112, -0.008], [0.09, 0.14, 0.1, 0]]), M.pantsSoviet, pelvis));
  mesh(loft([[0.07, 0.149, 0.109, 0], [0.125, 0.149, 0.109, 0]], { n: 2.4, sub: 1, cap: false }), M.belt, pelvis);
  box(0.085, 0.062, 0.014, M.brass, pelvis, 0, 0.097, 0.112);
  {
    const g = group(pelvis, -0.135, 0.068, 0.078);
    g.rotation.y = -0.95;
    box(0.078, 0.075, 0.04, M.boot, g, 0, 0, 0);
  }

  // Torso (gimnastyorka)
  regTunic(
    mesh(
      loft([
        [-0.01, 0.14, 0.1, 0],
        [0.08, 0.147, 0.108, 0.004],
        [0.17, 0.166, 0.12, 0.008],
        [0.26, 0.186, 0.128, 0.008],
        [0.33, 0.198, 0.118, 0],
        [0.375, 0.182, 0.103, -0.006],
        [0.41, 0.12, 0.08, -0.008],
        [0.44, 0.064, 0.062, -0.004],
      ], { wr: 0.01, n: 2.35, seg: 28 }),
      M.tunicSoviet,
      chest
    )
  );
  // Collar & shoulder boards
  regTunic(mesh(loft([[0.425, 0.069, 0.067, -0.004], [0.475, 0.061, 0.06, 0.002]], { sub: 2, cap: false, n: 2 }), M.tunicSoviet, chest));
  for (const s of [-1, 1]) {
    const g = group(chest, s * 0.125, 0.412, -0.008);
    g.rotation.z = -s * 0.33;
    box(0.125, 0.01, 0.062, M.red, g, 0, 0, 0);
    box(0.116, 0.012, 0.05, M.board, g, 0, 0.002, 0);
  }

  // Head + Pilotka Cap + Steel Helmet options
  const neck = group(chest, 0, 0.455, 0);
  mesh(loft([[-0.03, 0.053, 0.053, 0], [0.04, 0.049, 0.05, 0.004], [0.09, 0.052, 0.054, 0.006]], { n: 2 }), M.skin, neck);
  const head = group(neck, 0, 0.128, 0.01);
  ball(0.095, M.skin, head, 0, 0, 0, 0.85, 1.15, 0.98);
  ball(0.014, M.skin, head, 0, -0.015, 0.092); // nose

  // Pilotka cap with red star
  const pilotka = group(head, 0, 0.058, -0.002);
  pilotka.rotation.set(-0.09, 0, -0.11);
  mesh(loft([[0, 0.0855, 0.109, 0], [0.03, 0.083, 0.111, 0], [0.052, 0.058, 0.114, -0.003], [0.07, 0.022, 0.108, -0.006]], { n: 2.2 }), M.capSoviet, pilotka);
  ball(0.014, M.red, pilotka, 0, 0.022, 0.112, 1, 1, 0.4);

  // SSh-40 / Stahlhelm helmet group
  const helmetGroup = group(head, 0, 0.045, -0.004);
  const helmetMesh = ball(0.112, M.helmetSoviet, helmetGroup, 0, 0.01, 0, 0.96, 0.84, 1.05);
  helmetGroup.visible = false;

  // Skinned arms & legs
  const bone = (x, y, z) => {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    body.add(b);
    return b;
  };
  function skinned(geo, mat, bones, weight) {
    const P = geo.attributes.position;
    const I = [];
    const W = [];
    const v = V();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      const w = weight(v);
      I.push(...w[0]);
      W.push(...w[1]);
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4));
    const m = new THREE.SkinnedMesh(geo, mat);
    m.frustumCulled = false;
    body.add(m);
    soldier.updateMatrixWorld(true);
    m.bind(new THREE.Skeleton(bones), m.matrixWorld.clone());
    return m;
  }
  const two = (t) => [[0, 1, 0, 0], [1 - t, t, 0, 0]];
  const UA = 0.29;
  const FA = 0.265;
  const TH = 0.43;
  const SH = 0.43;

  function solveIK(up, lo, root, target, pole, L1, L2, sign) {
    const d = target.clone().sub(root);
    const L = clamp(d.length(), Math.abs(L1 - L2) + 0.04, L1 + L2 - 0.002);
    d.normalize();
    const ca = clamp((L1 * L1 + L * L - L2 * L2) / (2 * L1 * L), -1, 1);
    const p = pole.clone().addScaledVector(d, -pole.dot(d));
    if (p.lengthSq() < 1e-5) p.set(0, 0, 1).addScaledVector(d, -d.z);
    p.normalize();
    const mid = root.clone().addScaledVector(d, L1 * ca).addScaledVector(p, L1 * Math.sqrt(1 - ca * ca));
    const end = root.clone().addScaledVector(d, L);
    const X = d.clone().cross(p).multiplyScalar(sign).normalize();
    for (const [b, from, to] of [[up, root, mid], [lo, mid, end]]) {
      const Y = from.clone().sub(to).normalize();
      b.position.copy(from);
      b.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y)));
    }
    return end;
  }

  function makeArm(s) {
    const sh = V(s * 0.19, 0.352, -0.008);
    const up = bone(s * 0.19, 1.447, -0.008);
    const fo = bone(s * 0.19, 1.447 - UA, -0.008);
    const g = loft([
      [0.02, 0.042, 0.048, 0],
      [-0.025, 0.06, 0.062, 0],
      [-0.2, 0.047, 0.049, 0],
      [-0.29, 0.046, 0.048, -0.004],
      [-0.44, 0.039, 0.04, 0],
      [-0.54, 0.035, 0.035, 0],
    ], { wr: 0.025, n: 2, sub: 5 });
    g.translate(s * 0.19, 1.447, -0.008);
    regTunic(skinned(g, M.tunicSoviet, [up, fo], (v) => two(smoothstep(1.447 - v.y, 0.235, 0.345))));
    regTunic(ball(0.056, M.tunicSoviet, chest, s * 0.178, 0.343, -0.008, 0.95, 1, 1));
    const hand = group(body);
    ball(0.035, M.skin, hand, 0, -0.035, 0, 0.75, 1.15, 0.85);
    return { s, sh, up, fo, hand };
  }
  const armR = makeArm(-1);
  const armL = makeArm(1);

  function solveArm(a, root, target, pole, handDir, palm) {
    const wrist = solveIK(a.up, a.fo, root, target, pole, UA, FA, 1);
    const Y = handDir.clone().normalize().negate();
    const X = palm.clone().multiplyScalar(-a.s);
    X.addScaledVector(Y, -X.dot(Y)).normalize();
    a.hand.position.copy(wrist);
    a.hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y)));
  }

  function makeLeg(s) {
    const x = s * 0.092;
    const hip = bone(x, 0.935, 0);
    const knee = bone(x, 0.505, 0);
    const g = loft([
      [0.035, 0.072, 0.084, 0, 0],
      [-0.05, 0.093, 0.096, 0, s * 0.008],
      [-0.15, 0.095, 0.09, 0, s * 0.018],
      [-0.35, 0.059, 0.064, 0, 0],
      [-0.43, 0.058, 0.067, 0.007, 0],
      [-0.58, 0.049, 0.053, -0.008, 0],
    ], { wr: 0.01, sub: 5, seg: 24 });
    g.translate(x, 0.935, 0);
    regPants(skinned(g, M.pantsSoviet, [hip, knee], (v) => two(smoothstep(0.935 - v.y, 0.36, 0.5))));
    mesh(loft([[-0.088, 0.067, 0.073, -0.006, 0], [-0.28, 0.054, 0.061, -0.008, 0], [-0.44, 0.046, 0.052, 0, 0]], { n: 2, sub: 4 }), M.boot, knee);
    const foot = group(body, x, 0.08, 0);
    box(0.095, 0.07, 0.24, M.boot, foot, 0, -0.035, 0.06);
    return { s, x, hip, knee, foot };
  }
  const legR = makeLeg(-1);
  const legL = makeLeg(1);

  // Tunic skirt
  const hub = bone(0, 0.975, 0);
  {
    const g = loft([[0.1, 0.141, 0.101, 0], [0.02, 0.164, 0.118, 0], [-0.07, 0.183, 0.137, -0.008], [-0.14, 0.19, 0.142, -0.008]], { wr: 0.02, cap: false, n: 2.4, seg: 28, sub: 4 });
    g.translate(0, 0.975, 0);
    regTunic(
      skinned(g, M.tunicSoviet, [hub, legR.hip, legL.hip], (v) => {
        const t = smoothstep(0.975 - v.y, -0.01, 0.14) * 0.85;
        const r = smoothstep(-v.x, -0.07, 0.07);
        return [[0, 1, 2, 0], [1 - t, t * r, t * (1 - r), 0]];
      })
    );
  }

  // ===== 3 WEAPON MODELS =====
  const weaponGroup = group(body);

  // 1. Mosin-Nagant 91/30
  const mosinMesh = group(weaponGroup);
  {
    const s = new THREE.Shape();
    s.moveTo(0, 0.012);
    s.lineTo(0.38, 0.018);
    s.lineTo(0.94, 0.014);
    s.lineTo(0.94, -0.014);
    s.lineTo(0.38, -0.032);
    s.lineTo(0.25, -0.056);
    s.lineTo(0.005, -0.11);
    s.quadraticCurveTo(-0.01, -0.05, 0, 0.012);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.026, bevelEnabled: false });
    g.translate(0, 0, -0.013);
    mesh(g, M.wood, mosinMesh);
    const barrel = cyl(0.011, 0.011, 0.72, M.steel, mosinMesh, 0.89, 0.022, 0);
    barrel.rotation.z = -Math.PI / 2;
    const rec = cyl(0.019, 0.019, 0.22, M.steel, mosinMesh, 0.46, 0.022, 0);
    rec.rotation.z = -Math.PI / 2;
  }

  // 2. PPSh-41 (wooden stock + perforated steel shroud + 71-rd drum mag)
  const ppshMesh = group(weaponGroup);
  {
    const stock = box(0.42, 0.075, 0.034, M.wood, ppshMesh, 0.19, -0.03, 0);
    stock.rotation.z = 0.08;
    const shroud = cyl(0.024, 0.024, 0.44, M.darkSteel, ppshMesh, 0.60, 0.022, 0);
    shroud.rotation.z = -Math.PI / 2;
    const barrel = cyl(0.011, 0.011, 0.12, M.steel, ppshMesh, 0.85, 0.022, 0);
    barrel.rotation.z = -Math.PI / 2;
    // Characteristic 71-round drum magazine underneath
    const drum = cyl(0.078, 0.078, 0.044, M.darkSteel, ppshMesh, 0.48, -0.078, 0, 20);
    drum.rotation.x = Math.PI / 2;
  }
  ppshMesh.visible = false;

  // 3. DP-27 / DP-47 (wooden stock + long fluted barrel + wide 47-rd flat pan mag on top + bipod)
  const dp27Mesh = group(weaponGroup);
  {
    const stock = box(0.36, 0.07, 0.036, M.wood, dp27Mesh, 0.16, -0.03, 0);
    stock.rotation.z = 0.06;
    const receiver = box(0.34, 0.055, 0.048, M.darkSteel, dp27Mesh, 0.44, 0.015, 0);
    const barrel = cyl(0.015, 0.013, 0.64, M.steel, dp27Mesh, 0.88, 0.022, 0);
    barrel.rotation.z = -Math.PI / 2;
    // Iconic wide flat pan magazine mounted on top
    cyl(0.135, 0.135, 0.032, M.darkSteel, dp27Mesh, 0.46, 0.062, 0, 24);
    // Folded bipod legs under barrel
    const bpL = cyl(0.008, 0.008, 0.26, M.steel, dp27Mesh, 0.94, -0.06, -0.03);
    bpL.rotation.set(0.15, 0, 0.22);
    const bpR = cyl(0.008, 0.008, 0.26, M.steel, dp27Mesh, 0.94, -0.06, 0.03);
    bpR.rotation.set(-0.15, 0, 0.22);
  }
  dp27Mesh.visible = false;

  return {
    soldier,
    body,
    pelvis,
    chest,
    neck,
    head,
    hub,
    pilotka,
    helmetGroup,
    helmetMesh,
    armR,
    armL,
    legR,
    legL,
    weaponGroup,
    mosinMesh,
    ppshMesh,
    dp27Mesh,
    tunicMeshes,
    pantsMeshes,
    M,
    solveArm,
    solveIK,
    TH,
    SH,
    V,
  };
}

function _poseAndRender(styleKey, weaponKey, poseKey, dirIdx) {
  const { renderer, scene, camera, rig } = bakerCtx;
  const { lerp, smoothstep } = THREE.MathUtils;
  const V = rig.V;

  // Apply uniform & headgear style
  const isGerman = styleKey === 'GERMAN';
  const tunicMat = isGerman
    ? rig.M.tunicGerman
    : styleKey === 'SOVIET_SNIPER'
    ? rig.M.tunicSniper
    : styleKey === 'SOVIET_DP27'
    ? rig.M.tunicDp27
    : rig.M.tunicSoviet;
  const pantsMat = isGerman ? rig.M.pantsGerman : rig.M.pantsSoviet;
  for (const m of rig.tunicMeshes) m.material = tunicMat;
  for (const m of rig.pantsMeshes) m.material = pantsMat;

  const useHelmet = isGerman || styleKey === 'SOVIET_VET' || styleKey === 'SOVIET_SNIPER' || styleKey === 'SOVIET_DP27';
  rig.pilotka.visible = !useHelmet;
  rig.helmetGroup.visible = useHelmet;
  if (useHelmet) {
    rig.helmetMesh.material = isGerman
      ? rig.M.helmetGerman
      : styleKey === 'SOVIET_SNIPER' || styleKey === 'SOVIET_VET'
      ? rig.M.helmetSnow
      : rig.M.helmetSoviet;
  }

  // Apply weapon model
  rig.mosinMesh.visible = weaponKey === 'MOSIN';
  rig.ppshMesh.visible = weaponKey === 'PPSH';
  rig.dp27Mesh.visible = weaponKey === 'DP27';

  // Rotation matching Canvas2D angle
  const angle = (dirIdx / DIR_COUNT) * Math.PI * 2;
  rig.soldier.rotation.y = Math.PI / 2 - angle;

  // Pose parameters
  const isDead = poseKey === 'dead';
  const isCrouch = poseKey === 'crouch';
  const isAim = poseKey === 'aim';
  const runMatch = poseKey.startsWith('run_') ? Number(poseKey.slice(4)) / 6 : -1;
  const isRun = runMatch >= 0;

  const L = isDead ? 1.85 : isCrouch ? 0.9 : 0;
  const A = isAim ? 1 : 0;
  const H = isAim || isRun || isCrouch ? 1 : 0.7;

  // Pelvis & chest
  rig.pelvis.position.set(0, isDead ? 0.16 : isCrouch ? 0.62 : isRun ? 0.92 : 0.96, 0);
  rig.pelvis.rotation.set(isDead ? 1.5 : isCrouch ? 0.24 : isRun ? 0.16 : 0.03, isAim ? -0.22 : 0, 0);
  rig.chest.position.y = 0.12;
  rig.chest.rotation.set(isDead ? -0.3 : isCrouch ? 0.18 : isRun ? 0.18 : 0.02, isAim ? -0.25 : 0, 0);
  rig.neck.rotation.set(isAim ? 0.12 : 0, isAim ? 0.34 : 0, 0);

  rig.pelvis.updateMatrix();
  rig.chest.updateMatrix();
  rig.neck.updateMatrix();
  const CM = rig.pelvis.matrix.clone().multiply(rig.chest.matrix);
  const CQ = rig.pelvis.quaternion.clone().multiply(rig.chest.quaternion);
  const C = (x, y, z) => V(x, y, z).applyMatrix4(CM);
  const CD = (x, y, z) => V(x, y, z).applyQuaternion(CQ);
  rig.hub.position.copy(rig.pelvis.position);
  rig.hub.quaternion.copy(rig.pelvis.quaternion);

  // Legs
  for (const G of [rig.legR, rig.legL]) {
    const s = G.s;
    let tPos;
    let pole;
    if (isDead) {
      tPos = V(s * 0.22, 0.08, -0.85);
      pole = V(s * 0.15, -1, 0.05);
    } else if (isCrouch) {
      tPos = s < 0 ? V(-0.12, 0.13, -0.42) : V(0.14, 0.08, 0.32);
      pole = s < 0 ? V(-0.05, -0.4, 1) : V(0.12, 0.2, 1);
    } else if (isRun) {
      const u = (runMatch + (s > 0 ? 0.5 : 0)) % 1;
      const ph = u * Math.PI * 2;
      const stride = 0.85;
      const zOff = Math.sin(ph) * stride * 0.5;
      const yLift = Math.max(0, Math.cos(ph)) * 0.24;
      tPos = V(G.x * 0.9, 0.08 + yLift, zOff);
      pole = V(s * 0.08, 0, 1);
    } else {
      tPos = V(G.x * 1.15, 0.08, s > 0 ? 0.14 : -0.11);
      pole = V(s * 0.08, 0, 1);
    }
    const root = V(s * 0.092, -0.04, 0).applyMatrix4(rig.pelvis.matrix);
    const ankle = rig.solveIK(G.hip, G.knee, root, tPos, pole, rig.TH, rig.SH, -1);
    G.foot.position.copy(ankle);
    G.foot.rotation.set(isDead ? 0.12 : 0, s * 0.18, 0, 'YXZ');
  }

  // Weapon placement
  const quat = (x, up) => {
    const X = x.clone().normalize();
    const Y = up.clone().addScaledVector(X, -up.dot(X)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y)));
  };
  const readyQ = quat(V(0.62, 0.66, 0.34), V(-0.3, -0.1, 1));
  const fwdQ = quat(V(0, 0, 1), V(0, 1, 0));

  const shoulder = C(-0.19, 0.352, -0.008);
  let wp = C(-0.17, 0.04, 0.18);
  let wq = CQ.clone().multiply(readyQ);
  if (isAim) {
    wp = V(lerp(shoulder.x, 0.02, 0.72), shoulder.y + 0.05, shoulder.z + 0.05);
    wq = fwdQ.clone();
  } else if (isDead) {
    wp = shoulder.clone().add(V(0.08, -0.06, 0.08));
    wq = quat(V(0.22, 0.02, 1), V(0, 1, 0));
  }
  rig.weaponGroup.position.copy(wp);
  rig.weaponGroup.quaternion.copy(wq);
  rig.weaponGroup.updateMatrix();
  const RM = rig.weaponGroup.matrix;
  const R = (x, y, z) => V(x, y, z).applyMatrix4(RM);
  const RD = (x, y, z) => V(x, y, z).applyQuaternion(wq);

  // Arms gripping weapon
  const rSh = C(-0.19, 0.352, -0.008);
  const lSh = C(0.19, 0.352, -0.008);
  const gripTarget = R(0.35, -0.015, 0);
  const foreTarget = weaponKey === 'PPSH' ? R(0.56, -0.02, 0) : R(0.68, -0.005, 0);
  const rPole = CD(-0.35, -0.25, -0.8);
  const lPole = CD(0.25, -0.45, -0.65);

  rig.solveArm(rig.armR, rSh, gripTarget, rPole, RD(0.6, 0.8, 0.2), RD(0, 1, 0));
  rig.solveArm(rig.armL, lSh, foreTarget, lPole, RD(0.2, 0.9, 0.1), RD(0, 0, 1));

  renderer.clear();
  renderer.render(scene, camera);

  // Copy to crisp 2D canvas
  const out = document.createElement('canvas');
  out.width = SPRITE_PX;
  out.height = SPRITE_PX;
  out.getContext('2d').drawImage(renderer.domElement, 0, 0);
  return out;
}

export function getSoldier3DSprite(soldier, frameState) {
  if (bakerState === 'idle') {
    initSoldier3DBaker();
    return null;
  }
  if (bakerState !== 'ready' || !bakerCtx) return null;

  const styleKey =
    soldier.faction !== 'soviet'
      ? 'GERMAN'
      : soldier.zsRank === 'SNIPER'
      ? 'SOVIET_SNIPER'
      : soldier.zsUnitType === 'DP27' || soldier.weaponId === 'DP_27'
      ? 'SOVIET_DP27'
      : soldier.zsUnitType === 'PPSH' || soldier.weaponId === 'PPSH_41'
      ? 'SOVIET_PPSH'
      : soldier.zsRank === 'VETERAN'
      ? 'SOVIET_VET'
      : 'SOVIET_REG';

  const weaponKey =
    soldier.zsUnitType === 'DP27' || soldier.weaponId === 'DP_27'
      ? 'DP27'
      : soldier.zsUnitType === 'PPSH' || soldier.weaponId === 'PPSH_41'
      ? 'PPSH'
      : 'MOSIN';

  let poseKey = 'idle';
  if (frameState.f >= 0.82) poseKey = 'dead';
  else if (frameState.isCrouched) poseKey = 'crouch';
  else if (frameState.isMovingAI) {
    const phaseIdx = (((Math.floor((soldier._movePhase / (Math.PI * 2)) * 6) % 6) + 6) % 6);
    poseKey = `run_${phaseIdx}`;
  } else if (soldier._aimRaise > 0.25 || soldier._recoilKick > 0.08) {
    poseKey = 'aim';
  }

  const dirIdx = (((Math.round((frameState.bodyRot / (Math.PI * 2)) * DIR_COUNT) % DIR_COUNT) + DIR_COUNT) % DIR_COUNT);
  const key = `${styleKey}_${weaponKey}_${poseKey}_${dirIdx}`;

  let spr = spriteCache.get(key);
  if (!spr) {
    spr = _poseAndRender(styleKey, weaponKey, poseKey, dirIdx);
    spriteCache.set(key, spr);
  }
  return spr;
}
