import {
  ACESFilmicToneMapping, Box3, BoxGeometry, BufferGeometry, CanvasTexture, CapsuleGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DodecahedronGeometry, DoubleSide, EdgesGeometry, Float32BufferAttribute, Fog, Group, HemisphereLight, LineBasicMaterial, LineSegments, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, SRGBColorSpace, Scene, SphereGeometry, TextureLoader, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// Avatar color palettes matching public/js/icons.js
const AV_PALETTE = {
  a1:  { skin: 0xF1D3BC, hair: 0x3B3532, shirt: 0x7E9A86, style: 'short' },
  a2:  { skin: 0xF4DAC6, hair: 0x5A3E33, shirt: 0xC48C7E, style: 'long' },
  a3:  { skin: 0xE7C1A3, hair: 0x26262B, shirt: 0x6F87A6, style: 'bun' },
  a4:  { skin: 0xF0CFB4, hair: 0x8A6A4B, shirt: 0xB9A27A, style: 'curly' },
  a5:  { skin: 0xD9AE8E, hair: 0x2E2A28, shirt: 0x8C7BA6, style: 'cap' },
  a6:  { skin: 0xF3D6C1, hair: 0xB9875A, shirt: 0x6E9E98, style: 'bob' },
  a7:  { skin: 0xC89878, hair: 0x1F1C1B, shirt: 0x4F5D6E, style: 'short' },
  a8:  { skin: 0xF2D1BB, hair: 0x9A9AA3, shirt: 0xA58C9C, style: 'long' },
  a9:  { skin: 0xE9C3A6, hair: 0x6B4A35, shirt: 0x8E9A6A, style: 'bun' },
  a10: { skin: 0xF0D5C2, hair: 0x403A44, shirt: 0x5F7A8C, style: 'bob' },
};

const ACT_BADGE = {
  coffee: '☕ 倒咖啡',
  water:  '💧 接水',
  read:   '📖 看书',
  wander: '🚶 走动',
  window: '🌤️ 窗边',
  sofa:   '🛋️ 沙发',
  meet:   '💬 会议',
};
const STATUS_BADGE = {
  focus:   { t: '专注中', c: '#6F9A7B' },
  rest:    { t: '休息中', c: '#D4A35A' },
  meeting: { t: '开会中', c: '#8C7BA6' },
};

// 8 neat elongated rectangular raised soil plots (4 rows x 2 columns) in the fenced outdoor garden (x: 2.2..13.8, z: -5.2..5.2)
const PLOT_W = 3.8;
const PLOT_D = 1.38;
const PLOT_SLOTS = [];
{
  const xs = [5.1, 10.7];
  const zs = [-3.45, -1.15, 1.15, 3.45];
  let id = 1;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 2; c++) {
      PLOT_SLOTS.push({ plotId: id++, x: xs[c], z: zs[r], row: r, col: c });
    }
  }
}

const WALK_SPEED = 1.85; // Calm, natural human walking speed (m/s), matching 2D Geo.SPEED (1.7)
const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function hexInt(c, fallback = 0xE6DED3) {
  if (typeof c === 'number') return c;
  if (typeof c === 'string' && c.startsWith('#')) {
    const h = c.slice(1);
    const full = h.length === 3 ? h.split('').map(x => x + x).join('') : h.slice(0, 6);
    const n = parseInt(full, 16);
    if (!Number.isNaN(n)) return n;
  }
  return fallback;
}

// 相同参数的材质复用同一个实例，减少材质数量与着色器切换
const matCache = new Map();
function mat(color, roughness = 0.85, metalness = 0.04, extra = {}) {
  const share = Object.keys(extra).length === 0;
  const key = share ? `${hexInt(color)}|${roughness}|${metalness}` : null;
  if (share && matCache.has(key)) return matCache.get(key);
  const m = new MeshStandardMaterial({ color: hexInt(color), roughness, metalness, flatShading: true, ...extra });
  if (share) matCache.set(key, m);
  return m;
}

// 很小的部件（书、叶子、草、水滴、五官、装饰小件）不投影，减少阴影贴图绘制量
function addShadow(mesh, cast = true, receive = true) {
  if (cast && mesh.geometry) {
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const bs = mesh.geometry.boundingSphere;
    const sc = Math.max(Math.abs(mesh.scale.x), Math.abs(mesh.scale.y), Math.abs(mesh.scale.z));
    if (bs && bs.radius * sc < 0.17) cast = false;
  }
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

function faceToYaw(face) {
  if (face === 'down') return 0;
  if (face === 'up') return Math.PI;
  if (face === 'right') return Math.PI / 2;
  if (face === 'left') return -Math.PI / 2;
  return Math.PI;
}

// ---------- Low-Poly Desk Decor Builders ----------
function buildDeskDecor(decorList) {
  const group = new Group();
  const nonPets = (decorList || []).filter(d => d && d.category !== 'pet');
  const spots = [
    [-0.48, 0.77, -0.14],
    [0.48, 0.77, -0.12],
    [0.46, 0.77, 0.14],
    [-0.46, 0.77, 0.14],
    [0.22, 0.77, -0.20],
    [-0.22, 0.77, -0.20],
  ];
  nonPets.slice(0, spots.length).forEach((item, idx) => {
    const [sx, sy, sz] = spots[idx];
    const g = new Group();
    g.position.set(sx, sy, sz);
    const cat = item.category;
    const slug = item.slug || '';
    if (cat === 'lamp') {
      const base = addShadow(new Mesh(new CylinderGeometry(0.055, 0.075, 0.03, 8), mat(0x5A5650, 0.6)));
      base.position.y = 0.015;
      const stem = addShadow(new Mesh(new CylinderGeometry(0.013, 0.013, 0.20, 6), mat(0x6E6A63, 0.5)));
      stem.position.y = 0.11;
      const shadeColor = slug === 'lemonlamp' ? 0xF7DF7A : slug === 'banker' ? 0x4E8A67 : slug === 'moonlamp' ? 0xF4EFE2 : slug === 'mushroom' ? 0xE6A77A : 0xF5E7C8;
      const shadeGeo = (slug === 'moonlamp' || slug === 'cloudlamp') ? new DodecahedronGeometry(0.085, 1) : new ConeGeometry(0.10, 0.10, 8);
      const shade = addShadow(new Mesh(shadeGeo, mat(shadeColor, 0.4, 0, { emissive: shadeColor, emissiveIntensity: 0.35 })));
      shade.position.y = 0.22;
      g.add(base, stem, shade);
    } else if (cat === 'plant' || cat === 'flower') {
      const pot = addShadow(new Mesh(new CylinderGeometry(0.07, 0.05, 0.10, 8), mat(0xD8B899, 0.85)));
      pot.position.y = 0.05;
      g.add(pot);
      const leafCol = cat === 'flower' ? 0x6AA36B : 0x568C5A;
      for (let i = 0; i < 3; i++) {
        const leaf = addShadow(new Mesh(new DodecahedronGeometry(0.06, 0), mat(leafCol, 0.8)));
        const a = (i / 3) * Math.PI * 2;
        leaf.position.set(Math.cos(a) * 0.038, 0.13 + (i % 2) * 0.025, Math.sin(a) * 0.038);
        g.add(leaf);
      }
      if (cat === 'flower') {
        const fCol = slug === 'sunflower' ? 0xF0C341 : slug === 'lavender' ? 0x9B7EC4 : slug === 'rose' || slug === 'tulip' ? 0xE06C7A : slug === 'cherry' ? 0xF2B8C6 : 0xF5F2E8;
        const blossom = addShadow(new Mesh(new OctahedronGeometry(0.05, 0), mat(fCol, 0.65)));
        blossom.position.y = 0.20;
        g.add(blossom);
      }
    } else if (cat === 'cup') {
      const cupCol = slug === 'matcha' ? 0x7BA66E : slug === 'boba' ? 0xD9B58C : slug === 'soda' ? 0x9ED8C2 : 0xEFEAE0;
      const cup = addShadow(new Mesh(new CylinderGeometry(0.042, 0.035, 0.088, 8), mat(cupCol, 0.5)));
      cup.position.y = 0.044;
      g.add(cup);
    } else if (cat === 'frame') {
      const fr = addShadow(new Mesh(new BoxGeometry(0.13, 0.15, 0.024), mat(0xA9835C, 0.75)));
      fr.position.y = 0.08;
      fr.rotation.x = -0.15;
      const pic = new Mesh(new BoxGeometry(0.095, 0.115, 0.028), mat(0xCFE0D4, 0.7));
      pic.position.y = 0.08;
      pic.rotation.x = -0.15;
      g.add(fr, pic);
    } else if (cat === 'music') {
      const spk = addShadow(new Mesh(new BoxGeometry(0.12, 0.075, 0.065), mat(0x9C7856, 0.75)));
      spk.position.y = 0.038;
      g.add(spk);
    }
    group.add(g);
  });
  return group;
}

// ---------- Refined Articulated Low-Poly 3D Character ----------
function buildCharacter(user) {
  const pal = AV_PALETTE[user.avatar] || AV_PALETTE.a1;
  const root = new Group();

  const hips = new Group();
  hips.position.y = 0.52;
  root.add(hips);

  // Pelvis / waistband
  const pelvis = addShadow(new Mesh(new CylinderGeometry(0.145, 0.155, 0.10, 8), mat(0x47515C, 0.85)));
  pelvis.position.y = 0.02;
  hips.add(pelvis);

  // Torso pivot (rotates forward smoothly for bend-down planting/harvesting & watering)
  const torso = new Group();
  torso.position.y = 0.04;
  hips.add(torso);

  // Sculpted tapered shirt/sweater torso + crisp collar + bottom hem
  const chest = addShadow(new Mesh(new CylinderGeometry(0.145, 0.17, 0.40, 8), mat(pal.shirt, 0.78)));
  chest.scale.set(1.12, 1.0, 0.76);
  chest.position.y = 0.21;
  torso.add(chest);

  const collar = addShadow(new Mesh(new TorusGeometry(0.082, 0.022, 6, 10), mat(0xFAF7F2, 0.7)));
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.415;
  torso.add(collar);

  const neck = addShadow(new Mesh(new CylinderGeometry(0.052, 0.058, 0.08, 8), mat(pal.skin, 0.82)));
  neck.position.y = 0.45;
  torso.add(neck);

  // Sculpted rounded head with eyes, rosy cheeks, subtle nose & varied hairstyles
  const headGroup = new Group();
  headGroup.position.y = 0.59;
  torso.add(headGroup);

  const headMesh = addShadow(new Mesh(new SphereGeometry(0.165, 12, 10), mat(pal.skin, 0.82)));
  headMesh.scale.set(0.96, 1.02, 0.94);
  headGroup.add(headMesh);

  // Cute ears
  const earGeo = new SphereGeometry(0.032, 6, 6);
  const earMat = mat(pal.skin, 0.82);
  const earL = new Mesh(earGeo, earMat); earL.position.set(-0.155, -0.01, 0);
  const earR = new Mesh(earGeo, earMat); earR.position.set(0.155, -0.01, 0);
  headGroup.add(earL, earR);

  // Eyes + subtle glossy highlight + blush cheeks
  const eyeMat = mat(0x282320, 0.25);
  const eyeGeo = new SphereGeometry(0.020, 8, 8);
  const eyeL = new Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.056, 0.01, 0.145);
  const eyeR = new Mesh(eyeGeo, eyeMat); eyeR.position.set(0.056, 0.01, 0.145);
  const cheekMat = mat(0xE89B90, 0.85);
  const cheekGeo = new SphereGeometry(0.026, 6, 6);
  const cheekL = new Mesh(cheekGeo, cheekMat); cheekL.scale.set(1.2, 0.6, 0.3); cheekL.position.set(-0.095, -0.03, 0.13);
  const cheekR = new Mesh(cheekGeo, cheekMat); cheekR.scale.set(1.2, 0.6, 0.3); cheekR.position.set(0.095, -0.03, 0.13);
  headGroup.add(eyeL, eyeR, cheekL, cheekR);

  // 清晰的五官：眼睛高光、眉毛、小鼻子、微笑（正对镜头方向 +Z，从默认视角也能看清）
  const shineMat = new MeshBasicMaterial({ color: 0xFFFFFF });
  for (const ex of [-0.056, 0.056]) {
    const sh = new Mesh(new SphereGeometry(0.0075, 6, 6), shineMat);
    sh.position.set(ex + 0.007, 0.018, 0.163);
    sh.userData.face = 'shine';
    headGroup.add(sh);
  }
  const browMat = mat(pal.hair, 0.8);
  for (const [bx, rz] of [[-0.058, 0.12], [0.058, -0.12]]) {
    const brow = new Mesh(new BoxGeometry(0.042, 0.010, 0.012), browMat);
    brow.position.set(bx, 0.050, 0.152);
    brow.rotation.z = rz;
    brow.userData.face = 'brow';
    headGroup.add(brow);
  }
  const nose = new Mesh(new SphereGeometry(0.017, 8, 6), mat(pal.skin, 0.8));
  nose.scale.set(0.85, 0.9, 1.0);
  nose.position.set(0, -0.012, 0.162);
  nose.userData.face = 'nose';
  headGroup.add(nose);
  const smile = new Mesh(new TorusGeometry(0.030, 0.0055, 6, 12, Math.PI), mat(0xA8645A, 0.7));
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.040, 0.156);
  smile.userData.face = 'smile';
  headGroup.add(smile);

  // Detailed Hairstyles matching 2D avatars
  const hairMat = mat(pal.hair, 0.82);
  const hairCap = addShadow(new Mesh(new SphereGeometry(0.175, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.60), hairMat));
  hairCap.position.set(0, 0.018, -0.006);
  headGroup.add(hairCap);
  const bangs = addShadow(new Mesh(new SphereGeometry(0.11, 8, 6), hairMat));
  bangs.scale.set(1.3, 0.55, 0.55);
  bangs.position.set(0, 0.135, 0.085);
  headGroup.add(bangs);

  if (pal.style === 'bun') {
    const bun = addShadow(new Mesh(new SphereGeometry(0.072, 8, 8), hairMat));
    bun.position.set(0, 0.20, -0.05);
    headGroup.add(bun);
  } else if (pal.style === 'long' || pal.style === 'bob') {
    const hLen = pal.style === 'long' ? 0.30 : 0.18;
    const backHair = addShadow(new Mesh(new CylinderGeometry(0.165, 0.18, hLen, 10, 1, false, Math.PI * 0.55, Math.PI * 0.9), hairMat));
    backHair.position.set(0, -hLen * 0.42, -0.02);
    headGroup.add(backHair);
  } else if (pal.style === 'curly') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const puff = addShadow(new Mesh(new DodecahedronGeometry(0.068, 0), hairMat));
      puff.position.set(Math.cos(a) * 0.13, 0.12 + (i % 2) * 0.03, Math.sin(a) * 0.11 - 0.02);
      headGroup.add(puff);
    }
  } else if (pal.style === 'cap') {
    const brim = addShadow(new Mesh(new CylinderGeometry(0.14, 0.15, 0.025, 10, 1, false, -Math.PI * 0.4, Math.PI * 0.8), hairMat));
    brim.position.set(0, 0.08, 0.10);
    headGroup.add(brim);
  }

  // Rounded Arms (shoulder ball + tapered sleeve + cuff + hand)
  function makeArm(side) {
    const arm = new Group();
    arm.position.set(side * 0.205, 0.37, 0);
    const shoulder = addShadow(new Mesh(new SphereGeometry(0.056, 8, 6), mat(pal.shirt, 0.78)));
    const sleeve = addShadow(new Mesh(new CylinderGeometry(0.048, 0.042, 0.26, 8), mat(pal.shirt, 0.78)));
    sleeve.position.y = -0.13;
    const hand = addShadow(new Mesh(new SphereGeometry(0.046, 8, 6), mat(pal.skin, 0.82)));
    hand.position.y = -0.285;
    arm.add(shoulder, sleeve, hand);
    return arm;
  }
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torso.add(leftArm, rightArm);

  // Prop 1: Cute low-poly watering can attached to right hand (visible during watering!)
  const wateringCan = new Group();
  wateringCan.position.set(0.02, -0.31, 0.09);
  wateringCan.visible = false;
  {
    const canMat = mat(0x5DA8D9, 0.45, 0.12);
    const body = addShadow(new Mesh(new CylinderGeometry(0.095, 0.11, 0.18, 8), canMat));
    body.position.y = -0.04;
    const spout = addShadow(new Mesh(new CylinderGeometry(0.018, 0.032, 0.22, 6), canMat));
    spout.position.set(0, -0.02, 0.15);
    spout.rotation.x = Math.PI * 0.36;
    const rose = addShadow(new Mesh(new CylinderGeometry(0.042, 0.02, 0.03, 7), mat(0xE8C458, 0.4, 0.2)));
    rose.position.set(0, 0.045, 0.25);
    rose.rotation.x = Math.PI * 0.36;
    const handle = addShadow(new Mesh(new TorusGeometry(0.075, 0.014, 6, 10, Math.PI * 1.15), canMat));
    handle.rotation.y = Math.PI / 2;
    handle.position.set(0, 0.02, -0.08);
    wateringCan.add(body, spout, rose, handle);
  }
  rightArm.add(wateringCan);

  // Prop 2: Ceramic coffee mug attached to right hand (visible during coffee/water activities!)
  const coffeeCup = new Group();
  coffeeCup.position.set(0, -0.29, 0.06);
  coffeeCup.visible = false;
  {
    const mug = addShadow(new Mesh(new CylinderGeometry(0.045, 0.040, 0.09, 8), mat(0xF6F2EB, 0.5)));
    const coffee = new Mesh(new CylinderGeometry(0.038, 0.038, 0.01, 8), mat(0x7A4F30, 0.4));
    coffee.position.y = 0.042;
    coffeeCup.add(mug, coffee);
  }
  rightArm.add(coffeeCup);

  // Rounded Legs + Sneakers with white soles
  const pantMat = mat(0x47515C, 0.85);
  const shoeMat = mat(0x3B3632, 0.78);
  const soleMat = mat(0xEFECE6, 0.85);
  function makeLeg(side) {
    const leg = new Group();
    leg.position.set(side * 0.082, 0, 0);
    const upper = addShadow(new Mesh(new CylinderGeometry(0.062, 0.052, 0.42, 8), pantMat));
    upper.position.y = -0.21;
    const shoe = addShadow(new Mesh(new BoxGeometry(0.11, 0.075, 0.175), shoeMat));
    shoe.position.set(0, -0.445, 0.032);
    const sole = new Mesh(new BoxGeometry(0.114, 0.022, 0.18), soleMat);
    sole.position.set(0, -0.49, 0.032);
    leg.add(upper, shoe, sole);
    return leg;
  }
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  hips.add(leftLeg, rightLeg);

  return { root, hips, torso, headGroup, leftArm, rightArm, leftLeg, rightLeg, wateringCan, coffeeCup, };
}

// ---------- Refined Sculpted Low-Poly Models for ALL 12 Pets ----------
function addPetEyes(parent, xOff, y, z, r = 0.016) {
  const eMat = mat(0x231F1D, 0.2);
  const eGeo = new SphereGeometry(r, 6, 6);
  const l = new Mesh(eGeo, eMat); l.position.set(-xOff, y, z);
  const rEye = new Mesh(eGeo, eMat); rEye.position.set(xOff, y, z);
  parent.add(l, rEye);
}

function addFourPaws(parent, dx, dz, r, h, col) {
  const pMat = mat(col, 0.85);
  const pGeo = new CylinderGeometry(r, r * 0.9, h, 6);
  for (const [sx, sz] of [[-dx, dz], [dx, dz], [-dx, -dz], [dx, -dz]]) {
    const paw = addShadow(new Mesh(pGeo, pMat));
    paw.position.set(sx, h / 2, sz);
    parent.add(paw);
  }
}

function buildGroundPet(slug) {
  const g = new Group();
  let tail = null;

  if (slug === 'pet_turtle') {
    const dome = addShadow(new Mesh(new DodecahedronGeometry(0.16, 1), mat(0x5E8C58, 0.78)));
    dome.scale.set(1.0, 0.58, 1.22);
    dome.position.y = 0.11;
    const rim = addShadow(new Mesh(new CylinderGeometry(0.165, 0.175, 0.04, 8), mat(0x88A66E, 0.82)));
    rim.scale.set(1.0, 1.0, 1.22);
    rim.position.y = 0.07;
    const head = addShadow(new Mesh(new SphereGeometry(0.062, 8, 6), mat(0x9BB57E, 0.8)));
    head.position.set(0, 0.10, 0.21);
    addPetEyes(head, 0.032, 0.015, 0.048, 0.012);
    addFourPaws(g, 0.12, 0.12, 0.032, 0.07, 0x8BA870);
    g.add(dome, rim, head);
  } else if (slug === 'pet_penguin') {
    const body = addShadow(new Mesh(new SphereGeometry(0.145, 10, 8), mat(0x36404A, 0.72)));
    body.scale.set(0.95, 1.32, 0.90);
    body.position.y = 0.20;
    const belly = addShadow(new Mesh(new SphereGeometry(0.115, 10, 8), mat(0xF5F6F7, 0.8)));
    belly.scale.set(0.85, 1.15, 0.55);
    belly.position.set(0, 0.18, 0.075);
    const head = addShadow(new Mesh(new SphereGeometry(0.105, 10, 8), mat(0x36404A, 0.72)));
    head.position.set(0, 0.36, 0.01);
    addPetEyes(head, 0.045, 0.015, 0.088, 0.015);
    const beak = addShadow(new Mesh(new ConeGeometry(0.032, 0.075, 6), mat(0xE89B38, 0.55)));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.34, 0.115);
    const flipGeo = new BoxGeometry(0.03, 0.15, 0.07);
    const flipL = addShadow(new Mesh(flipGeo, mat(0x36404A, 0.75))); flipL.position.set(-0.145, 0.22, 0); flipL.rotation.z = 0.28;
    const flipR = addShadow(new Mesh(flipGeo, mat(0x36404A, 0.75))); flipR.position.set(0.145, 0.22, 0); flipR.rotation.z = -0.28;
    const footGeo = new BoxGeometry(0.055, 0.025, 0.085);
    const fL = addShadow(new Mesh(footGeo, mat(0xE89B38, 0.7))); fL.position.set(-0.055, 0.015, 0.04);
    const fR = addShadow(new Mesh(footGeo, mat(0xE89B38, 0.7))); fR.position.set(0.055, 0.015, 0.04);
    g.add(body, belly, head, beak, flipL, flipR, fL, fR);
  } else if (slug === 'pet_panda') {
    const body = addShadow(new Mesh(new SphereGeometry(0.155, 10, 8), mat(0xF5F4F0, 0.85)));
    body.scale.set(0.95, 0.88, 1.25);
    body.position.y = 0.18;
    const band = addShadow(new Mesh(new CylinderGeometry(0.152, 0.152, 0.12, 10), mat(0x2B2B2E, 0.85)));
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.18, 0.06);
    const head = addShadow(new Mesh(new SphereGeometry(0.128, 10, 8), mat(0xF5F4F0, 0.85)));
    head.position.set(0, 0.28, 0.19);
    const earGeo = new SphereGeometry(0.045, 8, 6);
    const earMat = mat(0x2B2B2E, 0.85);
    const eL = addShadow(new Mesh(earGeo, earMat)); eL.position.set(-0.095, 0.10, -0.01);
    const eR = addShadow(new Mesh(earGeo, earMat)); eR.position.set(0.095, 0.10, -0.01);
    const patchGeo = new SphereGeometry(0.036, 6, 6);
    const pL = new Mesh(patchGeo, earMat); pL.scale.set(1, 0.8, 0.4); pL.position.set(-0.048, 0.01, 0.115);
    const pR = new Mesh(patchGeo, earMat); pR.scale.set(1, 0.8, 0.4); pR.position.set(0.048, 0.01, 0.115);
    const nose = new Mesh(new SphereGeometry(0.022, 6, 6), earMat); nose.position.set(0, -0.02, 0.128);
    head.add(eL, eR, pL, pR, nose);
    addFourPaws(g, 0.095, 0.12, 0.042, 0.10, 0x2B2B2E);
    tail = addShadow(new Mesh(new SphereGeometry(0.042, 6, 6), mat(0xF5F4F0, 0.85)));
    tail.position.set(0, 0.17, -0.19);
    g.add(body, band, head, tail);
  } else if (slug === 'pet_hedgehog') {
    const quills = addShadow(new Mesh(new DodecahedronGeometry(0.135, 1), mat(0x7B6656, 0.92)));
    quills.scale.set(0.95, 0.82, 1.18);
    quills.position.set(0, 0.11, -0.02);
    const face = addShadow(new Mesh(new ConeGeometry(0.088, 0.14, 8), mat(0xE6D6C2, 0.85)));
    face.rotation.x = Math.PI / 2;
    face.position.set(0, 0.095, 0.14);
    const nose = new Mesh(new SphereGeometry(0.018, 6, 6), mat(0x2B2623, 0.4));
    nose.position.set(0, 0.095, 0.21);
    addPetEyes(g, 0.045, 0.12, 0.13, 0.014);
    addFourPaws(g, 0.07, 0.08, 0.022, 0.05, 0xD4C2AB);
    g.add(quills, face, nose);
  } else if (slug === 'pet_rabbit') {
    const body = addShadow(new Mesh(new SphereGeometry(0.125, 10, 8), mat(0xF3EFE8, 0.85)));
    body.scale.set(0.92, 0.92, 1.18);
    body.position.y = 0.13;
    const head = addShadow(new Mesh(new SphereGeometry(0.095, 10, 8), mat(0xF3EFE8, 0.85)));
    head.position.set(0, 0.22, 0.13);
    addPetEyes(head, 0.044, 0.015, 0.08, 0.014);
    const nose = new Mesh(new SphereGeometry(0.015, 6, 6), mat(0xE89FA6, 0.7));
    nose.position.set(0, -0.01, 0.095);
    const earGeo = new CapsuleGeometry ? new CapsuleGeometry(0.024, 0.11, 4, 6) : new CylinderGeometry(0.024, 0.028, 0.14, 6);
    const eL = addShadow(new Mesh(earGeo, mat(0xF3EFE8, 0.85))); eL.position.set(-0.045, 0.12, -0.01); eL.rotation.z = 0.22;
    const eR = addShadow(new Mesh(earGeo, mat(0xF3EFE8, 0.85))); eR.position.set(0.045, 0.12, -0.01); eR.rotation.z = -0.22;
    head.add(nose, eL, eR);
    tail = addShadow(new Mesh(new SphereGeometry(0.045, 7, 6), mat(0xFFFFFF, 0.9)));
    tail.position.set(0, 0.13, -0.15);
    addFourPaws(g, 0.065, 0.08, 0.026, 0.06, 0xEAE4DC);
    g.add(body, head, tail);
  } else if (slug === 'pet_hamster') {
    const body = addShadow(new Mesh(new SphereGeometry(0.10, 10, 8), mat(0xE2B582, 0.85)));
    body.scale.set(1.05, 0.92, 1.12);
    body.position.y = 0.095;
    const belly = addShadow(new Mesh(new SphereGeometry(0.082, 8, 6), mat(0xF8F0E2, 0.85)));
    belly.position.set(0, 0.08, 0.035);
    const earGeo = new SphereGeometry(0.026, 6, 6);
    const eL = addShadow(new Mesh(earGeo, mat(0xD49D66, 0.85))); eL.position.set(-0.065, 0.165, 0.05);
    const eR = addShadow(new Mesh(earGeo, mat(0xD49D66, 0.85))); eR.position.set(0.065, 0.165, 0.05);
    addPetEyes(g, 0.042, 0.125, 0.098, 0.013);
    g.add(body, belly, eL, eR);
  } else {
    // Refined quadrupeds: cat, dog, shiba, corgi, fox
    const cfg = {
      pet_cat:   { body: 0xE6A15C, belly: 0xF7EBD8, ear: 0xD98B45, len: 1.25, h: 0.17, scale: 0.95, tailLen: 0.24, tailUp: true },
      pet_dog:   { body: 0xDEC087, belly: 0xF2E5C8, ear: 0xC49F62, len: 1.32, h: 0.21, scale: 1.12, tailLen: 0.22, flopEar: true },
      pet_shiba: { body: 0xD99652, belly: 0xF6EFE3, ear: 0xC98340, len: 1.28, h: 0.20, scale: 1.06, tailLen: 0.20, curlTail: true },
      pet_corgi: { body: 0xD98643, belly: 0xF6F2EB, ear: 0xC97635, len: 1.48, h: 0.14, scale: 1.04, tailLen: 0.09, bigEar: true },
      pet_fox:   { body: 0xDE703B, belly: 0xF7F1E8, ear: 0x3A322E, len: 1.32, h: 0.19, scale: 1.04, tailLen: 0.30, foxTail: true },
    }[slug] || { body: 0xE6A15C, belly: 0xF7EBD8, ear: 0xD98B45, len: 1.25, h: 0.17, scale: 0.95, tailLen: 0.22 };

    const s = cfg.scale;
    const body = addShadow(new Mesh(new SphereGeometry(0.115 * s, 10, 8), mat(cfg.body, 0.82)));
    body.scale.set(0.92, 0.88, cfg.len);
    body.position.y = cfg.h;
    const chest = addShadow(new Mesh(new SphereGeometry(0.088 * s, 8, 6), mat(cfg.belly, 0.85)));
    chest.position.set(0, cfg.h - 0.015, 0.10 * s);

    const head = addShadow(new Mesh(new SphereGeometry(0.098 * s, 10, 8), mat(cfg.body, 0.82)));
    head.position.set(0, cfg.h + 0.095 * s, (0.13 * cfg.len) * s);
    const snout = addShadow(new Mesh(new SphereGeometry(0.052 * s, 8, 6), mat(cfg.belly, 0.85)));
    snout.scale.set(0.95, 0.78, 1.15);
    snout.position.set(0, -0.022 * s, 0.082 * s);
    const nose = new Mesh(new SphereGeometry(0.018 * s, 6, 6), mat(0x2B2523, 0.35));
    nose.position.set(0, -0.008 * s, 0.135 * s);
    addPetEyes(head, 0.044 * s, 0.018 * s, 0.082 * s, 0.014 * s);
    head.add(snout, nose);

    if (cfg.flopEar) {
      const eGeo = new BoxGeometry(0.036 * s, 0.09 * s, 0.055 * s);
      const eL = addShadow(new Mesh(eGeo, mat(cfg.ear, 0.85))); eL.position.set(-0.092 * s, 0.01 * s, 0); eL.rotation.z = 0.25;
      const eR = addShadow(new Mesh(eGeo, mat(cfg.ear, 0.85))); eR.position.set(0.092 * s, 0.01 * s, 0); eR.rotation.z = -0.25;
      head.add(eL, eR);
    } else {
      const eH = cfg.bigEar ? 0.105 * s : 0.075 * s;
      const eGeo = new ConeGeometry(0.038 * s, eH, 5);
      const eL = addShadow(new Mesh(eGeo, mat(cfg.ear, 0.85))); eL.position.set(-0.062 * s, 0.095 * s, 0); eL.rotation.z = 0.18;
      const eR = addShadow(new Mesh(eGeo, mat(cfg.ear, 0.85))); eR.position.set(0.062 * s, 0.095 * s, 0); eR.rotation.z = -0.18;
      head.add(eL, eR);
    }

    // Articulated tail pivot for gentle wagging
    tail = new Group();
    tail.position.set(0, cfg.h + 0.03, -(0.125 * cfg.len) * s);
    if (cfg.foxTail) {
      const tMain = addShadow(new Mesh(new ConeGeometry(0.058 * s, cfg.tailLen * s, 6), mat(cfg.body, 0.85)));
      tMain.rotation.x = -Math.PI * 0.42;
      tMain.position.set(0, 0.03, -0.11 * s);
      const tTip = addShadow(new Mesh(new SphereGeometry(0.044 * s, 6, 6), mat(0xFAF6F0, 0.85)));
      tTip.position.set(0, 0.06, -0.23 * s);
      tail.add(tMain, tTip);
    } else if (cfg.curlTail) {
      const tCurl = addShadow(new Mesh(new TorusGeometry(0.055 * s, 0.022 * s, 6, 8, Math.PI * 1.4), mat(cfg.body, 0.85)));
      tCurl.rotation.y = Math.PI / 2;
      tCurl.position.set(0, 0.06 * s, -0.02);
      tail.add(tCurl);
    } else {
      const tCyl = addShadow(new Mesh(new CylinderGeometry(0.018 * s, 0.026 * s, cfg.tailLen * s, 6), mat(cfg.body, 0.85)));
      tCyl.rotation.x = cfg.tailUp ? -0.35 : -0.85;
      tCyl.position.set(0, cfg.tailLen * 0.4 * s, -cfg.tailLen * 0.25 * s);
      tail.add(tCyl);
    }

    addFourPaws(g, 0.068 * s, 0.095 * cfg.len * s, 0.028 * s, Math.max(0.07, cfg.h - 0.06), cfg.belly);
    g.add(body, chest, head, tail);
  }
  g.userData.tail = tail;
  return g;
}

// Refined Scarlet Macaw Parrot with TWO articulated wings that spread & flap while flying
function buildParrot() {
  const g = new Group();
  const body = addShadow(new Mesh(new SphereGeometry(0.105, 10, 8), mat(0xDF483B, 0.72)));
  body.scale.set(0.85, 0.92, 1.35);
  g.add(body);

  const head = addShadow(new Mesh(new SphereGeometry(0.082, 10, 8), mat(0xE85345, 0.72)));
  head.position.set(0, 0.08, 0.12);
  const facePatch = new Mesh(new SphereGeometry(0.055, 8, 6), mat(0xFAF5EC, 0.8));
  facePatch.scale.set(1.12, 0.72, 0.85);
  facePatch.position.set(0, 0.005, 0.032);
  addPetEyes(head, 0.052, 0.018, 0.045, 0.013);
  head.add(facePatch);
  g.add(head);

  const beak = addShadow(new Mesh(new ConeGeometry(0.032, 0.085, 6), mat(0xF0C34A, 0.5)));
  beak.rotation.x = Math.PI * 0.58;
  beak.position.set(0, 0.065, 0.215);
  g.add(beak);

  const tail = addShadow(new Mesh(new BoxGeometry(0.075, 0.018, 0.28), mat(0x3679C2, 0.75)));
  tail.position.set(0, -0.045, -0.22);
  tail.rotation.x = -0.18;
  g.add(tail);

  function makeWing(side) {
    const pivot = new Group();
    pivot.position.set(side * 0.075, 0.035, 0.02);
    const inner = addShadow(new Mesh(new BoxGeometry(0.26, 0.022, 0.15), mat(0xF2BE3B, 0.72)));
    inner.position.set(side * 0.13, 0, -0.01);
    const tip = addShadow(new Mesh(new BoxGeometry(0.20, 0.018, 0.11), mat(0x3878C2, 0.72)));
    tip.position.set(side * 0.32, 0, -0.03);
    pivot.add(inner, tip);
    return pivot;
  }
  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  g.add(leftWing, rightWing);

  return { group: g, leftWing, rightWing };
}

// ---------- Crop 3D Growth Stages along Elongated Rectangular Beds (3 lush plants per bed) ----------
function buildCropGroup(cropKey, stage) {
  const g = new Group();
  if (!cropKey || stage <= 0) return g;

  // 3 tidy plants lined up along the 3.8m x 1.38m rectangular raised bed
  const offsets = [
    [-1.18, 0], [0, 0], [1.18, 0],
  ];

  if (stage === 1) {
    const moundMat = mat(0x5A3D29, 0.95);
    const leafMat = mat(0x7CC468, 0.8);
    for (const [ox, oz] of offsets) {
      for (const rz of [-0.22, 0.22]) {
        const m = addShadow(new Mesh(new ConeGeometry(0.13, 0.07, 6), moundMat), false, true);
        m.position.set(ox, 0.22, oz + rz);
        const l1 = addShadow(new Mesh(new BoxGeometry(0.10, 0.03, 0.05), leafMat));
        l1.position.set(ox - 0.04, 0.29, oz + rz);
        l1.rotation.z = 0.45;
        const l2 = addShadow(new Mesh(new BoxGeometry(0.10, 0.03, 0.05), leafMat));
        l2.position.set(ox + 0.04, 0.29, oz + rz);
        l2.rotation.z = -0.45;
        g.add(m, l1, l2);
      }
    }
    return g;
  }

  if (stage === 2) {
    const green = cropKey === 'lettuce' ? 0x6BBF64 : cropKey === 'radish' ? 0x5BA35B : cropKey === 'tomato' ? 0x4E8F52 : cropKey === 'corn' ? 0x6FAE4A : cropKey === 'eggplant' ? 0x5C9A5A : 0x569A58;
    const leafMat = mat(green, 0.82);
    for (const [ox, oz] of offsets) {
      if (cropKey === 'tomato') {
        const stake = addShadow(new Mesh(new CylinderGeometry(0.02, 0.02, 0.68, 6), mat(0xA67F54, 0.9)));
        stake.position.set(ox, 0.50, oz);
        const bush = addShadow(new Mesh(new DodecahedronGeometry(0.20, 0), leafMat));
        bush.position.set(ox, 0.40, oz);
        g.add(stake, bush);
      } else if (cropKey === 'corn') {
        // 玉米苗：一根直立的茎 + 两侧细长叶片
        const stalk = addShadow(new Mesh(new CylinderGeometry(0.025, 0.035, 0.62, 6), mat(0x7FB356, 0.85)));
        stalk.position.set(ox, 0.50, oz);
        g.add(stalk);
        for (const sd of [-1, 1]) {
          const leaf = addShadow(new Mesh(new ConeGeometry(0.06, 0.42, 4), leafMat));
          leaf.position.set(ox + sd * 0.13, 0.50, oz);
          leaf.rotation.z = -sd * 0.85;
          leaf.scale.set(1, 1, 0.35);
          g.add(leaf);
        }
      } else if (cropKey === 'eggplant') {
        const bush = addShadow(new Mesh(new DodecahedronGeometry(0.19, 0), leafMat));
        bush.scale.set(1.1, 0.85, 1.1);
        bush.position.set(ox, 0.38, oz);
        g.add(bush);
      } else if (cropKey === 'radish') {
        for (let i = 0; i < 4; i++) {
          const leaf = addShadow(new Mesh(new ConeGeometry(0.08, 0.28, 5), leafMat));
          const a = (i / 4) * Math.PI * 2;
          leaf.position.set(ox + Math.cos(a) * 0.07, 0.34, oz + Math.sin(a) * 0.07);
          leaf.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
          g.add(leaf);
        }
      } else {
        const rosette = addShadow(new Mesh(new DodecahedronGeometry(0.21, 0), leafMat));
        rosette.scale.set(1.15, 0.68, 1.15);
        rosette.position.set(ox, 0.30, oz);
        g.add(rosette);
        if (cropKey === 'strawberry') {
          const fl = new Mesh(new SphereGeometry(0.035, 6, 6), mat(0xFAF8F0, 0.6));
          fl.position.set(ox + 0.09, 0.39, oz + 0.06);
          g.add(fl);
        }
      }
    }
    return g;
  }

  // Stage 3: mature harvestable crops + floating golden ready beacon
  for (const [ox, oz] of offsets) {
    if (cropKey === 'lettuce') {
      const outer = addShadow(new Mesh(new DodecahedronGeometry(0.28, 0), mat(0x63B55C, 0.8)));
      outer.scale.set(1.14, 0.72, 1.14);
      outer.position.set(ox, 0.33, oz);
      const inner = addShadow(new Mesh(new DodecahedronGeometry(0.18, 0), mat(0x98DA7A, 0.75)));
      inner.position.set(ox, 0.41, oz);
      g.add(outer, inner);
    } else if (cropKey === 'radish') {
      const root = addShadow(new Mesh(new DodecahedronGeometry(0.18, 1), mat(0xDC535C, 0.68)));
      root.position.set(ox, 0.28, oz);
      g.add(root);
      const leafMat = mat(0x559E56, 0.82);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const leaf = addShadow(new Mesh(new ConeGeometry(0.08, 0.30, 5), leafMat));
        leaf.position.set(ox + Math.cos(a) * 0.08, 0.48, oz + Math.sin(a) * 0.08);
        leaf.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
        g.add(leaf);
      }
    } else if (cropKey === 'tomato') {
      const stake = addShadow(new Mesh(new CylinderGeometry(0.022, 0.022, 0.84, 6), mat(0x9D754A, 0.9)));
      stake.position.set(ox, 0.58, oz);
      const vine = addShadow(new Mesh(new DodecahedronGeometry(0.25, 0), mat(0x498C4E, 0.82)));
      vine.scale.set(1.0, 1.25, 1.0);
      vine.position.set(ox, 0.50, oz);
      g.add(stake, vine);
      const fruitMat = mat(0xDF4234, 0.42);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        const tom = addShadow(new Mesh(new SphereGeometry(0.072, 8, 6), fruitMat));
        tom.position.set(ox + Math.cos(a) * 0.19, 0.44 + (i % 2) * 0.14, oz + Math.sin(a) * 0.19);
        g.add(tom);
      }
    } else if (cropKey === 'corn') {
      // 成熟玉米：高高的茎、修长叶片、金黄玉米棒 + 绿色苞叶
      const stalk = addShadow(new Mesh(new CylinderGeometry(0.03, 0.045, 1.05, 6), mat(0x86B84E, 0.85)));
      stalk.position.set(ox, 0.72, oz);
      g.add(stalk);
      for (let i = 0; i < 4; i++) {
        const sd = i % 2 ? 1 : -1;
        const leaf = addShadow(new Mesh(new ConeGeometry(0.07, 0.56, 4), mat(0x5E9E42, 0.82)));
        leaf.position.set(ox + sd * 0.18, 0.62 + i * 0.14, oz + (i < 2 ? 0.05 : -0.05));
        leaf.rotation.z = -sd * 1.05;
        leaf.scale.set(1, 1, 0.3);
        g.add(leaf);
      }
      const husk = addShadow(new Mesh(new ConeGeometry(0.075, 0.30, 6), mat(0x78B356, 0.8)));
      husk.position.set(ox + 0.09, 0.78, oz + 0.04);
      husk.rotation.z = -0.35;
      const cob = addShadow(new Mesh(new CylinderGeometry(0.045, 0.038, 0.24, 8), mat(0xF2C744, 0.5)));
      cob.position.set(ox + 0.105, 0.82, oz + 0.06);
      cob.rotation.z = -0.35;
      const tassel = addShadow(new Mesh(new ConeGeometry(0.05, 0.16, 5), mat(0xE8D49A, 0.8)));
      tassel.position.set(ox, 1.31, oz);
      g.add(husk, cob, tassel);
    } else if (cropKey === 'eggplant') {
      // 成熟茄子：深绿叶片丛 + 深紫亮面茄子 + 绿色萼片
      const bush = addShadow(new Mesh(new DodecahedronGeometry(0.26, 0), mat(0x4C8C4C, 0.82)));
      bush.scale.set(1.15, 0.8, 1.15);
      bush.position.set(ox, 0.36, oz);
      g.add(bush);
      const fruitMat = mat(0x5B2A86, 0.28, 0.08);
      const calyxMat = mat(0x5E9A4E, 0.8);
      for (let i = 0; i < 2; i++) {
        const sd = i ? 1 : -1;
        const fruit = addShadow(new Mesh(new SphereGeometry(0.085, 8, 6), fruitMat));
        fruit.scale.set(0.85, 1.55, 0.85);
        fruit.position.set(ox + sd * 0.17, 0.27, oz + 0.12);
        fruit.rotation.z = sd * 0.25;
        const calyx = addShadow(new Mesh(new ConeGeometry(0.06, 0.07, 5), calyxMat));
        calyx.position.set(ox + sd * 0.15, 0.41, oz + 0.12);
        calyx.rotation.z = Math.PI + sd * 0.25;
        g.add(fruit, calyx);
      }
    } else if (cropKey === 'strawberry') {
      const bush = addShadow(new Mesh(new DodecahedronGeometry(0.25, 0), mat(0x4F9654, 0.82)));
      bush.scale.set(1.15, 0.75, 1.15);
      bush.position.set(ox, 0.32, oz);
      g.add(bush);
      const berryMat = mat(0xE03C5C, 0.48);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const b = addShadow(new Mesh(new ConeGeometry(0.06, 0.11, 6), berryMat));
        b.rotation.x = Math.PI;
        b.position.set(ox + Math.cos(a) * 0.18, 0.32, oz + Math.sin(a) * 0.18);
        g.add(b);
      }
    }
  }

  const beacon = new Mesh(
    new OctahedronGeometry(0.12, 0),
    mat(0xF5CE4E, 0.25, 0.1, { emissive: 0xF5C23B, emissiveIntensity: 0.45 })
  );
  beacon.position.set(0, 1.12, 0);
  beacon.userData.isReadyBeacon = true;
  g.add(beacon);

  return g;
}

// 停靠收翅：翅膀绕竖直轴转到朝后（-Z），并略微内收贴住身体
function foldWings(par, k) {
  par.leftWing.rotation.y = MathUtils.lerp(par.leftWing.rotation.y, -Math.PI / 2 + 0.10, k);
  par.rightWing.rotation.y = MathUtils.lerp(par.rightWing.rotation.y, Math.PI / 2 - 0.10, k);
  par.leftWing.rotation.z = MathUtils.lerp(par.leftWing.rotation.z, -0.12, k);
  par.rightWing.rotation.z = MathUtils.lerp(par.rightWing.rotation.z, 0.12, k);
  par.folded = Math.abs(par.leftWing.rotation.y) > 1.2;
}

// 白板画面（对照 2D office.js whiteboard）：蓝色波浪线、两条粉色横线、三张便利贴
let wbTex = null;
function whiteboardTexture() {
  if (wbTex) return wbTex;
  const c = document.createElement('canvas');
  c.width = 768; c.height = 420;
  const g = c.getContext('2d');
  g.fillStyle = '#FCFDFD'; g.fillRect(0, 0, c.width, c.height);
  g.lineCap = 'round';
  g.strokeStyle = '#6F87A6'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(40, 118); g.bezierCurveTo(80, 82, 112, 138, 152, 113); g.bezierCurveTo(190, 90, 214, 128, 246, 108); g.stroke();
  g.strokeStyle = '#C48C7E'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(40, 232); g.lineTo(172, 232); g.stroke();
  g.beginPath(); g.moveTo(40, 304); g.lineTo(132, 304); g.stroke();
  const note = (x, y, w, col, rot) => {
    g.save(); g.translate(x + w / 2, y + w / 2); g.rotate(rot);
    g.fillStyle = 'rgba(60,50,40,.10)'; g.fillRect(-w / 2 + 3, -w / 2 + 4, w, w);
    g.fillStyle = col; g.fillRect(-w / 2, -w / 2, w, w);
    g.strokeStyle = 'rgba(90,80,70,.28)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-w * 0.3, -w * 0.08); g.lineTo(w * 0.3, -w * 0.08); g.moveTo(-w * 0.3, w * 0.14); g.lineTo(w * 0.15, w * 0.14); g.stroke();
    g.restore();
  };
  note(476, 72, 66, '#F3D98B', -0.07);
  note(604, 92, 60, '#BFD7C4', 0.05);
  note(530, 232, 66, '#F2C3C0', -0.03);
  wbTex = new CanvasTexture(c);
  wbTex.colorSpace = SRGBColorSpace;
  wbTex.anisotropy = 4;
  return wbTex;
}

// ---------- Main Scene3D Controller ----------
let inst = null;

function createScene3D(container, opts = {}) {
  const onPlotClick = opts.onPlotClick || (() => {});
  const onDeskClick = opts.onDeskClick || (() => {});
  const onPersonMenu = opts.onPersonMenu || opts.onPersonClick || (() => {});

  container.innerHTML = '';
  const hud = document.createElement('div');
  hud.className = 's3d-hud';
  container.appendChild(hud);

  const w = Math.max(320, container.clientWidth || window.innerWidth);
  const h = Math.max(240, container.clientHeight || window.innerHeight - 56);

  const scene = new Scene();
  scene.background = new Color(0xDCE8E2);
  scene.fog = new Fog(0xDCE8E2, 40, 86);

  const camera = new PerspectiveCamera(38, w / h, 0.1, 160);
  camera.position.set(1.5, 16.5, 22.0);

  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = SRGBColorSpace;
  container.insertBefore(renderer.domElement, hud);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.44;
  controls.minPolarAngle = Math.PI * 0.12;
  controls.minDistance = 8.0;
  controls.maxDistance = 48;
  controls.target.set(-0.5, 0.4, 0.0);
  controls.update();

  // Lighting
  const hemi = new HemisphereLight(0xFFFDF5, 0x99AE8F, 0.85);
  scene.add(hemi);

  const sun = new DirectionalLight(0xFFF4DF, 1.32);
  sun.position.set(16, 26, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 1024;
  sun.shadow.mapSize.height = 1024;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 75;
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -20;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const indoorLight = new PointLight(0xFFE7BD, 0.6, 26, 1.4);
  indoorLight.position.set(-7.5, 3.6, 0);
  scene.add(indoorLight);

  // Outer lush sage lawn
  const lawn = addShadow(new Mesh(new BoxGeometry(52, 0.4, 34), mat(0xC0D3AE, 0.95)), false, true);
  lawn.position.set(-1.5, -0.2, 0);
  scene.add(lawn);

  // Outdoor static garden shell (right of X = 0, x: 2.2..13.8, z: -5.2..5.2)
  const gardenStatic = new Group();
  scene.add(gardenStatic);
  {
    const stoneMat = mat(0xDCD5C7, 0.92);
    for (const [sx, sz, r] of [[0.55, 0, 0.42], [1.25, 0.08, 0.38], [1.95, -0.04, 0.40], [2.6, 0, 0.36]]) {
      const st = addShadow(new Mesh(new CylinderGeometry(r, r * 1.05, 0.06, 7), stoneMat), false, true);
      st.position.set(sx, 0.03, sz);
      gardenStatic.add(st);
    }

    const gardenGround = addShadow(new Mesh(new BoxGeometry(11.6, 0.05, 10.4), mat(0xD5CDB9, 0.95)), false, true);
    gardenGround.position.set(8.0, 0.025, 0);
    gardenStatic.add(gardenGround);

    const fenceMat = mat(0xB88E63, 0.88);
    function addFenceRun(x1, z1, x2, z2) {
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const posts = Math.max(2, Math.round(len / 1.8) + 1);
      for (let i = 0; i < posts; i++) {
        const t = i / (posts - 1);
        const post = addShadow(new Mesh(new BoxGeometry(0.12, 0.82, 0.12), fenceMat));
        post.position.set(x1 + dx * t, 0.41, z1 + dz * t);
        gardenStatic.add(post);
      }
      for (const ry of [0.28, 0.62]) {
        const rail = addShadow(new Mesh(new BoxGeometry(0.07, 0.09, len), fenceMat));
        rail.position.set((x1 + x2) / 2, ry, (z1 + z2) / 2);
        rail.rotation.y = angle;
        gardenStatic.add(rail);
      }
    }
    addFenceRun(2.2, -5.2, 13.8, -5.2);
    addFenceRun(13.8, -5.2, 13.8, 5.2);
    addFenceRun(2.2, 5.2, 13.8, 5.2);
    addFenceRun(2.2, -5.2, 2.2, -1.15);
    addFenceRun(2.2, 1.15, 2.2, 5.2);

    function buildOutdoorTree(x, z, s = 1) {
      const g = new Group();
      g.position.set(x, 0, z);
      const trunk = addShadow(new Mesh(new CylinderGeometry(0.14 * s, 0.20 * s, 1.1 * s, 6), mat(0x8B6647, 0.9)));
      trunk.position.y = 0.55 * s;
      const c1 = addShadow(new Mesh(new DodecahedronGeometry(0.85 * s, 0), mat(0x6D9F68, 0.85)));
      c1.position.y = 1.55 * s;
      const c2 = addShadow(new Mesh(new DodecahedronGeometry(0.62 * s, 0), mat(0x7FB176, 0.85)));
      c2.position.set(0.32 * s, 2.05 * s, 0.15 * s);
      g.add(trunk, c1, c2);
      return g;
    }
    gardenStatic.add(buildOutdoorTree(15.4, -5.5, 1.15));
    gardenStatic.add(buildOutdoorTree(15.6, 4.6, 1.0));
    gardenStatic.add(buildOutdoorTree(1.8, -6.8, 0.95));
  }

  // ---------- 8 Elongated Rectangular Raised Soil Plots ----------
  const plotGroup = new Group();
  scene.add(plotGroup);
  const plotEntries = new Map();
  const plotClickables = [];

  const frameWoodMat = mat(0xA67C52, 0.88);
  const drySoilMat = mat(0x6B4B34, 0.96);
  const dryFurrowMat = mat(0x5A3E2A, 0.96);
  const wetSoilMat = mat(0x432C1C, 0.52, 0.06);
  const wetFurrowMat = mat(0x362315, 0.50, 0.06);

  for (const ps of PLOT_SLOTS) {
    const pg = new Group();
    pg.position.set(ps.x, 0.05, ps.z);

    // Elongated rectangular cedar wooden frame (3.8m x 1.38m)
    const border = addShadow(new Mesh(new BoxGeometry(PLOT_W, 0.20, PLOT_D), frameWoodMat));
    border.position.y = 0.10;
    pg.add(border);

    // Soil bed inside frame
    const soil = addShadow(new Mesh(new BoxGeometry(PLOT_W - 0.20, 0.16, PLOT_D - 0.20), drySoilMat), false, true);
    soil.position.y = 0.13;
    pg.add(soil);

    // 2 neat parallel long furrow ridges
    const furrows = [];
    for (const fz of [-0.28, 0.28]) {
      const ridge = addShadow(new Mesh(new BoxGeometry(PLOT_W - 0.34, 0.05, 0.22), dryFurrowMat), false, true);
      ridge.position.set(0, 0.22, fz);
      pg.add(ridge);
      furrows.push(ridge);
    }

    // Rectangular hover highlight frame
    const ringGeo = new EdgesGeometry(new BoxGeometry(PLOT_W + 0.12, 0.04, PLOT_D + 0.12));
    const ring = new LineSegments(ringGeo, new LineBasicMaterial({ color: 0xF2C94C }));
    ring.position.y = 0.24;
    ring.visible = false;
    pg.add(ring);

    const hit = new Mesh(new BoxGeometry(PLOT_W + 0.1, 0.85, PLOT_D + 0.1), new MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.42;
    hit.userData.plotId = ps.plotId;
    pg.add(hit);
    plotClickables.push(hit);

    const cropHolder = new Group();
    pg.add(cropHolder);

    plotGroup.add(pg);
    plotEntries.set(ps.plotId, { slot: ps, group: pg, soil, furrows, ring, cropHolder, data: null, sig: '' });
  }

  // ---------- Dynamic Indoor Room (matches 2D Scenes + Geo + Skins 100%) ----------
  const indoorGroup = new Group();
  scene.add(indoorGroup);
  let sunGroups = [];
  let sunLevel = 1, sunDusk = false;

  let currentRoom = {
    W: 16,
    D: 9,
    sceneId: null,
    skin: null,
    theme: null,
    geo: null,
    seats: [],       // [{ id, x, z, face, yaw, monitorMat, decorHolder }]
    deskClickables: [],
    coffeePos: null,
    sig: '',
  };

  function to3X(x, W) { return x - W; }
  function to3Z(y, D) { return y - D / 2; }

  function rebuildIndoorRoom(sceneDef, theme, facilities) {
    indoorGroup.clear();
    currentRoom.seats = [];
    currentRoom.deskClickables = [];

    const W = sceneDef.W || 16;
    const D = sceneDef.D || 9;
    currentRoom.W = W;
    currentRoom.D = D;
    currentRoom.theme = theme;
    sunGroups = [];
    indoorLight.position.set(-W * 0.5, 3.6, 0);

    const geo = (window.Geo && window.Geo.build) ? window.Geo.build(sceneDef, new Set(Object.keys(facilities || {}))) : null;
    currentRoom.geo = geo;

    // Floor with 2D theme color & plank/tile lines
    const floorMesh = addShadow(new Mesh(new BoxGeometry(W, 0.14, D), mat(theme.floor[0], 0.86)), false, true);
    floorMesh.position.set(-W / 2, 0.07, 0);
    indoorGroup.add(floorMesh);

    const lineMat = mat(theme.line || theme.floor[1], 0.92);
    for (let y = 1.5; y < D; y += 1.5) {
      const strip = new Mesh(new BoxGeometry(W - 0.1, 0.01, 0.035), lineMat);
      strip.position.set(-W / 2, 0.148, to3Z(y, D));
      indoorGroup.add(strip);
    }

    // Back wall (y = 0 → Z = -D/2) & Left wall (x = 0 → X = -W) using exact 2D theme colors
    const wallBMat = mat(theme.wallB[0], 0.9);
    const wallLMat = mat(theme.wallL[0], 0.9);
    const trimMat = mat(theme.trim || 0xC4A47C, 0.82);
    const wallH = 3.3;

    const backWall = addShadow(new Mesh(new BoxGeometry(W + 0.24, wallH, 0.22), wallBMat));
    backWall.position.set(-W / 2, wallH / 2 + 0.07, -D / 2);
    const leftWall = addShadow(new Mesh(new BoxGeometry(0.22, wallH, D + 0.24), wallLMat));
    leftWall.position.set(-W, wallH / 2 + 0.07, 0);
    const frontCurb = addShadow(new Mesh(new BoxGeometry(W + 0.24, 0.22, 0.18), trimMat));
    frontCurb.position.set(-W / 2, 0.16, D / 2);

    // Baseboard trims along back & left walls
    const bbBack = new Mesh(new BoxGeometry(W, 0.16, 0.26), trimMat);
    bbBack.position.set(-W / 2, 0.22, -D / 2);
    const bbLeft = new Mesh(new BoxGeometry(0.26, 0.16, D), trimMat);
    bbLeft.position.set(-W, 0.22, 0);
    indoorGroup.add(backWall, leftWall, frontCurb, bbBack, bbLeft);

    // 窗外阳光：斜射进室内的柔和光束 + 地面上的暖色光斑（白天/黄昏显示，夜里隐藏）
    const addWindowSunlight = (left, along, ww, W, D) => {
      const grp = new Group();
      grp.userData.sunlight = true;
      const patchLen = 2.3, shift = 0.55;
      const lx0 = -W + 0.14, bz0 = -D / 2 + 0.14;
      const patchMat = new MeshBasicMaterial({ color: 0xFFF1C4, transparent: true, opacity: 0.26, depthWrite: false, side: DoubleSide });
      const shaftMat = new MeshBasicMaterial({ color: 0xFFE9AE, transparent: true, opacity: 0.075, depthWrite: false, side: DoubleSide });
      const hw = ww / 2 - 0.1;
      // 地面光斑（梯形，向室内斜向铺开），略高于地板避免共面
      const pg = new BufferGeometry();
      const y0 = 0.152;
      const verts = left
        ? [lx0, y0, along - hw, lx0, y0, along + hw, lx0 + patchLen, y0, along + hw + shift, lx0 + patchLen, y0, along - hw + shift]
        : [along - hw, y0, bz0, along + hw, y0, bz0, along + hw + shift, y0, bz0 + patchLen, along - hw + shift, y0, bz0 + patchLen];
      pg.setAttribute('position', new Float32BufferAttribute(verts, 3));
      pg.setIndex([0, 2, 1, 0, 3, 2]);
      grp.add(new Mesh(pg, patchMat));
      // 光束：从窗顶斜落到地面光斑远端的两片半透明面
      const topY = 2.62, botY = 0.16;
      const sg = new BufferGeometry();
      const sv = [];
      for (const side of [-1, 1]) {
        const a = along + side * hw;
        if (left) sv.push(lx0, topY, a, lx0, botY, a, lx0 + patchLen, botY, a + shift, lx0, topY, a, lx0 + patchLen, botY, a + shift, lx0 + patchLen * 0.85, topY, a + shift * 0.85);
        else sv.push(a, topY, bz0, a, botY, bz0, a + shift, botY, bz0 + patchLen, a, topY, bz0, a + shift, botY, bz0 + patchLen, a + shift * 0.85, topY, bz0 + patchLen * 0.85);
      }
      sg.setAttribute('position', new Float32BufferAttribute(sv, 3));
      const shaft = new Mesh(sg, shaftMat);
      shaft.renderOrder = 2;
      grp.add(shaft);
      grp.userData.patchMat = patchMat;
      grp.userData.shaftMat = shaftMat;
      indoorGroup.add(grp);
      sunGroups.push(grp);
    };

    // Windows matching sceneDef.windows
    const glassMat = new MeshStandardMaterial({ color: 0xD7ECF2, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.45 });
    const frameMat = mat(theme.frame || '#FFFFFF', 0.72);
    for (const win of (sceneDef.windows || [])) {
      const ww = win.w || 2.0;
      if (win.wall === 'left') {
        const wz = to3Z(win.at + ww / 2, D);
        const fr = addShadow(new Mesh(new BoxGeometry(0.26, 1.45, ww), frameMat));
        fr.position.set(-W, 2.0, wz);
        const pn = new Mesh(new BoxGeometry(0.28, 1.25, ww - 0.18), glassMat);
        pn.position.set(-W, 2.0, wz);
        indoorGroup.add(fr, pn);
        addWindowSunlight(true, wz, ww, W, D);
      } else {
        const wx = to3X(win.at + ww / 2, W);
        const fr = addShadow(new Mesh(new BoxGeometry(ww, 1.45, 0.26), frameMat));
        fr.position.set(wx, 2.0, -D / 2);
        const pn = new Mesh(new BoxGeometry(ww - 0.18, 1.25, 0.28), glassMat);
        pn.position.set(wx, 2.0, -D / 2);
        indoorGroup.add(fr, pn);
        addWindowSunlight(false, wx, ww, W, D);
      }
    }

    // Right glass wall (X = 0) separating indoor study room & outdoor garden, with open doorway Z = -1.1..1.1
    const doorHalf = 1.1;
    const northLen = Math.max(0.5, D / 2 - doorHalf);
    const southLen = Math.max(0.5, D / 2 - doorHalf);
    for (const [zPos, len] of [[-(doorHalf + northLen / 2), northLen], [doorHalf + southLen / 2, southLen]]) {
      const gWall = new Mesh(new BoxGeometry(0.08, wallH - 0.2, len), glassMat);
      gWall.position.set(0, wallH / 2 + 0.05, zPos);
      const topBeam = addShadow(new Mesh(new BoxGeometry(0.16, 0.16, len), trimMat));
      topBeam.position.set(0, wallH, zPos);
      const botBeam = addShadow(new Mesh(new BoxGeometry(0.16, 0.20, len), trimMat));
      botBeam.position.set(0, 0.16, zPos);
      indoorGroup.add(gWall, topBeam, botBeam);
    }
    const doorTop = addShadow(new Mesh(new BoxGeometry(0.20, 0.20, doorHalf * 2 + 0.2), trimMat));
    doorTop.position.set(0, wallH, 0);
    indoorGroup.add(doorTop);

    // Decorative props from sceneDef.props (rugs, potted plants, floor lamps)
    for (const prop of (sceneDef.props || [])) {
      if (prop.type === 'rug') {
        const rugCol = theme.skin ? theme.rug : (prop.color && prop.color.startsWith('#') ? prop.color : theme.rug);
        const rug = addShadow(new Mesh(new BoxGeometry(prop.w, 0.02, prop.d), mat(rugCol, 0.95)), false, true);
        rug.position.set(to3X(prop.x + prop.w / 2, W), 0.155, to3Z(prop.y + prop.d / 2, D));
        indoorGroup.add(rug);
      } else if (prop.type === 'plant') {
        const sc = (prop.size || 1.0) * 0.72;
        const pg = new Group();
        pg.position.set(to3X(prop.x, W), 0.14, to3Z(prop.y, D));
        const pot = addShadow(new Mesh(new CylinderGeometry(0.20 * sc, 0.15 * sc, 0.34 * sc, 8), mat(0xD8C5AF, 0.85)));
        pot.position.y = 0.17 * sc;
        const trunk = addShadow(new Mesh(new CylinderGeometry(0.04 * sc, 0.055 * sc, 0.58 * sc, 6), mat(0x8A6748, 0.9)));
        trunk.position.y = 0.55 * sc;
        const crown = addShadow(new Mesh(new DodecahedronGeometry(0.36 * sc, 0), mat(0x639468, 0.82)));
        crown.position.y = 0.95 * sc;
        pg.add(pot, trunk, crown);
        indoorGroup.add(pg);
      } else if (prop.type === 'floorlamp') {
        const lg = new Group();
        lg.position.set(to3X(prop.x, W), 0.14, to3Z(prop.y, D));
        const pole = addShadow(new Mesh(new CylinderGeometry(0.025, 0.03, 1.45, 6), mat(theme.leg[0], 0.6)));
        pole.position.y = 0.72;
        const shade = addShadow(new Mesh(new ConeGeometry(0.22, 0.24, 8), mat(0xF6EBCE, 0.5, 0, { emissive: 0xF5E0A8, emissiveIntensity: 0.3 })));
        shade.position.y = 1.48;
        lg.add(pole, shade);
        indoorGroup.add(lg);
      }
    }

    // Facilities from sceneDef.fac (coffee bar, water dispenser, bookshelf, whiteboard, sofa, meeting table, foosball)
    const fac = sceneDef.fac || {};
    const ownedFac = facilities || {};
    const wallPos = (f, len, depth) => {
      if (f.wall === 'left') return { x: to3X(depth / 2 + 0.12, W), z: to3Z(f.at + len / 2, D), rotY: Math.PI / 2 };
      return { x: to3X(f.at + len / 2, W), z: to3Z(depth / 2 + 0.12, D), rotY: 0 };
    };

    if (fac.coffee) {
      const p = wallPos(fac.coffee, 1.6, 0.62);
      currentRoom.coffeePos = new Vector3(p.x, 0.14, p.z);
      const cg = new Group();
      cg.position.set(p.x, 0.14, p.z);
      cg.rotation.y = p.rotY;
      const counter = addShadow(new Mesh(new BoxGeometry(1.55, 0.84, 0.56), mat(theme.desk[0], 0.8)));
      counter.position.y = 0.42;
      const machine = addShadow(new Mesh(new BoxGeometry(0.46, 0.42, 0.34), mat(ownedFac.coffee ? 0x3A3F45 : 0x5A5E63, 0.45, 0.25)));
      machine.position.set(-0.35, 1.05, -0.04);
      const accent = new Mesh(new BoxGeometry(0.48, 0.06, 0.36), mat(theme.accent || 0x7E9A86, 0.5));
      accent.position.set(-0.35, 1.24, -0.04);
      const mug1 = addShadow(new Mesh(new CylinderGeometry(0.045, 0.04, 0.09, 7), mat(0xF6F2EB, 0.5)));
      mug1.position.set(0.28, 0.885, 0.06);
      const mug2 = mug1.clone(); mug2.position.set(0.44, 0.885, -0.04);
      cg.add(counter, machine, accent, mug1, mug2);
      indoorGroup.add(cg);
    }

    if (fac.water && ownedFac.water) {
      const p = wallPos(fac.water, 0.52, 0.52);
      const wg = new Group();
      wg.position.set(p.x, 0.14, p.z);
      wg.rotation.y = p.rotY;
      const body = addShadow(new Mesh(new BoxGeometry(0.44, 0.92, 0.42), mat(0xF2F3F5, 0.6)));
      body.position.y = 0.46;
      const jug = new Mesh(new CylinderGeometry(0.15, 0.15, 0.38, 8), new MeshStandardMaterial({ color: 0x9BD2EA, roughness: 0.2, transparent: true, opacity: 0.7 }));
      jug.position.y = 1.11;
      wg.add(body, jug);
      indoorGroup.add(wg);
    }

    if (fac.bookshelf && ownedFac.bookshelf) {
      const p = wallPos(fac.bookshelf, 1.38, 0.38);
      const bg = new Group();
      bg.position.set(p.x, 0.14, p.z);
      bg.rotation.y = p.rotY;
      // 离墙面留出 0.04m，避免背板和墙面共面闪烁
      const wallGap = 0.04;
      if (fac.bookshelf.wall === 'left') bg.position.x += wallGap; else bg.position.z += wallGap;
      bg.userData.bookshelf = true;
      bg.userData.wallGap = wallGap;
      const BW = 1.36, BH = 1.65, BD = 0.34, T = 0.035;
      const woodMat = mat(theme.desk[1] || theme.desk[0], 0.84);
      const innerMat = mat(theme.desk[2] || theme.desk[0], 0.88);
      // 开口式书架：左右侧板 + 顶底板 + 内嵌背板 + 两层隔板（各部件互不共面）
      for (const sx of [-1, 1]) {
        const side = addShadow(new Mesh(new BoxGeometry(T, BH, BD), woodMat));
        side.position.set(sx * (BW / 2 - T / 2), BH / 2, 0);
        bg.add(side);
      }
      for (const sy of [T / 2, BH - T / 2]) {
        const plate = addShadow(new Mesh(new BoxGeometry(BW - 2 * T + 0.002, T, BD), woodMat));
        plate.position.set(0, sy, 0);
        bg.add(plate);
      }
      const backPanel = addShadow(new Mesh(new BoxGeometry(BW - 2 * T + 0.002, BH - 2 * T + 0.002, 0.018), innerMat), false, true);
      backPanel.position.set(0, BH / 2, -BD / 2 + 0.012);
      bg.add(backPanel);
      const shelfYs = [0.56, 1.07];
      for (const sy of shelfYs) {
        const shelf = addShadow(new Mesh(new BoxGeometry(BW - 2 * T + 0.002, 0.026, BD - 0.05), woodMat));
        shelf.position.set(0, sy, 0.012);
        bg.add(shelf);
      }
      const bookCols = [0x7E9A86, 0xC48C7E, 0x6F87A6, 0xD9BE98, 0xA58C9C];
      const rowBase = [T + 0.004, shelfYs[0] + 0.013 + 0.004, shelfYs[1] + 0.013 + 0.004];
      for (let row = 0; row < 3; row++) {
        for (let b = 0; b < 5; b++) {
          const h = 0.27 + ((row + b) % 3) * 0.035;
          const bk = addShadow(new Mesh(new BoxGeometry(0.15, h, 0.21), mat(bookCols[(row + b) % bookCols.length], 0.8)));
          bk.position.set(-0.46 + b * 0.22, rowBase[row] + h / 2, 0.02);
          if (b === 4 && row === 1) bk.rotation.z = -0.16;
          bg.add(bk);
        }
      }
      // 顶上的小仙人掌
      const cactusPot = addShadow(new Mesh(new CylinderGeometry(0.06, 0.05, 0.08, 7), mat(0xD8B899, 0.85)));
      cactusPot.position.set(0.45, BH + 0.04, 0.02);
      const cactus = addShadow(new Mesh(new CapsuleGeometry ? new CapsuleGeometry(0.04, 0.10, 3, 6) : new CylinderGeometry(0.04, 0.04, 0.16, 6), mat(0x6E9B72, 0.8)));
      cactus.position.set(0.45, BH + 0.16, 0.02);
      bg.add(cactusPot, cactus);
      indoorGroup.add(bg);
    }

    if (fac.whiteboard && ownedFac.whiteboard) {
      const p = wallPos(fac.whiteboard, 1.9, 0.1);
      const wbg = new Group();
      wbg.position.set(p.x, 1.9, p.z);
      wbg.rotation.y = p.rotY;
      // 离墙 0.035m
      if (fac.whiteboard.wall === 'left') wbg.position.x += 0.035; else wbg.position.z += 0.035;
      const wb = addShadow(new Mesh(new BoxGeometry(1.85, 1.05, 0.05), mat(0xB6BCC1, 0.5)));
      const art = new Mesh(new PlaneGeometry(1.77, 0.97), new MeshStandardMaterial({ map: whiteboardTexture(), roughness: 0.55 }));
      art.position.z = 0.05 / 2 + 0.006; // 贴在白板正面外侧，避免与边框共面
      art.userData.whiteboardArt = true;
      const tray = addShadow(new Mesh(new BoxGeometry(1.70, 0.03, 0.07), mat(0xA3A9AE, 0.6)));
      tray.position.set(0, -1.05 / 2 - 0.015, 0.05 / 2 + 0.035);
      const marker = new Mesh(new CylinderGeometry(0.012, 0.012, 0.10, 6), mat(0x3E7CB1, 0.5));
      marker.rotation.z = Math.PI / 2;
      marker.position.set(-0.2, -1.05 / 2 + 0.012, 0.05 / 2 + 0.05);
      wbg.add(wb, art, tray, marker);
      wbg.userData.whiteboard = true;
      indoorGroup.add(wbg);
    }

    if (fac.sofa && ownedFac.sofa) {
      const s = fac.sofa, down = s.dir !== 'right';
      const sg = new Group();
      const cx = to3X(s.x + (down ? 1.15 : 0.45), W);
      const cz = to3Z(s.y + (down ? 0.45 : 1.15), D);
      sg.position.set(cx, 0.14, cz);
      if (!down) sg.rotation.y = Math.PI / 2;
      const seat = addShadow(new Mesh(new BoxGeometry(2.15, 0.38, 0.86), mat(theme.sofa[0], 0.88)));
      seat.position.y = 0.22;
      const back = addShadow(new Mesh(new BoxGeometry(2.15, 0.72, 0.24), mat(theme.sofa[1] || theme.sofa[0], 0.88)));
      back.position.set(0, 0.48, -0.32);
      const cTable = addShadow(new Mesh(new BoxGeometry(1.15, 0.34, 0.52), mat(theme.desk[0], 0.8)));
      cTable.position.set(0, 0.17, 1.45);
      sg.add(seat, back, cTable);
      indoorGroup.add(sg);
    }

    if (fac.meeting && ownedFac.meeting) {
      const m = fac.meeting;
      const mg = new Group();
      mg.position.set(to3X(m.x, W), 0.14, to3Z(m.y, D));
      const top = addShadow(new Mesh(new CylinderGeometry(0.68, 0.68, 0.06, 14), mat(theme.desk[0], 0.8)));
      top.position.y = 0.72;
      const leg = addShadow(new Mesh(new CylinderGeometry(0.08, 0.22, 0.70, 8), mat(theme.leg[0], 0.7)));
      leg.position.y = 0.35;
      mg.add(top, leg);
      for (const [sx, sz] of [[0, -0.92], [0.92, 0], [0, 0.92], [-0.92, 0]]) {
        const stool = addShadow(new Mesh(new CylinderGeometry(0.20, 0.18, 0.44, 10), mat(theme.chair[0], 0.85)));
        stool.position.set(sx, 0.22, sz);
        mg.add(stool);
      }
      indoorGroup.add(mg);
    }

    const foosDef = ownedFac.foosball ? (fac.foosball || (window.Geo && window.Geo.foosSpot && window.Geo.foosSpot(sceneDef))) : null;
    if (foosDef) {
      const fg = new Group();
      fg.position.set(to3X(foosDef.x, W), 0.14, to3Z(foosDef.y, D));
      if (foosDef.dir === 'v') fg.rotation.y = Math.PI / 2;
      const body = addShadow(new Mesh(new BoxGeometry(1.42, 0.22, 0.80), mat(theme.desk[1] || 0xA6784B, 0.8)));
      body.position.y = 0.72;
      const pitch = addShadow(new Mesh(new BoxGeometry(1.26, 0.04, 0.68), mat(0x4E8E5A, 0.85)));
      pitch.position.y = 0.83;
      const lMat = mat(theme.leg[0], 0.7);
      for (const [lx, lz] of [[-0.60, -0.32], [0.60, -0.32], [-0.60, 0.32], [0.60, 0.32]]) {
        const lg = addShadow(new Mesh(new BoxGeometry(0.07, 0.66, 0.07), lMat));
        lg.position.set(lx, 0.33, lz);
        fg.add(lg);
      }
      fg.add(body, pitch);
      indoorGroup.add(fg);
    }

    // Build Desk Pods & Seats using exact 2D Geo.podGeo layout & 2D theme colors!
    const deskMat = mat(theme.desk[0], 0.78);
    const legMat = mat(theme.leg[0], 0.65);
    const divMat = mat(theme.divider || 0xC9D6CC, 0.82);
    const chairMat = mat(theme.chair[0], 0.84);

    let seatIdx = 1;
    for (const p of (sceneDef.pods || [])) {
      const pg = window.Geo && window.Geo.podGeo ? window.Geo.podGeo(p, sceneDef.desk) : null;
      if (!pg) continue;
      const t = pg.table;
      const tw = t.x1 - t.x0, td = t.y1 - t.y0;
      const tx = to3X((t.x0 + t.x1) / 2, W), tz = to3Z((t.y0 + t.y1) / 2, D);

      const podGrp = new Group();
      podGrp.position.set(tx, 0.14, tz);

      // Shared pod tabletop
      const top = addShadow(new Mesh(new BoxGeometry(tw, 0.06, td), deskMat));
      top.position.y = 0.74;
      podGrp.add(top);

      // Center privacy divider (matching 2D!)
      if (p.k > 1) {
        const div = addShadow(new Mesh(
          p.dir === 'h' ? new BoxGeometry(tw - 0.12, 0.30, 0.05) : new BoxGeometry(0.05, 0.30, td - 0.12),
          divMat
        ));
        div.position.y = 0.91;
        podGrp.add(div);
      }

      // Legs
      for (const [lx, lz] of [[-tw / 2 + 0.08, -td / 2 + 0.08], [tw / 2 - 0.08, -td / 2 + 0.08], [-tw / 2 + 0.08, td / 2 - 0.08], [tw / 2 - 0.08, td / 2 - 0.08]]) {
        const leg = addShadow(new Mesh(new BoxGeometry(0.055, 0.72, 0.055), legMat));
        leg.position.set(lx, 0.36, lz);
        podGrp.add(leg);
      }
      indoorGroup.add(podGrp);

      // Individual seats around this pod
      for (const s of pg.seats) {
        const id = seatIdx++;
        const sx = to3X(s.x, W), sz = to3Z(s.y, D);
        const yaw = faceToYaw(s.face);

        const sg = new Group();
        sg.position.set(sx, 0.14, sz);
        sg.rotation.y = yaw;

        // Office chair
        const cSeat = addShadow(new Mesh(new BoxGeometry(0.44, 0.07, 0.42), chairMat));
        cSeat.position.y = 0.43;
        const cBack = addShadow(new Mesh(new BoxGeometry(0.42, 0.44, 0.065), chairMat));
        cBack.position.set(0, 0.68, -0.19);
        const cStem = addShadow(new Mesh(new CylinderGeometry(0.032, 0.032, 0.40, 6), legMat));
        cStem.position.y = 0.20;
        const cBase = addShadow(new Mesh(new CylinderGeometry(0.22, 0.22, 0.04, 6), legMat));
        cBase.position.y = 0.02;
        sg.add(cSeat, cBack, cStem, cBase);

        // Monitor + keyboard on desk in front of seat (+Z in seat local space)
        const stand = addShadow(new Mesh(new BoxGeometry(0.12, 0.14, 0.07), legMat));
        stand.position.set(0, 0.84, 0.80);
        const sFrame = addShadow(new Mesh(new BoxGeometry(0.50, 0.31, 0.032), mat(0x2D3136, 0.5)));
        sFrame.position.set(0, 1.01, 0.80);
        const screenMat = mat(0x88A3B3, 0.3, 0, { emissive: 0x628AA8, emissiveIntensity: 0.12 });
        const sFace = new Mesh(new BoxGeometry(0.44, 0.25, 0.036), screenMat);
        sFace.position.set(0, 1.01, 0.795);
        const kb = addShadow(new Mesh(new BoxGeometry(0.32, 0.02, 0.11), mat(0xEAE6DE, 0.7)));
        kb.position.set(0, 0.78, 0.56);
        sg.add(stand, sFrame, sFace, kb);

        const decorHolder = new Group();
        decorHolder.position.set(0, 0, 0.68);
        sg.add(decorHolder);

        const hit = new Mesh(new BoxGeometry(1.3, 1.2, 1.3), new MeshBasicMaterial({ visible: false }));
        hit.position.set(0, 0.6, 0.35);
        hit.userData.deskId = id;
        sg.add(hit);
        currentRoom.deskClickables.push(hit);

        indoorGroup.add(sg);
        currentRoom.seats.push({ id, x: sx, z: sz, gx: s.x, gy: s.y, face: s.face, yaw, screenMat, decorHolder, seatIdx: id - 1 });
      }
    }
  }

  // ---------- Dynamic Entities: Characters, Pets, Particles ----------
  const charGroup = new Group();
  scene.add(charGroup);
  const characters = new Map();

  const petGroup = new Group();
  scene.add(petGroup);
  let groundPets = [];
  let parrots = [];

  const particleGroup = new Group();
  scene.add(particleGroup);
  const particles = [];

  function spawnParticles(x, y, z, color = 0x7A573B, count = 6, kind = 'soil') {
    const pMat = mat(color, kind === 'water' ? 0.25 : 0.8, 0, kind === 'steam' ? { transparent: true, opacity: 0.6 } : {});
    const pGeo = kind === 'water' ? new SphereGeometry(0.032, 5, 5) : new DodecahedronGeometry(0.04, 0);
    for (let i = 0; i < count; i++) {
      const m = new Mesh(pGeo, pMat);
      m.position.set(x + (Math.random() - 0.5) * 0.35, y, z + (Math.random() - 0.5) * 0.35);
      particleGroup.add(m);
      particles.push({
        mesh: m,
        kind,
        vx: (Math.random() - 0.5) * (kind === 'steam' ? 0.15 : 0.85),
        vy: kind === 'water' ? -0.5 - Math.random() * 0.6 : kind === 'steam' ? 0.55 + Math.random() * 0.3 : 1.0 + Math.random() * 1.0,
        vz: (Math.random() - 0.5) * (kind === 'steam' ? 0.15 : 0.85),
        life: kind === 'steam' ? 0.9 : 0.65 + Math.random() * 0.25,
        maxLife: 0.95,
      });
    }
  }

  const labelEls = new Map();
  const plotTipEl = document.createElement('div');
  plotTipEl.className = 's3d-plot-tip';
  plotTipEl.hidden = true;
  hud.appendChild(plotTipEl);

  function ensureLabel(uid) {
    let el = labelEls.get(uid);
    if (!el) {
      el = document.createElement('div');
      el.className = 's3d-name';
      hud.appendChild(el);
      labelEls.set(uid, el);
    }
    return el;
  }

  let camAnim = null;
  function focus(preset) {
    const W = currentRoom.W || 16;
    const map = {
      overview: { pos: [0.5, 16.5, 22.0], target: [-0.8, 0.4, 0.0] },
      indoor:   { pos: [-W * 0.48, 11.2, 13.5], target: [-W * 0.48, 0.5, 0.0] },
      garden:   { pos: [8.0, 10.6, 12.6], target: [8.0, 0.2, 0.0] },
    };
    const p = map[preset] || map.overview;
    camAnim = {
      t: 0,
      dur: 0.55,
      fromPos: camera.position.clone(),
      toPos: new Vector3(...p.pos),
      fromTarget: controls.target.clone(),
      toTarget: new Vector3(...p.target),
    };
  }

  function buildWalkPath(startX, startZ, plotSlot) {
    // Stand neatly beside the elongated rectangular bed (west end or south edge)
    const standX = plotSlot.col === 0 ? plotSlot.x - PLOT_W / 2 - 0.55 : plotSlot.x - PLOT_W / 2 - 0.55;
    const standZ = plotSlot.z;
    return [
      new Vector3(startX, 0.14, startZ),
      new Vector3(-0.9, 0.14, startZ > 0 ? Math.min(2.0, startZ) : Math.max(-2.0, startZ)),
      new Vector3(-0.3, 0.14, 0),
      new Vector3(1.8, 0.05, 0),
      new Vector3(2.8, 0.05, standZ),
      new Vector3(standX, 0.05, standZ),
    ];
  }

  function triggerAction(uid, action, plotId) {
    const ch = characters.get(uid);
    const pe = plotEntries.get(plotId);
    if (!ch || !pe) return;
    const startX = ch.rig.root.position.x;
    const startZ = ch.rig.root.position.z;
    ch.state = 'walkToPlot';
    ch.action = action; // 'plant' | 'harvest' | 'water'
    ch.targetPlotId = plotId;
    ch.targetPlotPos = new Vector3(pe.slot.x, 0.05, pe.slot.z);
    ch.waypoints = buildWalkPath(startX, startZ, pe.slot);
    ch.wpIdx = 0;
    ch.bendTimer = 0;
    ch.walkPhase = 0;
    ch.rig.coffeeCup.visible = false;
  }

  function triggerWave(uid) {
    const ch = characters.get(uid);
    if (ch) ch.waveTimer = 1.6;
  }

  let latestState = null;
  let latestFarm = null;
  let latestSkin = null;
  let lastPetSig = '';
  let clockOff = 0;

  function update(data = {}) {
    if (data.state) latestState = data.state;
    if (data.farm) latestFarm = data.farm;
    if (data.skin !== undefined) latestSkin = data.skin;
    if (typeof data.clockOff === 'number') clockOff = data.clockOff;
    if (typeof data.hour === 'number') setDaylight(data.hour);

    const st = latestState;
    if (st && st.office && window.Scenes) {
      const sc = window.Scenes.byId[st.office.sceneId] || window.Scenes.defaultFor(st.office.deskCount || 12);
      const baseT = window.Scenes.THEMES[sc.theme] || window.Scenes.THEMES.studio;
      const skinKey = latestSkin || st.office.skin || null;
      const theme = window.Scenes.skinned(baseT, skinKey);
      const fac = st.office.facilities || {};
      const roomSig = `${sc.id}|${skinKey || ''}|${JSON.stringify(fac)}`;
      if (currentRoom.sig !== roomSig) {
        currentRoom.sig = roomSig;
        currentRoom.sceneId = sc.id;
        currentRoom.skin = skinKey;
        rebuildIndoorRoom(sc, theme, fac);
      }

      const onlineSet = new Set((st.live && st.live.online) || []);
      const statuses = (st.live && st.live.statuses) || {};
      const activities = (st.live && st.live.activities) || {};
      const desks = st.desks || [];
      const seenUids = new Set();

      for (let i = 0; i < currentRoom.seats.length; i++) {
        const seat = currentRoom.seats[i];
        const d = desks[i] || desks.find(x => x.id === seat.id) || null;
        const user = d && d.user;
        const isOnline = !!(user && onlineSet.has(user.id));

        seat.screenMat.emissiveIntensity = user ? (isOnline ? 0.55 : 0.12) : 0.04;
        seat.screenMat.color.setHex(user ? (isOnline ? 0xA8D4E6 : 0x6F7E8A) : 0x5B646B);

        const dSig = user ? JSON.stringify((d.decor || []).filter(x => x.category !== 'pet').map(x => x.slug)) : '';
        if (seat.decorHolder.userData.sig !== dSig) {
          seat.decorHolder.clear();
          if (user && d.decor) seat.decorHolder.add(buildDeskDecor(d.decor));
          seat.decorHolder.userData.sig = dSig;
        }

        if (user) {
          seenUids.add(user.id);
          let ch = characters.get(user.id);
          const act = activities[user.id] || null;
          if (!ch || ch.avatar !== user.avatar || ch.photo !== (user.photo || null)) {
            if (ch) charGroup.remove(ch.rig.root);
            const rig = buildCharacter(user);
            rig.root.userData.uid = user.id;
            charGroup.add(rig.root);
            ch = {
              uid: user.id,
              avatar: user.avatar,
              photo: user.photo || null,
              name: user.nick || user.username,
              rig,
              seatIdx: seat.seatIdx,
              homeX: seat.x,
              homeZ: seat.z,
              homeYaw: seat.yaw,
              state: ch ? ch.state : 'sit',
              action: ch ? ch.action : null,
              targetPlotId: ch ? ch.targetPlotId : null,
              targetPlotPos: ch ? ch.targetPlotPos : null,
              waypoints: ch ? ch.waypoints : [],
              wpIdx: ch ? ch.wpIdx : 0,
              bendTimer: ch ? ch.bendTimer : 0,
              walkPhase: ch ? ch.walkPhase : 0,
              waveTimer: ch ? ch.waveTimer : 0,
              act,
              planKey: null,
              plan: null,
              online: isOnline,
              status: statuses[user.id] || '',
            };
            rig.root.position.set(ch.homeX, 0.14, ch.homeZ);
            rig.root.rotation.y = ch.homeYaw;
            characters.set(user.id, ch);
          } else {
            ch.name = user.nick || user.username;
            ch.seatIdx = seat.seatIdx;
            ch.homeX = seat.x;
            ch.homeZ = seat.z;
            ch.homeYaw = seat.yaw;
            ch.online = isOnline;
            ch.status = statuses[user.id] || '';
            ch.act = act;
            if (ch.state === 'sit' && !act) {
              ch.rig.root.position.set(ch.homeX, 0.14, ch.homeZ);
              ch.rig.root.rotation.y = ch.homeYaw;
            }
          }
          updateLabelEl(ch);
        }
      }

      if (st.me && !seenUids.has(st.me.id)) {
        const u = st.me;
        seenUids.add(u.id);
        let ch = characters.get(u.id);
        if (!ch || ch.avatar !== u.avatar) {
          if (ch) charGroup.remove(ch.rig.root);
          const rig = buildCharacter(u);
          rig.root.userData.uid = u.id;
          charGroup.add(rig.root);
          ch = {
            uid: u.id, avatar: u.avatar, name: u.nick || u.username, rig,
            seatIdx: -1, homeX: -1.2, homeZ: 1.4, homeYaw: 0, noDesk: true,
            state: 'sit', action: null, waypoints: [], wpIdx: 0, bendTimer: 0, walkPhase: 0, waveTimer: 0,
            act: null, planKey: null, plan: null, online: true, status: '',
          };
          rig.root.position.set(ch.homeX, 0.14, ch.homeZ);
          characters.set(u.id, ch);
        }
        updateLabelEl(ch);
      }

      for (const [uid, ch] of characters.entries()) {
        if (!seenUids.has(uid)) {
          charGroup.remove(ch.rig.root);
          characters.delete(uid);
          const el = labelEls.get(uid);
          if (el) { el.remove(); labelEls.delete(uid); }
        }
      }

      // Sync ALL placed pets (multi-pet + flying parrot)
      const allPets = [];
      for (const d of desks) {
        if (!d.user || !d.decor) continue;
        for (const item of d.decor) {
          if (item.category === 'pet') {
            allPets.push({ key: d.user.id + ':' + (item.id || item.slug), slug: item.slug, name: item.name || '' });
          }
        }
      }
      const pSig = allPets.map(p => p.key + ':' + p.slug).join('|') + '|' + currentRoom.W;
      if (pSig !== lastPetSig) {
        lastPetSig = pSig;
        petGroup.clear();
        groundPets = [];
        parrots = [];
        const W = currentRoom.W, D = currentRoom.D;
        const perches = [
          new Vector3(-W + 1.2, 2.0, -D / 2 + 0.6),
          new Vector3(-1.2, 1.8, -D / 2 + 0.6),
          new Vector3(-W * 0.5, 1.45, -D * 0.25),
          new Vector3(-W * 0.35, 1.45, D * 0.25),
        ];
        allPets.forEach((p, idx) => {
          if (p.slug === 'pet_parrot') {
            const par = buildParrot();
            const perch = perches[idx % perches.length].clone();
            par.group.position.copy(perch);
            petGroup.add(par.group);
            foldWings(par, 1);
            parrots.push({
              ...par, mode: 'perch', timer: 2.2 + (idx % 3) * 1.4,
              from: perch.clone(), to: perch.clone(), flightT: 0, flightDur: 4.0,
              perchIdx: idx % perches.length, perches,
            });
          } else {
            const mesh = buildGroundPet(p.slug);
            const sx = -W + 1.4 + ((idx * 2.3) % Math.max(2, W - 2.6));
            const sz = -D / 2 + 1.2 + ((idx * 1.7) % Math.max(2, D - 2.4));
            mesh.position.set(sx, 0.14, sz);
            petGroup.add(mesh);
            groundPets.push({
              mesh, x: sx, z: sz, tx: sx, tz: sz,
              wait: 0.6 + (idx % 4) * 0.8, phase: idx * 1.3,
              speed: p.slug === 'pet_turtle' ? 0.32 : 0.68,
            });
          }
        });
      }
    }

    // Update 8 rectangular farm plots (crops + wet soil visual!)
    if (latestFarm && Array.isArray(latestFarm.plots)) {
      for (const p of latestFarm.plots) {
        const entry = plotEntries.get(p.plotId);
        if (!entry) continue;
        entry.data = p;
        // Wet soil look when recently watered
        entry.soil.material = p.watered ? wetSoilMat : drySoilMat;
        for (const fr of entry.furrows) fr.material = p.watered ? wetFurrowMat : dryFurrowMat;

        const sig = `${p.crop || ''}|${p.stage}|${p.mature ? 1 : 0}`;
        if (entry.sig !== sig) {
          entry.sig = sig;
          entry.cropHolder.clear();
          if (p.crop && p.stage > 0) {
            entry.cropHolder.add(buildCropGroup(p.crop, p.stage));
          }
        }
      }
    }
  }

  function updateLabelEl(ch) {
    const lbl = ensureLabel(ch.uid);
    const actTxt = ch.act && ACT_BADGE[ch.act.type] ? `<em class="s3d-act">${ACT_BADGE[ch.act.type]}</em>` : '';
    const sb = ch.status && STATUS_BADGE[ch.status];
    const stTxt = sb ? `<em class="s3d-st" style="color:${sb.c}"><i style="background:${sb.c}"></i>${sb.t}</em>` : '';
    lbl.innerHTML = `<i class="s3d-dot ${ch.online ? 'on' : ''}"></i><span>${escapeHtml(ch.name)}</span>${stTxt}${actTxt}`;
    lbl.dataset.status = ch.status || '';
  }

  function setDaylight(hour) {
    const h = ((hour % 24) + 24) % 24;
    if (h >= 7 && h < 17) {
      scene.background.setHex(0xDCE8E2);
      scene.fog.color.setHex(0xDCE8E2);
      sun.color.setHex(0xFFF5E2);
      sun.intensity = 1.32;
      hemi.intensity = 0.85;
      indoorLight.intensity = 0.55;
      sunLevel = 1; sunDusk = false;
    } else if ((h >= 17 && h < 20) || (h >= 5 && h < 7)) {
      scene.background.setHex(0xE8D2BE);
      scene.fog.color.setHex(0xE8D2BE);
      sun.color.setHex(0xFFBC85);
      sun.intensity = 1.05;
      hemi.intensity = 0.72;
      indoorLight.intensity = 0.85;
      sunLevel = 0.7; sunDusk = true;
    } else {
      scene.background.setHex(0x1E2938);
      scene.fog.color.setHex(0x1E2938);
      sun.color.setHex(0x8AA6CC);
      sun.intensity = 0.45;
      hemi.intensity = 0.38;
      indoorLight.intensity = 1.35;
      sunLevel = 0; sunDusk = false;
    }
    for (const grp of sunGroups) {
      grp.visible = sunLevel > 0.01;
      grp.userData.patchMat.opacity = 0.26 * sunLevel;
      grp.userData.shaftMat.opacity = 0.075 * sunLevel;
      grp.userData.patchMat.color.setHex(sunDusk ? 0xFFD39A : 0xFFF1C4);
      grp.userData.shaftMat.color.setHex(sunDusk ? 0xFFC98A : 0xFFE9AE);
    }
  }

  // ---------- Pointer Raycasting ----------
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  let hoveredPlotId = null;
  let downPos = null;

  function updatePointer(ev) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function onPointerMove(ev) {
    updatePointer(ev);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(plotClickables, false);
    const nextPlot = hits.length ? hits[0].object.userData.plotId : null;
    if (nextPlot !== hoveredPlotId) {
      if (hoveredPlotId && plotEntries.has(hoveredPlotId)) plotEntries.get(hoveredPlotId).ring.visible = false;
      hoveredPlotId = nextPlot;
      if (hoveredPlotId && plotEntries.has(hoveredPlotId)) plotEntries.get(hoveredPlotId).ring.visible = true;
      renderer.domElement.style.cursor = hoveredPlotId ? 'pointer' : 'grab';
    }
    if (hoveredPlotId) {
      const entry = plotEntries.get(hoveredPlotId);
      const rect = renderer.domElement.getBoundingClientRect();
      updatePlotTip(entry, ev.clientX - rect.left, ev.clientY - rect.top);
    } else {
      plotTipEl.hidden = true;
    }
  }

  function updatePlotTip(entry, sx, sy) {
    if (!entry) { plotTipEl.hidden = true; return; }
    const p = entry.data;
    const cropNames = { lettuce: '生菜', radish: '萝卜', tomato: '番茄', corn: '玉米', eggplant: '茄子', strawberry: '草莓' };
    if (!p || !p.crop) {
      plotTipEl.innerHTML = `<b>#${entry.slot.plotId} 空菜地</b><span>点击播种</span>`;
    } else if (p.mature) {
      plotTipEl.innerHTML = `<b>#${entry.slot.plotId} ${cropNames[p.crop] || p.crop}</b><span class="ready">已成熟 · ${escapeHtml(p.ownerName || '')}</span>`;
    } else {
      const pct = Math.round((p.progress || 0) * 100);
      plotTipEl.innerHTML = `<b>#${entry.slot.plotId} ${cropNames[p.crop] || p.crop}</b><span>${escapeHtml(p.ownerName || '')} · ${pct}%${p.watered ? ' · 💧已浇水' : ''}</span>`;
    }
    plotTipEl.hidden = false;
    plotTipEl.style.left = Math.min(container.clientWidth - 160, Math.max(12, sx + 14)) + 'px';
    plotTipEl.style.top = Math.max(12, sy - 38) + 'px';
  }

  function onPointerDown(ev) { downPos = { x: ev.clientX, y: ev.clientY }; if (ev.button === 2) rightDown = { x: ev.clientX, y: ev.clientY }; }

  // 右键人物 / 其工位：找出鼠标下的人物 uid（人物本体优先，其次是被占用的工位）
  let rightDown = null;
  function pickPerson(ev) {
    updatePointer(ev);
    raycaster.setFromCamera(pointer, camera);
    const roots = [];
    for (const ch of characters.values()) roots.push(ch.rig.root);
    const cHits = roots.length ? raycaster.intersectObjects(roots, true) : [];
    for (const h of cHits) {
      let o = h.object;
      while (o) {
        if (o.userData && o.userData.uid != null) return o.userData.uid;
        o = o.parent;
      }
    }
    const dHits = raycaster.intersectObjects(currentRoom.deskClickables, false);
    if (dHits.length && latestState) {
      const deskId = dHits[0].object.userData.deskId;
      const i = currentRoom.seats.findIndex(x => x.id === deskId);
      const desks = latestState.desks || [];
      const d = desks.find(x => x.id === deskId) || (i >= 0 ? desks[i] : null);
      if (d && d.user) return d.user.id;
    }
    return null;
  }
  function onContextMenu(ev) {
    const dragged = rightDown && Math.hypot(ev.clientX - rightDown.x, ev.clientY - rightDown.y) > 6;
    rightDown = null;
    const uid = pickPerson(ev);
    if (uid == null) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (dragged) return; // 右键拖动平移视角，不弹菜单
    onPersonMenu(uid, { clientX: ev.clientX, clientY: ev.clientY });
  }
  function onPointerUp(ev) {
    if (!downPos) return;
    const dist = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
    downPos = null;
    if (dist > 6) return;
    updatePointer(ev);
    raycaster.setFromCamera(pointer, camera);

    const pHits = raycaster.intersectObjects(plotClickables, false);
    if (pHits.length) {
      onPlotClick(pHits[0].object.userData.plotId, { clientX: ev.clientX, clientY: ev.clientY });
      return;
    }
    const dHits = raycaster.intersectObjects(currentRoom.deskClickables, false);
    if (dHits.length) {
      onDeskClick(dHits[0].object.userData.deskId, ev);
    }
  }

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('contextmenu', onContextMenu);

  function resize() {
    const nw = Math.max(240, container.clientWidth);
    const nh = Math.max(200, container.clientHeight);
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  }
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
  if (ro) ro.observe(container);
  window.addEventListener('resize', resize);

  // ---------- Animation Loop (Characters: Farming + Indoor 2D Activities + Wave + Pets) ----------
  let raf = 0;
  let prevTime = performance.now();
  let elapsed = 0;
  const projVec = new Vector3();

  function stepIndoorActivity(ch, dt) {
    if (!ch.act || ch.seatIdx < 0 || !currentRoom.geo || !window.Geo || !window.Geo.plan) {
      ch.plan = null;
      ch.planKey = null;
      return false;
    }
    const key = `${ch.act.type}:${ch.act.startedAt}:${JSON.stringify(ch.act.from || null)}`;
    if (ch.planKey !== key) {
      ch.planKey = key;
      ch.plan = window.Geo.plan(currentRoom.geo, ch.uid, ch.seatIdx, ch.act);
    }
    if (!ch.plan) return false;
    const ev = window.Geo.evaluate(ch.plan, Date.now() + clockOff - (ch.act.startedAt || 0));
    if (!ev || ev.mode === 'desk') {
      ch.rig.coffeeCup.visible = false;
      return false;
    }

    const { root, hips, torso, leftArm, rightArm, leftLeg, rightLeg, coffeeCup } = ch.rig;
    const tx = to3X(ev.x, currentRoom.W);
    const tz = to3Z(ev.y, currentRoom.D);
    const dx = tx - root.position.x;
    const dz = tz - root.position.z;
    root.position.set(tx, 0.14, tz);
    if (Math.hypot(dx, dz) > 0.002) {
      root.rotation.y = lerpAngle(root.rotation.y, Math.atan2(dx, dz), dt * 10);
    }

    if (ev.mode === 'walk') {
      ch.walkPhase += dt * 6.2;
      const swing = Math.sin(ch.walkPhase) * 0.50;
      hips.position.y = 0.52 + Math.abs(Math.cos(ch.walkPhase)) * 0.03;
      torso.rotation.x = MathUtils.lerp(torso.rotation.x, 0.04, dt * 8);
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.8;
      rightArm.rotation.x = ev.cup ? -0.75 : swing * 0.8;
      coffeeCup.visible = !!ev.cup;
    } else if (ev.mode === 'sit') {
      hips.position.y = MathUtils.lerp(hips.position.y, 0.36, dt * 8);
      torso.rotation.x = MathUtils.lerp(torso.rotation.x, 0.05, dt * 8);
      leftLeg.rotation.x = MathUtils.lerp(leftLeg.rotation.x, -1.35, dt * 8);
      rightLeg.rotation.x = MathUtils.lerp(rightLeg.rotation.x, -1.35, dt * 8);
      leftArm.rotation.x = MathUtils.lerp(leftArm.rotation.x, -0.45, dt * 8);
      rightArm.rotation.x = MathUtils.lerp(rightArm.rotation.x, -0.45, dt * 8);
      coffeeCup.visible = false;
    } else {
      // Standing at coffee machine / water dispenser / bookshelf / window
      hips.position.y = MathUtils.lerp(hips.position.y, 0.52, dt * 8);
      torso.rotation.x = MathUtils.lerp(torso.rotation.x, 0.05, dt * 8);
      leftLeg.rotation.x = MathUtils.lerp(leftLeg.rotation.x, 0, dt * 8);
      rightLeg.rotation.x = MathUtils.lerp(rightLeg.rotation.x, 0, dt * 8);
      const isDrink = ch.act.type === 'coffee' || ch.act.type === 'water';
      coffeeCup.visible = isDrink;
      leftArm.rotation.x = MathUtils.lerp(leftArm.rotation.x, isDrink ? -0.35 : -0.55, dt * 8);
      rightArm.rotation.x = MathUtils.lerp(rightArm.rotation.x, isDrink ? -0.85 + Math.sin(elapsed * 4) * 0.08 : -0.55, dt * 8);
      if (ch.act.type === 'coffee' && Math.random() < dt * 4) {
        spawnParticles(root.position.x, 1.05, root.position.z, 0xF5F2EC, 1, 'steam');
      }
    }
    return true;
  }

  function stepCharacter(ch, dt) {
    const { root, hips, torso, leftArm, rightArm, leftLeg, rightLeg, wateringCan, coffeeCup } = ch.rig;

    // Farming actions take priority over idle/desk
    if (ch.state === 'walkToPlot' || ch.state === 'walkBack') {
      wateringCan.visible = ch.state === 'walkToPlot' && ch.action === 'water';
      coffeeCup.visible = false;
      const wp = ch.waypoints[ch.wpIdx];
      if (!wp) {
        if (ch.state === 'walkToPlot') {
          ch.state = ch.action === 'harvest' ? 'bendHarvest' : ch.action === 'water' ? 'waterPlot' : 'bendPlant';
          ch.bendTimer = 0;
        } else {
          ch.state = 'sit';
          wateringCan.visible = false;
          root.position.set(ch.homeX, 0.14, ch.homeZ);
          root.rotation.y = ch.homeYaw;
        }
        return;
      }
      const dx = wp.x - root.position.x;
      const dz = wp.z - root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.10) {
        root.position.set(wp.x, wp.y, wp.z);
        ch.wpIdx++;
      } else {
        const step = Math.min(dist, WALK_SPEED * dt);
        root.position.x += (dx / dist) * step;
        root.position.z += (dz / dist) * step;
        root.position.y = MathUtils.lerp(root.position.y, wp.y, dt * 8);
        root.rotation.y = lerpAngle(root.rotation.y, Math.atan2(dx, dz), dt * 8);
      }
      ch.walkPhase += dt * 6.2; // Matched to normal human walking speed
      const swing = Math.sin(ch.walkPhase) * 0.50;
      hips.position.y = 0.52 + Math.abs(Math.cos(ch.walkPhase)) * 0.03;
      torso.rotation.x = MathUtils.lerp(torso.rotation.x, 0.05, dt * 8);
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.80;
      rightArm.rotation.x = wateringCan.visible ? -0.38 : swing * 0.80;
      return;
    }

    if (ch.state === 'bendPlant' || ch.state === 'bendHarvest') {
      wateringCan.visible = false;
      coffeeCup.visible = false;
      ch.bendTimer += dt;
      if (ch.targetPlotPos) {
        const dx = ch.targetPlotPos.x - root.position.x;
        const dz = ch.targetPlotPos.z - root.position.z;
        root.rotation.y = lerpAngle(root.rotation.y, Math.atan2(dx, dz), dt * 10);
      }
      const bendDur = 1.85;
      const easeIn = Math.min(1, ch.bendTimer / 0.32);
      const easeOut = ch.bendTimer > bendDur - 0.32 ? Math.max(0, (bendDur - ch.bendTimer) / 0.32) : 1;
      const bendAmt = easeIn * easeOut;

      hips.position.y = 0.52 - 0.12 * bendAmt;
      torso.rotation.x = 0.88 * bendAmt;
      leftLeg.rotation.x = -0.26 * bendAmt;
      rightLeg.rotation.x = -0.26 * bendAmt;

      const dig = Math.sin(ch.bendTimer * 9.5) * 0.22;
      leftArm.rotation.x = (-1.12 + dig) * bendAmt;
      rightArm.rotation.x = (-1.12 - dig) * bendAmt;

      if (ch.bendTimer > 0.35 && ch.bendTimer < bendDur - 0.35 && Math.random() < dt * 7 && ch.targetPlotPos) {
        spawnParticles(ch.targetPlotPos.x - 1.0, 0.32, ch.targetPlotPos.z, ch.state === 'bendHarvest' ? 0x79C468 : 0x6E4B32, 2, 'soil');
      }

      if (ch.bendTimer >= bendDur) {
        const backPath = ch.waypoints.slice().reverse();
        backPath.push(new Vector3(ch.homeX, 0.14, ch.homeZ));
        ch.state = 'walkBack';
        ch.waypoints = backPath;
        ch.wpIdx = 0;
      }
      return;
    }

    if (ch.state === 'waterPlot') {
      wateringCan.visible = true;
      coffeeCup.visible = false;
      ch.bendTimer += dt;
      if (ch.targetPlotPos) {
        const dx = ch.targetPlotPos.x - root.position.x;
        const dz = ch.targetPlotPos.z - root.position.z;
        root.rotation.y = lerpAngle(root.rotation.y, Math.atan2(dx, dz), dt * 10);
      }
      const waterDur = 1.9;
      const easeIn = Math.min(1, ch.bendTimer / 0.3);
      const easeOut = ch.bendTimer > waterDur - 0.3 ? Math.max(0, (waterDur - ch.bendTimer) / 0.3) : 1;
      const amt = easeIn * easeOut;

      hips.position.y = 0.52 - 0.05 * amt;
      torso.rotation.x = 0.42 * amt;
      leftLeg.rotation.x = -0.10 * amt;
      rightLeg.rotation.x = -0.10 * amt;
      leftArm.rotation.x = -0.25 * amt;
      rightArm.rotation.x = (-1.15 + Math.sin(ch.bendTimer * 6) * 0.12) * amt;
      wateringCan.rotation.x = 0.48 * amt;

      if (ch.bendTimer > 0.3 && ch.bendTimer < waterDur - 0.3 && Math.random() < dt * 16 && ch.targetPlotPos) {
        spawnParticles(ch.targetPlotPos.x - 0.9, 0.78, ch.targetPlotPos.z + (Math.random() - 0.5) * 0.4, 0x5CB3E8, 2, 'water');
      }

      if (ch.bendTimer >= waterDur) {
        wateringCan.rotation.x = 0;
        wateringCan.visible = false;
        const backPath = ch.waypoints.slice().reverse();
        backPath.push(new Vector3(ch.homeX, 0.14, ch.homeZ));
        ch.state = 'walkBack';
        ch.waypoints = backPath;
        ch.wpIdx = 0;
      }
      return;
    }

    // Indoor 2D activities (coffee, water, read, wander, window, sofa, meet)
    wateringCan.visible = false;
    if (stepIndoorActivity(ch, dt)) return;

    // Default seated at desk (or standing if no desk)
    coffeeCup.visible = false;
    if (ch.noDesk) {
      hips.position.y = MathUtils.lerp(hips.position.y, 0.52, dt * 8);
      torso.rotation.x = MathUtils.lerp(torso.rotation.x, 0, dt * 8);
      leftLeg.rotation.x = MathUtils.lerp(leftLeg.rotation.x, 0, dt * 8);
      rightLeg.rotation.x = MathUtils.lerp(rightLeg.rotation.x, 0, dt * 8);
      leftArm.rotation.x = MathUtils.lerp(leftArm.rotation.x, 0, dt * 8);
      rightArm.rotation.x = MathUtils.lerp(rightArm.rotation.x, 0, dt * 8);
    } else {
      root.position.set(ch.homeX, 0.14, ch.homeZ);
      root.rotation.y = ch.homeYaw;
      hips.position.y = MathUtils.lerp(hips.position.y, 0.36, dt * 8);
      torso.rotation.x = MathUtils.lerp(torso.rotation.x, 0.06, dt * 8);
      leftLeg.rotation.x = MathUtils.lerp(leftLeg.rotation.x, -1.35, dt * 8);
      rightLeg.rotation.x = MathUtils.lerp(rightLeg.rotation.x, -1.35, dt * 8);
      const typeWiggle = ch.online && !reducedMotion() ? Math.sin(elapsed * 6.5 + ch.uid) * 0.05 : 0;
      leftArm.rotation.x = MathUtils.lerp(leftArm.rotation.x, -0.75 + typeWiggle, dt * 8);
      if (ch.waveTimer > 0) {
        ch.waveTimer -= dt;
        rightArm.rotation.x = -2.6;
        rightArm.rotation.z = -0.35 + Math.sin(elapsed * 16) * 0.3;
      } else {
        rightArm.rotation.z = MathUtils.lerp(rightArm.rotation.z, 0, dt * 8);
        rightArm.rotation.x = MathUtils.lerp(rightArm.rotation.x, -0.75 - typeWiggle, dt * 8);
      }
    }
  }

  function stepPets(dt) {
    const rm = reducedMotion();
    const W = currentRoom.W || 16, D = currentRoom.D || 9;
    for (let i = 0; i < groundPets.length; i++) {
      const p = groundPets[i];
      if (rm) continue;
      if (p.mesh.userData.tail) {
        p.mesh.userData.tail.rotation.y = Math.sin(elapsed * 6 + i) * 0.32;
      }
      if (p.wait > 0) {
        p.wait -= dt;
        if (p.wait <= 0) {
          p.tx = -W + 1.0 + Math.random() * Math.max(2, W - 2.0);
          p.tz = -D / 2 + 1.0 + Math.random() * Math.max(2, D - 2.0);
        }
      } else {
        const dx = p.tx - p.x, dz = p.tz - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.15) {
          p.wait = 1.6 + Math.random() * 3.0;
        } else {
          let vx = (dx / dist) * p.speed;
          let vz = (dz / dist) * p.speed;
          for (let j = 0; j < groundPets.length; j++) {
            if (i === j) continue;
            const o = groundPets[j];
            const ox = p.x - o.x, oz = p.z - o.z;
            const od = Math.hypot(ox, oz);
            if (od > 0.001 && od < 0.75) { vx += (ox / od) * 0.5; vz += (oz / od) * 0.5; }
          }
          p.x = Math.max(-W + 0.8, Math.min(-0.8, p.x + vx * dt));
          p.z = Math.max(-D / 2 + 0.8, Math.min(D / 2 - 0.8, p.z + vz * dt));
          p.phase += dt * 8.5;
          p.mesh.position.set(p.x, 0.14 + Math.abs(Math.sin(p.phase)) * 0.035, p.z);
          p.mesh.rotation.y = lerpAngle(p.mesh.rotation.y, Math.atan2(vx, vz), dt * 6);
        }
      }
    }

    for (const par of parrots) {
      if (rm) {
        foldWings(par, 1);
        continue;
      }
      if (par.mode === 'perch') {
        // 停靠时：两只翅膀向后收拢，紧贴身体两侧
        foldWings(par, Math.min(1, dt * 8));
        par.timer -= dt;
        if (par.timer <= 0) {
          par.mode = 'fly';
          par.from.copy(par.group.position);
          par.perchIdx = (par.perchIdx + 1 + Math.floor(Math.random() * (par.perches.length - 1))) % par.perches.length;
          par.to.copy(par.perches[par.perchIdx]);
          par.flightT = 0;
          par.flightDur = 3.2 + Math.random() * 2.2;
        }
      } else {
        par.flightT += dt / par.flightDur;
        const t = Math.min(1, par.flightT);
        const pos = new Vector3().lerpVectors(par.from, par.to, t);
        pos.y += Math.sin(t * Math.PI) * 1.85;
        const dx = pos.x - par.group.position.x, dz = pos.z - par.group.position.z;
        if (Math.hypot(dx, dz) > 0.002) par.group.rotation.y = lerpAngle(par.group.rotation.y, Math.atan2(dx, dz), dt * 8);
        par.group.position.copy(pos);
        // 飞行时：双翅向两侧展开并上下扇动
        par.leftWing.rotation.y = MathUtils.lerp(par.leftWing.rotation.y, 0, Math.min(1, dt * 10));
        par.rightWing.rotation.y = MathUtils.lerp(par.rightWing.rotation.y, 0, Math.min(1, dt * 10));
        const flap = Math.sin(elapsed * 22) * 0.62;
        par.leftWing.rotation.z = flap;
        par.rightWing.rotation.z = -flap;
        par.folded = false;
        if (t >= 1) { par.mode = 'perch'; par.timer = 4.0 + Math.random() * 5.0; }
      }
    }
  }

  function stepParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particleGroup.remove(p.mesh); particles.splice(i, 1); continue; }
      if (p.kind !== 'steam') p.vy -= 3.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.20, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
    }
  }

  function updateLabels() {
    const cw = container.clientWidth, ch = container.clientHeight;
    for (const [uid, c] of characters.entries()) {
      const el = labelEls.get(uid);
      if (!el) continue;
      projVec.copy(c.rig.root.position);
      projVec.y += 1.48;
      projVec.project(camera);
      if (projVec.z > 1) { el.hidden = true; continue; }
      const x = (projVec.x * 0.5 + 0.5) * cw;
      const y = (-projVec.y * 0.5 + 0.5) * ch;
      el.hidden = false;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }

  let paused = false;
  function tick(now) {
    if (paused || document.hidden) { raf = 0; return; } // 页面隐藏时彻底停掉动画循环
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
    prevTime = now;
    elapsed += dt;

    if (camAnim) {
      camAnim.t += dt / camAnim.dur;
      const k = 1 - Math.pow(1 - Math.min(1, camAnim.t), 3);
      camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, k);
      controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, k);
      if (camAnim.t >= 1) camAnim = null;
    }

    controls.target.x = Math.max(-16, Math.min(14, controls.target.x));
    controls.target.z = Math.max(-8, Math.min(8, controls.target.z));
    controls.target.y = Math.max(0, Math.min(3, controls.target.y));
    controls.update();

    for (const ch of characters.values()) stepCharacter(ch, dt);
    stepPets(dt);
    stepParticles(dt);

    if (!reducedMotion()) {
      for (const pe of plotEntries.values()) {
        pe.cropHolder.traverse(obj => {
          if (obj.userData && obj.userData.isReadyBeacon) {
            obj.position.y = 1.12 + Math.sin(elapsed * 3.2 + pe.slot.plotId) * 0.10;
            obj.rotation.y += dt * 1.8;
          }
        });
      }
    }

    renderer.render(scene, camera);
    updateLabels();
  }
  const startLoop = () => { if (!raf && !paused && !document.hidden) { prevTime = performance.now(); raf = requestAnimationFrame(tick); } };
  const onVisibility = () => { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else startLoop(); };
  document.addEventListener('visibilitychange', onVisibility);
  startLoop();

  function setPaused(p) { paused = !!p; if (paused) { if (raf) cancelAnimationFrame(raf); raf = 0; } else startLoop(); }

  function unmount() {
    paused = true;
    document.removeEventListener('visibilitychange', onVisibility);
    cancelAnimationFrame(raf);
    if (ro) ro.disconnect();
    window.removeEventListener('resize', resize);
    renderer.domElement.removeEventListener('pointermove', onPointerMove);
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    renderer.domElement.removeEventListener('pointerup', onPointerUp);
    renderer.domElement.removeEventListener('contextmenu', onContextMenu);
    controls.dispose();
    renderer.dispose();
    container.innerHTML = '';
    labelEls.clear();
  }

  function getDebugState() {
    const chars = {};
    for (const [uid, c] of characters.entries()) {
      const wp = new Vector3();
      c.rig.root.getWorldPosition(wp);
      wp.y += 0.95;
      const sp = wp.clone().project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      chars[uid] = {
        screen: { x: Math.round(rect.left + (sp.x + 1) / 2 * rect.width), y: Math.round(rect.top + (1 - sp.y) / 2 * rect.height) },
        face: (() => { const f = {}; c.rig.root.traverse(o => { if (o.userData && o.userData.face) f[o.userData.face] = (f[o.userData.face] || 0) + (o.visible ? 1 : 0); }); return f; })(),
        headYaw: Number(c.rig.headGroup.rotation.y.toFixed(3)),
        planOk: !!c.plan,
        mode: c.plan && window.Geo ? (window.Geo.evaluate(c.plan, Date.now() + clockOff - ((c.act && c.act.startedAt) || 0)) || {}).mode || null : null,
        state: c.state,
        action: c.action,
        act: c.act ? c.act.type : null,
        status: c.status || '',
        wave: c.waveTimer > 0,
        wateringCan: c.rig.wateringCan.visible,
        coffeeCup: c.rig.coffeeCup.visible,
        torsoPitch: Number(c.rig.torso.rotation.x.toFixed(3)),
        pos: { x: Number(c.rig.root.position.x.toFixed(2)), y: Number(c.rig.root.position.y.toFixed(2)), z: Number(c.rig.root.position.z.toFixed(2)) },
      };
    }
    const plots = [];
    for (const [id, pe] of plotEntries.entries()) {
      plots.push({ plotId: id, watered: !!(pe.data && pe.data.watered), wetMat: pe.soil.material === wetSoilMat });
    }
    return {
      sceneId: currentRoom.sceneId,
      skin: currentRoom.skin,
      wallColor: currentRoom.theme ? currentRoom.theme.wallB[0] : null,
      floorColor: currentRoom.theme ? currentRoom.theme.floor[0] : null,
      deskCount: currentRoom.seats.length,
      plotCount: PLOT_SLOTS.length,
      walkSpeed: WALK_SPEED,
      characterCount: characters.size,
      geoOk: !!currentRoom.geo,
      room: roomDebug(),
      sunLevel,
      parrots: parrots.map(p => ({ mode: p.mode, folded: !!p.folded, wingY: [Number(p.leftWing.rotation.y.toFixed(2)), Number(p.rightWing.rotation.y.toFixed(2))] })),
      characters: chars,
      plots,
      groundPetCount: groundPets.length,
      parrotCount: parrots.length,
      cameraPos: camera.position.toArray().map(n => Number(n.toFixed(2))),
      target: controls.target.toArray().map(n => Number(n.toFixed(2))),
    };
  }

  function roomDebug() {
    const W = currentRoom.W || 16, D = currentRoom.D || 9;
    const out = { bookshelf: null, whiteboard: null, sunlight: [] };
    indoorGroup.traverse(o => {
      if (o.userData && o.userData.bookshelf) {
        const left = Math.abs(Math.abs(o.rotation.y) - Math.PI / 2) < 0.01;
        // 检测书架各部件之间是否有共面且重叠的面（闪烁来源）
        o.updateWorldMatrix(true, true);
        const boxes = [];
        o.traverse(m => { if (m.isMesh) boxes.push(new Box3().setFromObject(m)); });
        let coplanar = 0;
        const eps = 0.004;
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          const A = boxes[i], B = boxes[j];
          // 只统计互相穿插（体积重叠）的部件：贴在一起的接触面不算闪烁
          if (!['x', 'y', 'z'].every(k => Math.min(A.max[k], B.max[k]) - Math.max(A.min[k], B.min[k]) > 0.003)) continue;
          for (const ax of ['x', 'y', 'z']) {
            const others = ['x', 'y', 'z'].filter(k => k !== ax);
            const overlap = others.every(k => Math.min(A.max[k], B.max[k]) - Math.max(A.min[k], B.min[k]) > 0.005);
            if (!overlap) continue;
            for (const fa of [A.min[ax], A.max[ax]]) for (const fb of [B.min[ax], B.max[ax]]) if (Math.abs(fa - fb) < eps) coplanar++;
          }
        }
        out.bookshelf = { parts: boxes.length, coplanar, wall: left ? 'left' : 'back', offset: Number((left ? o.position.x - (-W + 0.11) - 0.17 : o.position.z - (-D / 2 + 0.11) - 0.17).toFixed(3)), pos: o.position.toArray().map(n => +n.toFixed(3)) };
      }
      if (o.userData && o.userData.whiteboard) {
        let art = false;
        o.traverse(m => { if (m.userData && m.userData.whiteboardArt && m.material.map) art = true; });
        out.whiteboard = { art };
      }
      if (o.userData && o.userData.sunlight) out.sunlight.push({ visible: o.visible, opacity: Number(o.userData.patchMat.opacity.toFixed(3)) });
    });
    return out;
  }

  function clickPlot(plotId) {
    if (!plotEntries.has(plotId)) return false;
    const rect = renderer.domElement.getBoundingClientRect();
    onPlotClick(plotId, { clientX: rect.left + rect.width * 0.62, clientY: rect.top + rect.height * 0.45 });
    return true;
  }

  return { update, resize, focus, triggerAction, triggerWave, unmount, getDebugState, clickPlot, setPaused, isRunning: () => !!raf };
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const Scene3D = {
  mount(container, opts) { if (inst) inst.unmount(); inst = createScene3D(container, opts); return inst; },
  update(data) { if (inst) inst.update(data); },
  resize() { if (inst) inst.resize(); },
  focus(preset) { if (inst) inst.focus(preset); },
  triggerAction(uid, action, plotId) { if (inst) inst.triggerAction(uid, action, plotId); },
  triggerWave(uid) { if (inst) inst.triggerWave(uid); },
  unmount() { if (inst) { inst.unmount(); inst = null; } },
  setPaused(p) { if (inst && inst.setPaused) inst.setPaused(p); },
  getDebugState() { return inst ? inst.getDebugState() : null; },
  clickPlot(plotId) { return inst ? inst.clickPlot(plotId) : false; },
};

window.Scene3D = Scene3D;
export default Scene3D;
