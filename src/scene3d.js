import * as THREE from 'three';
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

// 12 desks in 3 rows x 4 cols inside the cozy study room (x: -11.5..1.5, z: -6..6)
const DESK_SLOTS = [];
{
  const xs = [-8.1, -5.6, -3.1, -0.6];
  const zs = [-3.6, -0.1, 3.4];
  let id = 1;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      DESK_SLOTS.push({ id: id++, x: xs[c], z: zs[r], row: r, col: c });
    }
  }
}

// 16 raised soil plots in 4x4 grid inside the fenced outdoor garden (x: 3.5..14.5, z: -5.5..5.5)
const PLOT_SLOTS = [];
{
  const xs = [5.3, 7.7, 10.1, 12.5];
  const zs = [-3.6, -1.2, 1.2, 3.6];
  let id = 1;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      PLOT_SLOTS.push({ plotId: id++, x: xs[c], z: zs[r], row: r, col: c });
    }
  }
}

// Camera presets
const CAM_PRESETS = {
  overview: { pos: [3.0, 15.5, 20.5], target: [1.5, 0.4, 0.0] },
  indoor:   { pos: [-5.0, 10.5, 13.0], target: [-4.8, 0.6, -0.2] },
  garden:   { pos: [9.0, 11.0, 13.2], target: [8.9, 0.2, 0.0] },
};

const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function mat(color, roughness = 0.85, metalness = 0.04, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true, ...extra });
}

function addShadow(mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

// ---------- Low-Poly Desk Decor Builders ----------
function buildDeskDecor(decorList) {
  const group = new THREE.Group();
  const nonPets = (decorList || []).filter(d => d && d.category !== 'pet');
  const spots = [
    [-0.58, 0.77, -0.18],
    [0.58, 0.77, -0.16],
    [0.54, 0.77, 0.16],
    [-0.56, 0.77, 0.16],
    [0.26, 0.77, -0.24],
    [-0.28, 0.77, -0.24],
  ];
  nonPets.slice(0, spots.length).forEach((item, idx) => {
    const [sx, sy, sz] = spots[idx];
    const g = new THREE.Group();
    g.position.set(sx, sy, sz);
    const cat = item.category;
    const slug = item.slug || '';
    if (cat === 'lamp') {
      const base = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.03, 7), mat(0x5A5650, 0.6)));
      base.position.y = 0.015;
      const stem = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 6), mat(0x6E6A63, 0.5)));
      stem.position.y = 0.12;
      const shadeColor = slug === 'lemonlamp' ? 0xF7DF7A : slug === 'banker' ? 0x4E8A67 : slug === 'moonlamp' ? 0xF4EFE2 : slug === 'mushroom' ? 0xE6A77A : 0xF5E7C8;
      const shadeGeo = (slug === 'moonlamp' || slug === 'cloudlamp') ? new THREE.DodecahedronGeometry(0.09, 0) : new THREE.ConeGeometry(0.11, 0.11, 7);
      const shade = addShadow(new THREE.Mesh(shadeGeo, mat(shadeColor, 0.4, 0, { emissive: shadeColor, emissiveIntensity: 0.35 })));
      shade.position.y = 0.24;
      shade.userData.isLampShade = true;
      g.add(base, stem, shade);
    } else if (cat === 'plant' || cat === 'flower') {
      const pot = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.11, 7), mat(0xD8B899, 0.85)));
      pot.position.y = 0.055;
      g.add(pot);
      const leafCol = cat === 'flower' ? 0x6AA36B : 0x568C5A;
      for (let i = 0; i < 3; i++) {
        const leaf = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), mat(leafCol, 0.8)));
        const a = (i / 3) * Math.PI * 2;
        leaf.position.set(Math.cos(a) * 0.04, 0.14 + (i % 2) * 0.03, Math.sin(a) * 0.04);
        g.add(leaf);
      }
      if (cat === 'flower') {
        const fCol = slug === 'sunflower' ? 0xF0C341 : slug === 'lavender' ? 0x9B7EC4 : slug === 'rose' || slug === 'tulip' ? 0xE06C7A : slug === 'cherry' ? 0xF2B8C6 : 0xF5F2E8;
        const blossom = addShadow(new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), mat(fCol, 0.65)));
        blossom.position.y = 0.22;
        g.add(blossom);
      }
    } else if (cat === 'cup') {
      const cupCol = slug === 'matcha' ? 0x7BA66E : slug === 'boba' ? 0xD9B58C : slug === 'soda' ? 0x9ED8C2 : 0xEFEAE0;
      const cup = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.095, 7), mat(cupCol, 0.5)));
      cup.position.y = 0.048;
      g.add(cup);
    } else if (cat === 'frame') {
      const fr = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.025), mat(0xA9835C, 0.75)));
      fr.position.y = 0.085;
      fr.rotation.x = -0.15;
      const pic = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 0.03), mat(0xCFE0D4, 0.7));
      pic.position.y = 0.085;
      pic.rotation.x = -0.15;
      g.add(fr, pic);
    } else if (cat === 'music') {
      const spk = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.07), mat(0x9C7856, 0.75)));
      spk.position.y = 0.04;
      g.add(spk);
    }
    group.add(g);
  });
  return group;
}

// ---------- Articulated Low-Poly 3D Character ----------
function buildCharacter(user) {
  const pal = AV_PALETTE[user.avatar] || AV_PALETTE.a1;
  const root = new THREE.Group();

  // Hips pivot
  const hips = new THREE.Group();
  hips.position.y = 0.54;
  root.add(hips);

  // Torso pivot (at hips so rotation.x pitches the upper body forward naturally for bend-down!)
  const torso = new THREE.Group();
  hips.add(torso);

  const chest = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.22), mat(pal.shirt, 0.8)));
  chest.position.y = 0.23;
  torso.add(chest);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.57;
  torso.add(headGroup);

  const headMesh = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 1), mat(pal.skin, 0.85)));
  headMesh.scale.set(0.95, 1.0, 0.92);
  headGroup.add(headMesh);

  // Eyes (facing +Z in character local space)
  const eyeMat = mat(0x2A2522, 0.4);
  const eyeGeo = new THREE.SphereGeometry(0.018, 6, 6);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.055, 0.01, 0.145);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.055, 0.01, 0.145);
  headGroup.add(eyeL, eyeR);

  // Hair cap
  const hairMat = mat(pal.hair, 0.85);
  const hairCap = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.178, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat));
  hairCap.position.y = 0.015;
  headGroup.add(hairCap);
  if (pal.style === 'bun') {
    const bun = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), hairMat));
    bun.position.set(0, 0.19, -0.05);
    headGroup.add(bun);
  } else if (pal.style === 'long' || pal.style === 'bob') {
    const backHair = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.30, pal.style === 'long' ? 0.28 : 0.18, 0.12), hairMat));
    backHair.position.set(0, -0.08, -0.10);
    headGroup.add(backHair);
  } else if (pal.style === 'cap') {
    const brim = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.14), hairMat));
    brim.position.set(0, 0.07, 0.14);
    headGroup.add(brim);
  }

  // Arms (pivoted at shoulders)
  function makeArm(side) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.23, 0.39, 0);
    const sleeve = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.30, 0.10), mat(pal.shirt, 0.8)));
    sleeve.position.y = -0.14;
    const hand = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 6), mat(pal.skin, 0.85)));
    hand.position.y = -0.31;
    arm.add(sleeve, hand);
    return arm;
  }
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torso.add(leftArm, rightArm);

  // Legs (pivoted at hips)
  const pantMat = mat(0x47515C, 0.85);
  const shoeMat = mat(0x3B3632, 0.8);
  function makeLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.095, 0, 0);
    const upper = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 0.12), pantMat));
    upper.position.y = -0.22;
    const shoe = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.18), shoeMat));
    shoe.position.set(0, -0.47, 0.03);
    leg.add(upper, shoe);
    return leg;
  }
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  hips.add(leftLeg, rightLeg);

  return { root, hips, torso, headGroup, leftArm, rightArm, leftLeg, rightLeg };
}

// ---------- Low-Poly Pets (Multi-Pet + Dual-Wing Flapping Parrot) ----------
const PET_STYLE = {
  pet_cat:      { body: 0xE6A15C, ear: 0xD98B45, scale: 1.0,  shape: 'quad' },
  pet_dog:      { body: 0xDEC087, ear: 0xC49F62, scale: 1.15, shape: 'quad' },
  pet_shiba:    { body: 0xD99A5B, ear: 0xF5EBDC, scale: 1.1,  shape: 'quad' },
  pet_corgi:    { body: 0xD98A48, ear: 0xF4EEE4, scale: 1.05, shape: 'corgi' },
  pet_fox:      { body: 0xDF7642, ear: 0xF5EFE6, scale: 1.05, shape: 'fox' },
  pet_rabbit:   { body: 0xEFEAE2, ear: 0xE5C1C5, scale: 0.85, shape: 'rabbit' },
  pet_hamster:  { body: 0xE0B482, ear: 0xF5E7D3, scale: 0.62, shape: 'round' },
  pet_turtle:   { body: 0x6F9B66, ear: 0x9BB57E, scale: 0.78, shape: 'turtle' },
  pet_hedgehog: { body: 0x8A7565, ear: 0xE3D3BE, scale: 0.72, shape: 'hedgehog' },
  pet_penguin:  { body: 0x3A434D, ear: 0xF2F3F5, scale: 0.92, shape: 'penguin' },
  pet_panda:    { body: 0xF3F2EE, ear: 0x2D2D30, scale: 1.08, shape: 'panda' },
};

function buildGroundPet(slug) {
  const st = PET_STYLE[slug] || PET_STYLE.pet_cat;
  const g = new THREE.Group();
  const s = st.scale;

  if (st.shape === 'turtle') {
    const shell = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 * s, 0), mat(st.body, 0.8)));
    shell.scale.set(1.0, 0.6, 1.25);
    shell.position.y = 0.11 * s;
    const head = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.07 * s, 6, 6), mat(st.ear, 0.8)));
    head.position.set(0, 0.09 * s, 0.21 * s);
    g.add(shell, head);
  } else if (st.shape === 'penguin') {
    const body = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.14 * s, 0.30 * s, 7), mat(st.body, 0.75)));
    body.position.y = 0.17 * s;
    const belly = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, 0.22 * s, 0.08 * s), mat(st.ear, 0.8)));
    belly.position.set(0, 0.15 * s, 0.09 * s);
    const beak = addShadow(new THREE.Mesh(new THREE.ConeGeometry(0.035 * s, 0.08 * s, 5), mat(0xE89C3B, 0.6)));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.28 * s, 0.13 * s);
    g.add(body, belly, beak);
  } else {
    const bodyLen = st.shape === 'corgi' ? 0.38 : st.shape === 'round' ? 0.24 : 0.30;
    const body = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.20 * s, 0.17 * s, bodyLen * s), mat(st.body, 0.85)));
    body.position.y = 0.15 * s;
    const head = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.12 * s, 0), mat(st.body, 0.85)));
    head.position.set(0, 0.24 * s, (bodyLen * 0.5 + 0.05) * s);
    g.add(body, head);

    const earGeo = st.shape === 'rabbit'
      ? new THREE.BoxGeometry(0.04 * s, 0.15 * s, 0.04 * s)
      : new THREE.ConeGeometry(0.045 * s, 0.09 * s, 4);
    const earL = addShadow(new THREE.Mesh(earGeo, mat(st.ear, 0.8)));
    const earR = earL.clone();
    const earY = st.shape === 'rabbit' ? 0.36 * s : 0.34 * s;
    earL.position.set(-0.065 * s, earY, (bodyLen * 0.5 + 0.04) * s);
    earR.position.set(0.065 * s, earY, (bodyLen * 0.5 + 0.04) * s);
    g.add(earL, earR);

    if (st.shape === 'panda') {
      const band = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.21 * s, 0.12 * s, 0.11 * s), mat(0x2D2D30, 0.85)));
      band.position.set(0, 0.15 * s, 0.04 * s);
      g.add(band);
    }
    if (st.shape === 'fox') {
      const tail = addShadow(new THREE.Mesh(new THREE.ConeGeometry(0.07 * s, 0.24 * s, 5), mat(st.body, 0.85)));
      tail.rotation.x = -Math.PI * 0.38;
      tail.position.set(0, 0.18 * s, -0.22 * s);
      g.add(tail);
    }
  }
  return g;
}

// Parrot with TWO articulated wings (left + right) that spread & flap while flying
function buildParrot() {
  const g = new THREE.Group();
  const body = addShadow(new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.30, 7), mat(0xDE4B3E, 0.75)));
  body.rotation.x = Math.PI * 0.42;
  g.add(body);

  const head = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), mat(0xE85345, 0.75)));
  head.position.set(0, 0.08, 0.13);
  g.add(head);

  const beak = addShadow(new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.08, 5), mat(0xF0C34A, 0.6)));
  beak.rotation.x = Math.PI * 0.55;
  beak.position.set(0, 0.06, 0.22);
  g.add(beak);

  const tail = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.26), mat(0x3D7EC4, 0.75)));
  tail.position.set(0, -0.05, -0.22);
  tail.rotation.x = -0.2;
  g.add(tail);

  function makeWing(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.075, 0.04, 0.02);
    const inner = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.022, 0.15), mat(0xF2BE3B, 0.75)));
    inner.position.set(side * 0.13, 0, -0.01);
    const tip = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.018, 0.11), mat(0x3878C2, 0.75)));
    tip.position.set(side * 0.32, 0, -0.03);
    pivot.add(inner, tip);
    return pivot;
  }
  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  g.add(leftWing, rightWing);

  return { group: g, leftWing, rightWing };
}

// ---------- Crop 3D Growth Stage Meshes (4 stages: 0 empty, 1 sprout, 2 growing, 3 mature) ----------
function buildCropGroup(cropKey, stage) {
  const g = new THREE.Group();
  if (!cropKey || stage <= 0) return g;

  const offsets = [
    [-0.36, -0.34], [0.36, -0.34],
    [-0.36,  0.34], [0.36,  0.34],
  ];

  if (stage === 1) {
    // Stage 1: freshly planted mounds with cute twin-leaf sprouts
    const moundMat = mat(0x5E412D, 0.95);
    const leafMat = mat(0x7CC468, 0.8);
    for (const [ox, oz] of offsets) {
      const m = addShadow(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.07, 6), moundMat), false, true);
      m.position.set(ox, 0.21, oz);
      const l1 = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 0.05), leafMat));
      l1.position.set(ox - 0.04, 0.28, oz);
      l1.rotation.z = 0.45;
      const l2 = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 0.05), leafMat));
      l2.position.set(ox + 0.04, 0.28, oz);
      l2.rotation.z = -0.45;
      g.add(m, l1, l2);
    }
    return g;
  }

  if (stage === 2) {
    // Stage 2: mid-growth crop-specific foliage
    const green = cropKey === 'lettuce' ? 0x6BBF64 : cropKey === 'radish' ? 0x5BA35B : cropKey === 'tomato' ? 0x4E8F52 : 0x569A58;
    const leafMat = mat(green, 0.82);
    for (const [ox, oz] of offsets) {
      if (cropKey === 'tomato') {
        const stake = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 5), mat(0xA67F54, 0.9)));
        stake.position.set(ox, 0.48, oz);
        const bush = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), leafMat));
        bush.position.set(ox, 0.38, oz);
        g.add(stake, bush);
      } else if (cropKey === 'radish') {
        for (let i = 0; i < 3; i++) {
          const leaf = addShadow(new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 5), leafMat));
          const a = (i / 3) * Math.PI * 2;
          leaf.position.set(ox + Math.cos(a) * 0.06, 0.31, oz + Math.sin(a) * 0.06);
          leaf.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
          g.add(leaf);
        }
      } else {
        const rosette = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), leafMat));
        rosette.scale.set(1.1, 0.68, 1.1);
        rosette.position.set(ox, 0.28, oz);
        g.add(rosette);
        if (cropKey === 'strawberry') {
          const fl = new THREE.Mesh(new THREE.SphereGeometry(0.032, 5, 5), mat(0xFAF8F0, 0.6));
          fl.position.set(ox + 0.08, 0.36, oz + 0.05);
          g.add(fl);
        }
      }
    }
    return g;
  }

  // Stage 3: mature harvestable crops + floating golden harvest indicator
  for (const [ox, oz] of offsets) {
    if (cropKey === 'lettuce') {
      const outer = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mat(0x63B55C, 0.8)));
      outer.scale.set(1.12, 0.72, 1.12);
      outer.position.set(ox, 0.31, oz);
      const inner = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), mat(0x98DA7A, 0.75)));
      inner.position.set(ox, 0.38, oz);
      g.add(outer, inner);
    } else if (cropKey === 'radish') {
      const root = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), mat(0xDC535C, 0.7)));
      root.scale.set(1.0, 1.05, 1.0);
      root.position.set(ox, 0.26, oz);
      g.add(root);
      const leafMat = mat(0x559E56, 0.82);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const leaf = addShadow(new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 5), leafMat));
        leaf.position.set(ox + Math.cos(a) * 0.07, 0.45, oz + Math.sin(a) * 0.07);
        leaf.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
        g.add(leaf);
      }
    } else if (cropKey === 'tomato') {
      const stake = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.78, 5), mat(0x9D754A, 0.9)));
      stake.position.set(ox, 0.56, oz);
      const vine = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mat(0x498C4E, 0.82)));
      vine.scale.set(1.0, 1.25, 1.0);
      vine.position.set(ox, 0.48, oz);
      g.add(stake, vine);
      const fruitMat = mat(0xDF4234, 0.45);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        const tom = addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 6), fruitMat));
        tom.position.set(ox + Math.cos(a) * 0.16, 0.42 + (i % 2) * 0.14, oz + Math.sin(a) * 0.16);
        g.add(tom);
      }
    } else if (cropKey === 'strawberry') {
      const bush = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mat(0x4F9654, 0.82)));
      bush.scale.set(1.15, 0.75, 1.15);
      bush.position.set(ox, 0.30, oz);
      g.add(bush);
      const berryMat = mat(0xE03C5C, 0.5);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const b = addShadow(new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.10, 6), berryMat));
        b.rotation.x = Math.PI;
        b.position.set(ox + Math.cos(a) * 0.16, 0.30, oz + Math.sin(a) * 0.16);
        g.add(b);
      }
    }
  }

  // Subtle floating ready-to-harvest golden diamond beacon
  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    mat(0xF5CE4E, 0.25, 0.1, { emissive: 0xF5C23B, emissiveIntensity: 0.45 })
  );
  beacon.position.set(0, 1.05, 0);
  beacon.userData.isReadyBeacon = true;
  g.add(beacon);

  return g;
}

// ---------- Main Scene3D Controller ----------
let inst = null;

function createScene3D(container, opts = {}) {
  const onPlotClick = opts.onPlotClick || (() => {});
  const onDeskClick = opts.onDeskClick || (() => {});

  // DOM wrapper: canvas + crisp HUD overlay layer for labels/plot tips
  container.innerHTML = '';
  const hud = document.createElement('div');
  hud.className = 's3d-hud';
  container.appendChild(hud);

  const w = Math.max(320, container.clientWidth || window.innerWidth);
  const h = Math.max(240, container.clientHeight || window.innerHeight - 56);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xDCE8E2);
  scene.fog = new THREE.Fog(0xDCE8E2, 34, 72);

  const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 140);
  camera.position.set(...CAM_PRESETS.overview.pos);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.insertBefore(renderer.domElement, hud);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.44;
  controls.minPolarAngle = Math.PI * 0.12;
  controls.minDistance = 8.5;
  controls.maxDistance = 42;
  controls.target.set(...CAM_PRESETS.overview.target);
  controls.update();

  // Lighting
  const hemi = new THREE.HemisphereLight(0xFFFDF5, 0x99AE8F, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xFFF4DF, 1.35);
  sun.position.set(16, 24, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 65;
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 18;
  sun.shadow.camera.bottom = -18;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const indoorLight = new THREE.PointLight(0xFFE7BD, 0.65, 20, 1.5);
  indoorLight.position.set(-4.5, 3.3, 0);
  scene.add(indoorLight);

  // ---------- Static Environment ----------
  const envGroup = new THREE.Group();
  scene.add(envGroup);

  // Outer lush sage lawn
  const lawn = addShadow(new THREE.Mesh(new THREE.BoxGeometry(42, 0.4, 28), mat(0xC0D3AE, 0.95)), false, true);
  lawn.position.set(1.5, -0.2, 0);
  envGroup.add(lawn);

  // Indoor Study Room Base & Warm Oak Floor (x: -11.5..1.5, z: -6..6)
  const roomFloor = addShadow(new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.14, 12.0), mat(0xDFC7A4, 0.85)), false, true);
  roomFloor.position.set(-5.0, 0.07, 0);
  envGroup.add(roomFloor);

  // Subtle floor plank lines
  const plankMat = mat(0xD3B992, 0.9);
  for (let z = -5.0; z <= 5.0; z += 2.0) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.01, 0.04), plankMat);
    strip.position.set(-5.0, 0.145, z);
    envGroup.add(strip);
  }

  // Back wall (z = -6) & Left wall (x = -11.5)
  const wallMat = mat(0xF5F1E8, 0.92);
  const trimMat = mat(0xC4A47C, 0.82);
  const backWall = addShadow(new THREE.Mesh(new THREE.BoxGeometry(13.2, 3.4, 0.24), wallMat));
  backWall.position.set(-5.0, 1.75, -6.0);
  const leftWall = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.4, 12.2), wallMat));
  leftWall.position.set(-11.5, 1.75, 0);
  const frontCurb = addShadow(new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.26, 0.20), trimMat));
  frontCurb.position.set(-5.0, 0.18, 6.0);
  envGroup.add(backWall, leftWall, frontCurb);

  // Back wall sunlit windows (decorative low-poly frames)
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xD7ECF2, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.45 });
  for (const wx of [-7.8, -4.4, -1.0]) {
    const frame = addShadow(new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 0.28), trimMat));
    frame.position.set(wx, 2.1, -6.0);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.28, 0.30), glassMat);
    pane.position.set(wx, 2.1, -6.0);
    envGroup.add(frame, pane);
  }

  // Right glass wall separating study room & garden (x = 1.5), with open doorway z = -1.15..1.15
  for (const [zPos, len] of [[-3.6, 4.9], [3.6, 4.9]]) {
    const gWall = new THREE.Mesh(new THREE.BoxGeometry(0.10, 3.1, len), glassMat);
    gWall.position.set(1.5, 1.65, zPos);
    const topBeam = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, len), trimMat));
    topBeam.position.set(1.5, 3.25, zPos);
    const botBeam = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, len), trimMat));
    botBeam.position.set(1.5, 0.16, zPos);
    envGroup.add(gWall, topBeam, botBeam);
  }
  // Doorway header & oak posts
  const doorTop = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 2.5), trimMat));
  doorTop.position.set(1.5, 3.25, 0);
  const doorPost1 = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.3, 0.18), trimMat));
  doorPost1.position.set(1.5, 1.65, -1.15);
  const doorPost2 = doorPost1.clone();
  doorPost2.position.z = 1.15;
  envGroup.add(doorTop, doorPost1, doorPost2);

  // Cozy indoor bookshelves & wall plant along back-left
  function buildBookshelf(x, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0.14, z);
    g.rotation.y = rotY;
    const body = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.7, 0.38), mat(0xB8936A, 0.85)));
    body.position.y = 0.85;
    g.add(body);
    const bookColors = [0x7E9A86, 0xC48C7E, 0x6F87A6, 0xD9BE98, 0xA58C9C];
    for (let row = 0; row < 3; row++) {
      for (let b = 0; b < 5; b++) {
        const bk = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.30, 0.26), mat(bookColors[(row + b) % bookColors.length], 0.8)));
        bk.position.set(-0.52 + b * 0.25, 0.35 + row * 0.48, 0.06);
        g.add(bk);
      }
    }
    return g;
  }
  envGroup.add(buildBookshelf(-10.5, -5.55));
  envGroup.add(buildBookshelf(-11.1, -3.2, Math.PI / 2));

  // Cozy indoor sofa & coffee table on the left lounge strip
  {
    const sofa = new THREE.Group();
    sofa.position.set(-10.65, 0.14, 0.6);
    const seat = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.38, 2.2), mat(0x88A18E, 0.88)));
    seat.position.y = 0.22;
    const back = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 2.2), mat(0x76917D, 0.88)));
    back.position.set(-0.38, 0.48, 0);
    sofa.add(seat, back);
    envGroup.add(sofa);
  }

  // Decorative indoor potted tree
  function buildPottedTree(x, z, scale = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, 0.14, z);
    const pot = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.16 * scale, 0.36 * scale, 7), mat(0xD8C5AF, 0.85)));
    pot.position.y = 0.18 * scale;
    const trunk = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.045 * scale, 0.06 * scale, 0.65 * scale, 6), mat(0x8A6748, 0.9)));
    trunk.position.y = 0.62 * scale;
    const crown = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.38 * scale, 0), mat(0x639468, 0.82)));
    crown.position.y = 1.05 * scale;
    g.add(pot, trunk, crown);
    return g;
  }
  envGroup.add(buildPottedTree(0.85, -5.25, 1.0));
  envGroup.add(buildPottedTree(0.85, 5.25, 0.92));

  // Stone stepping path from doorway into garden
  const stoneMat = mat(0xDCD5C7, 0.92);
  for (const [sx, sz, r] of [[1.9, 0, 0.42], [2.6, 0.1, 0.38], [3.3, -0.05, 0.42], [4.0, 0, 0.36]]) {
    const st = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, 0.06, 7), stoneMat), false, true);
    st.position.set(sx, 0.03, sz);
    envGroup.add(st);
  }

  // Outdoor Garden Yard Base (soft pebble/garden earth surround under the 16 raised beds)
  const gardenGround = addShadow(new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.05, 11.0), mat(0xD5CDB9, 0.95)), false, true);
  gardenGround.position.set(8.9, 0.025, 0);
  envGroup.add(gardenGround);

  // Wooden Fence enclosing the 16-plot garden (x: 3.4..14.4, z: -5.5..5.5), gate open at x=3.4, z=-1.1..1.1
  const fenceMat = mat(0xB88E63, 0.88);
  function addFenceRun(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const posts = Math.max(2, Math.round(len / 1.8) + 1);
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      const post = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 0.12), fenceMat));
      post.position.set(x1 + dx * t, 0.41, z1 + dz * t);
      envGroup.add(post);
    }
    for (const ry of [0.28, 0.62]) {
      const rail = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, len), fenceMat));
      rail.position.set((x1 + x2) / 2, ry, (z1 + z2) / 2);
      rail.rotation.y = angle;
      envGroup.add(rail);
    }
  }
  addFenceRun(3.4, -5.5, 14.4, -5.5); // north
  addFenceRun(14.4, -5.5, 14.4, 5.5); // east
  addFenceRun(3.4, 5.5, 14.4, 5.5);   // south
  addFenceRun(3.4, -5.5, 3.4, -1.15); // west north of gate
  addFenceRun(3.4, 1.15, 3.4, 5.5);   // west south of gate

  // Cute low-poly outdoor trees around perimeter
  function buildOutdoorTree(x, z, s = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const trunk = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.20 * s, 1.1 * s, 6), mat(0x8B6647, 0.9)));
    trunk.position.y = 0.55 * s;
    const c1 = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 * s, 0), mat(0x6D9F68, 0.85)));
    c1.position.y = 1.55 * s;
    const c2 = addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.62 * s, 0), mat(0x7FB176, 0.85)));
    c2.position.set(0.32 * s, 2.05 * s, 0.15 * s);
    g.add(trunk, c1, c2);
    return g;
  }
  envGroup.add(buildOutdoorTree(16.2, -5.8, 1.15));
  envGroup.add(buildOutdoorTree(16.5, 4.8, 1.0));
  envGroup.add(buildOutdoorTree(2.4, -7.2, 0.95));
  envGroup.add(buildOutdoorTree(-13.2, -5.5, 1.1));
  envGroup.add(buildOutdoorTree(-13.0, 5.2, 0.95));

  // ---------- 12 Static Desk Structures (decor & monitor glow updated dynamically) ----------
  const deskGroup = new THREE.Group();
  scene.add(deskGroup);
  const deskMeshes = [];
  const deskClickables = [];

  for (const slot of DESK_SLOTS) {
    const dg = new THREE.Group();
    dg.position.set(slot.x, 0.14, slot.z);

    // Desk tabletop + 4 legs
    const top = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.78), mat(0xE2C7A2, 0.78)));
    top.position.y = 0.74;
    dg.add(top);
    const legMat = mat(0x474A4E, 0.65);
    for (const [lx, lz] of [[-0.68, -0.32], [0.68, -0.32], [-0.68, 0.32], [0.68, 0.32]]) {
      const leg = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.05), legMat));
      leg.position.set(lx, 0.36, lz);
      dg.add(leg);
    }

    // Monitor + stand + keyboard
    const stand = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.08), legMat));
    stand.position.set(0, 0.84, -0.18);
    const screenFrame = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.035), mat(0x2D3136, 0.5)));
    screenFrame.position.set(0, 1.02, -0.18);
    const screenMat = mat(0x88A3B3, 0.3, 0, { emissive: 0x628AA8, emissiveIntensity: 0.15 });
    const screenFace = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.28, 0.04), screenMat);
    screenFace.position.set(0, 1.02, -0.175);
    const kb = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.12), mat(0xEAE6DE, 0.7)));
    kb.position.set(0, 0.78, 0.08);
    dg.add(stand, screenFrame, screenFace, kb);

    // Office chair behind desk (z = +0.58)
    const chair = new THREE.Group();
    chair.position.set(0, 0, 0.58);
    const cSeat = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.44), mat(0x6D7D72, 0.85)));
    cSeat.position.y = 0.44;
    const cBack = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.07), mat(0x6D7D72, 0.85)));
    cBack.position.set(0, 0.70, 0.20);
    const cStem = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 6), legMat));
    cStem.position.y = 0.21;
    const cBase = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 6), legMat));
    cBase.position.y = 0.02;
    chair.add(cSeat, cBack, cStem, cBase);
    dg.add(chair);

    // Click hitbox for desk
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.3), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(0, 0.6, 0.2);
    hit.userData.deskId = slot.id;
    dg.add(hit);
    deskClickables.push(hit);

    // Dynamic decor container
    const decorHolder = new THREE.Group();
    dg.add(decorHolder);

    deskGroup.add(dg);
    deskMeshes.push({ slot, group: dg, screenMat, decorHolder });
  }

  // Optional Foosball Table (shown when office.facilities.foosball is true)
  const foosGroup = new THREE.Group();
  foosGroup.position.set(-10.45, 0.14, 3.6);
  foosGroup.visible = false;
  {
    const body = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 1.65), mat(0xA6784B, 0.8)));
    body.position.y = 0.72;
    const pitch = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.04, 1.46), mat(0x4E8E5A, 0.85)));
    pitch.position.y = 0.83;
    const lMat = mat(0x3E4145, 0.7);
    for (const [lx, lz] of [[-0.44, -0.72], [0.44, -0.72], [-0.44, 0.72], [0.44, 0.72]]) {
      const leg = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.66, 0.08), lMat));
      leg.position.set(lx, 0.33, lz);
      foosGroup.add(leg);
    }
    const rodMat = mat(0xC8CDD0, 0.3, 0.7);
    for (let i = -2; i <= 2; i++) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.32, 6), rodMat);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, 0.88, i * 0.28);
      foosGroup.add(rod);
    }
    foosGroup.add(body, pitch);
  }
  scene.add(foosGroup);

  // ---------- 16 Distinct Raised Soil Plots ----------
  const plotGroup = new THREE.Group();
  scene.add(plotGroup);
  const plotEntries = new Map();
  const plotClickables = [];

  const frameWoodMat = mat(0xA67C52, 0.88);
  const soilMat = mat(0x6B4B34, 0.96);
  const furrowMat = mat(0x5A3E2A, 0.96);

  for (const ps of PLOT_SLOTS) {
    const pg = new THREE.Group();
    pg.position.set(ps.x, 0.05, ps.z);

    // Raised wooden border box
    const border = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.20, 1.76), frameWoodMat));
    border.position.y = 0.10;
    pg.add(border);

    // Rich dark soil bed inside frame
    const soil = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 1.56), soilMat), false, true);
    soil.position.y = 0.13;
    pg.add(soil);

    // 3 neat tilled furrow ridges
    for (const fz of [-0.42, 0, 0.42]) {
      const ridge = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.05, 0.18), furrowMat), false, true);
      ridge.position.set(0, 0.22, fz);
      pg.add(ridge);
    }

    // Hover highlight ring (hidden by default)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1.06, 4),
      new THREE.MeshBasicMaterial({ color: 0xF2C94C, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.rotation.z = Math.PI / 4;
    ring.position.y = 0.24;
    ring.visible = false;
    pg.add(ring);

    // Click hitbox
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.85, 1.82), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.42;
    hit.userData.plotId = ps.plotId;
    pg.add(hit);
    plotClickables.push(hit);

    const cropHolder = new THREE.Group();
    pg.add(cropHolder);

    plotGroup.add(pg);
    plotEntries.set(ps.plotId, { slot: ps, group: pg, ring, cropHolder, data: null, sig: '' });
  }

  // ---------- Dynamic Entities: Characters, Pets, Particles ----------
  const charGroup = new THREE.Group();
  scene.add(charGroup);
  const characters = new Map(); // uid -> character state

  const petGroup = new THREE.Group();
  scene.add(petGroup);
  let groundPets = [];
  let parrots = [];

  const particleGroup = new THREE.Group();
  scene.add(particleGroup);
  const particles = [];

  function spawnParticles(x, y, z, color = 0x7A573B, count = 8) {
    const pMat = mat(color, 0.8);
    const pGeo = new THREE.DodecahedronGeometry(0.045, 0);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(pGeo, pMat);
      m.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
      particleGroup.add(m);
      particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 1.1,
        vy: 1.2 + Math.random() * 1.2,
        vz: (Math.random() - 0.5) * 1.1,
        life: 0.75 + Math.random() * 0.35,
        maxLife: 1.1,
      });
    }
  }

  // Label elements in HUD
  const labelEls = new Map(); // uid -> HTMLElement
  const plotTipEl = document.createElement('div');
  plotTipEl.className = 's3d-plot-tip';
  plotTipEl.hidden = true;
  hud.appendChild(plotTipEl);

  function ensureLabel(uid, name) {
    let el = labelEls.get(uid);
    if (!el) {
      el = document.createElement('div');
      el.className = 's3d-name';
      hud.appendChild(el);
      labelEls.set(uid, el);
    }
    el.dataset.name = name;
    return el;
  }

  // Smooth camera transition
  let camAnim = null;
  function focus(preset) {
    const p = CAM_PRESETS[preset] || CAM_PRESETS.overview;
    camAnim = {
      t: 0,
      dur: 0.55,
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(...p.pos),
      fromTarget: controls.target.clone(),
      toTarget: new THREE.Vector3(...p.target),
    };
  }

  // Compute walkable waypoints from a desk/lounge to beside a garden plot
  function buildWalkPath(startX, startZ, plotSlot) {
    // Stand just to the west side of the plot
    const standX = plotSlot.x - 1.08;
    const standZ = plotSlot.z;
    return [
      new THREE.Vector3(startX, 0.14, startZ + 0.95),
      new THREE.Vector3(0.65, 0.14, startZ > 0 ? 1.65 : -1.65),
      new THREE.Vector3(0.85, 0.14, 0),
      new THREE.Vector3(2.8, 0.05, 0),
      new THREE.Vector3(4.1, 0.05, standZ),
      new THREE.Vector3(standX, 0.05, standZ),
    ];
  }

  // Trigger a character walking out to a plot and performing the bend-down planting/harvesting animation
  function triggerAction(uid, action, plotId) {
    const ch = characters.get(uid);
    const pe = plotEntries.get(plotId);
    if (!ch || !pe) return;
    const path = buildWalkPath(ch.homeX, ch.homeZ, pe.slot);
    ch.state = 'walkToPlot';
    ch.action = action; // 'plant' | 'harvest'
    ch.targetPlotId = plotId;
    ch.targetPlotPos = new THREE.Vector3(pe.slot.x, 0.05, pe.slot.z);
    ch.waypoints = path;
    ch.wpIdx = 0;
    ch.bendTimer = 0;
    ch.walkPhase = 0;
  }

  // Sync office desks, members, pets, facilities, and farm plots
  let latestState = null;
  let latestFarm = null;
  let lastPetSig = '';

  function update(data = {}) {
    if (data.state) latestState = data.state;
    if (data.farm) latestFarm = data.farm;
    if (typeof data.hour === 'number') setDaylight(data.hour);

    const st = latestState;
    if (st) {
      const fac = (st.office && st.office.facilities) || {};
      foosGroup.visible = !!fac.foosball;

      const onlineSet = new Set((st.live && st.live.online) || []);
      const statuses = (st.live && st.live.statuses) || {};
      const desks = st.desks || [];
      const seenUids = new Set();

      // Update 12 desks & seated characters
      for (let i = 0; i < DESK_SLOTS.length; i++) {
        const dm = deskMeshes[i];
        const d = desks.find(x => x.id === dm.slot.id) || null;
        const user = d && d.user;
        const isOnline = !!(user && onlineSet.has(user.id));

        // Monitor glow
        dm.screenMat.emissiveIntensity = user ? (isOnline ? 0.55 : 0.12) : 0.04;
        dm.screenMat.color.setHex(user ? (isOnline ? 0xA8D4E6 : 0x6F7E8A) : 0x5B646B);

        // Desk decor
        const dSig = user ? JSON.stringify((d.decor || []).filter(x => x.category !== 'pet').map(x => x.slug)) : '';
        if (dm.decorHolder.userData.sig !== dSig) {
          dm.decorHolder.clear();
          if (user && d.decor) dm.decorHolder.add(buildDeskDecor(d.decor));
          dm.decorHolder.userData.sig = dSig;
        }

        if (user) {
          seenUids.add(user.id);
          let ch = characters.get(user.id);
          if (!ch || ch.avatar !== user.avatar) {
            if (ch) charGroup.remove(ch.rig.root);
            const rig = buildCharacter(user);
            charGroup.add(rig.root);
            ch = {
              uid: user.id,
              avatar: user.avatar,
              name: user.nick || user.username,
              rig,
              homeX: dm.slot.x,
              homeZ: dm.slot.z + 0.58,
              state: ch ? ch.state : 'sit',
              action: ch ? ch.action : null,
              targetPlotId: ch ? ch.targetPlotId : null,
              targetPlotPos: ch ? ch.targetPlotPos : null,
              waypoints: ch ? ch.waypoints : [],
              wpIdx: ch ? ch.wpIdx : 0,
              bendTimer: ch ? ch.bendTimer : 0,
              walkPhase: ch ? ch.walkPhase : 0,
              online: isOnline,
              status: statuses[user.id] || '',
            };
            rig.root.position.set(ch.homeX, 0.14, ch.homeZ);
            rig.root.rotation.y = Math.PI; // facing desk (-Z)
            characters.set(user.id, ch);
          } else {
            ch.name = user.nick || user.username;
            ch.homeX = dm.slot.x;
            ch.homeZ = dm.slot.z + 0.58;
            ch.online = isOnline;
            ch.status = statuses[user.id] || '';
            if (ch.state === 'sit') {
              ch.rig.root.position.set(ch.homeX, 0.14, ch.homeZ);
              ch.rig.root.rotation.y = Math.PI;
            }
          }
          const lbl = ensureLabel(user.id, ch.name);
          lbl.innerHTML = `<i class="s3d-dot ${isOnline ? 'on' : ''}"></i><span>${escapeHtml(ch.name)}</span>`;
        }
      }

      // If current logged-in user has no desk yet, still give them a standing character near the doorway so they can walk & farm!
      if (st.me && !seenUids.has(st.me.id)) {
        const u = st.me;
        seenUids.add(u.id);
        let ch = characters.get(u.id);
        if (!ch || ch.avatar !== u.avatar) {
          if (ch) charGroup.remove(ch.rig.root);
          const rig = buildCharacter(u);
          charGroup.add(rig.root);
          ch = {
            uid: u.id,
            avatar: u.avatar,
            name: u.nick || u.username,
            rig,
            homeX: 0.4,
            homeZ: 1.8,
            noDesk: true,
            state: 'sit',
            action: null,
            waypoints: [],
            wpIdx: 0,
            bendTimer: 0,
            walkPhase: 0,
            online: true,
            status: '',
          };
          rig.root.position.set(ch.homeX, 0.14, ch.homeZ);
          characters.set(u.id, ch);
        }
        const lbl = ensureLabel(u.id, ch.name);
        lbl.innerHTML = `<i class="s3d-dot on"></i><span>${escapeHtml(ch.name)}</span>`;
      }

      // Remove departed characters
      for (const [uid, ch] of characters.entries()) {
        if (!seenUids.has(uid)) {
          charGroup.remove(ch.rig.root);
          characters.delete(uid);
          const el = labelEls.get(uid);
          if (el) { el.remove(); labelEls.delete(uid); }
        }
      }

      // Sync ALL placed pets (multi-pet support + flying parrot)
      const allPets = [];
      for (const d of desks) {
        if (!d.user || !d.decor) continue;
        for (const item of d.decor) {
          if (item.category === 'pet') {
            allPets.push({ key: d.user.id + ':' + (item.id || item.slug), slug: item.slug, name: item.name || '' });
          }
        }
      }
      const pSig = allPets.map(p => p.key + ':' + p.slug).join('|');
      if (pSig !== lastPetSig) {
        lastPetSig = pSig;
        petGroup.clear();
        groundPets = [];
        parrots = [];
        const perches = [
          new THREE.Vector3(-10.5, 1.92, -5.55),
          new THREE.Vector3(0.85, 1.52, -5.25),
          new THREE.Vector3(-3.1, 1.25, -3.75),
          new THREE.Vector3(-5.6, 1.25, 3.25),
          new THREE.Vector3(-10.45, 1.06, 3.6),
        ];
        allPets.forEach((p, idx) => {
          if (p.slug === 'pet_parrot') {
            const par = buildParrot();
            const perch = perches[idx % perches.length].clone();
            par.group.position.copy(perch);
            petGroup.add(par.group);
            parrots.push({
              ...par,
              mode: 'perch',
              timer: 2.5 + (idx % 3) * 1.5,
              from: perch.clone(),
              to: perch.clone(),
              flightT: 0,
              flightDur: 4.0,
              perchIdx: idx % perches.length,
              perches,
            });
          } else {
            const mesh = buildGroundPet(p.slug);
            const sx = -8.8 + (idx * 2.1) % 9.0;
            const sz = -4.6 + ((idx * 1.7) % 9.0);
            mesh.position.set(sx, 0.14, sz);
            petGroup.add(mesh);
            groundPets.push({
              mesh,
              x: sx,
              z: sz,
              tx: sx,
              tz: sz,
              wait: 0.6 + (idx % 4) * 0.8,
              phase: idx * 1.3,
              speed: p.slug === 'pet_turtle' ? 0.35 : 0.75,
            });
          }
        });
      }
    }

    // Update 16 farm plots
    if (latestFarm && Array.isArray(latestFarm.plots)) {
      for (const p of latestFarm.plots) {
        const entry = plotEntries.get(p.plotId);
        if (!entry) continue;
        entry.data = p;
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

  function setDaylight(hour) {
    const h = ((hour % 24) + 24) % 24;
    if (h >= 7 && h < 17) {
      scene.background.setHex(0xDCE8E2);
      scene.fog.color.setHex(0xDCE8E2);
      sun.color.setHex(0xFFF5E2);
      sun.intensity = 1.35;
      hemi.intensity = 0.85;
      indoorLight.intensity = 0.55;
    } else if ((h >= 17 && h < 20) || (h >= 5 && h < 7)) {
      scene.background.setHex(0xE8D2BE);
      scene.fog.color.setHex(0xE8D2BE);
      sun.color.setHex(0xFFBC85);
      sun.intensity = 1.05;
      hemi.intensity = 0.72;
      indoorLight.intensity = 0.85;
    } else {
      scene.background.setHex(0x1E2938);
      scene.fog.color.setHex(0x1E2938);
      sun.color.setHex(0x8AA6CC);
      sun.intensity = 0.45;
      hemi.intensity = 0.38;
      indoorLight.intensity = 1.35;
    }
  }

  // ---------- Pointer Raycasting (Hover & Click on 16 Plots + Desks) ----------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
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
      if (hoveredPlotId && plotEntries.has(hoveredPlotId)) {
        plotEntries.get(hoveredPlotId).ring.visible = false;
      }
      hoveredPlotId = nextPlot;
      if (hoveredPlotId && plotEntries.has(hoveredPlotId)) {
        plotEntries.get(hoveredPlotId).ring.visible = true;
      }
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
    const cropNames = { lettuce: '生菜', radish: '萝卜', tomato: '番茄', strawberry: '草莓' };
    if (!p || !p.crop) {
      plotTipEl.innerHTML = `<b>#${entry.slot.plotId} 空菜地</b><span>点击播种</span>`;
    } else if (p.mature) {
      plotTipEl.innerHTML = `<b>#${entry.slot.plotId} ${cropNames[p.crop] || p.crop}</b><span class="ready">已成熟 · ${escapeHtml(p.ownerName || '')}</span>`;
    } else {
      const pct = Math.round((p.progress || 0) * 100);
      plotTipEl.innerHTML = `<b>#${entry.slot.plotId} ${cropNames[p.crop] || p.crop}</b><span>${escapeHtml(p.ownerName || '')} · ${pct}%</span>`;
    }
    plotTipEl.hidden = false;
    plotTipEl.style.left = Math.min(container.clientWidth - 150, Math.max(12, sx + 14)) + 'px';
    plotTipEl.style.top = Math.max(12, sy - 38) + 'px';
  }

  function onPointerDown(ev) {
    downPos = { x: ev.clientX, y: ev.clientY };
  }

  function onPointerUp(ev) {
    if (!downPos) return;
    const dist = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
    downPos = null;
    if (dist > 6) return; // was an orbit drag
    updatePointer(ev);
    raycaster.setFromCamera(pointer, camera);

    const pHits = raycaster.intersectObjects(plotClickables, false);
    if (pHits.length) {
      const plotId = pHits[0].object.userData.plotId;
      onPlotClick(plotId, { clientX: ev.clientX, clientY: ev.clientY });
      return;
    }
    const dHits = raycaster.intersectObjects(deskClickables, false);
    if (dHits.length) {
      const deskId = dHits[0].object.userData.deskId;
      onDeskClick(deskId);
    }
  }

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  // ---------- Resize Handling ----------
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

  // ---------- Animation Loop ----------
  let raf = 0;
  let prevTime = performance.now();
  let elapsed = 0;
  const projVec = new THREE.Vector3();

  function stepCharacter(ch, dt) {
    const { root, hips, torso, leftArm, rightArm, leftLeg, rightLeg } = ch.rig;

    if (ch.state === 'sit') {
      if (ch.noDesk) {
        hips.position.y = THREE.MathUtils.lerp(hips.position.y, 0.54, dt * 8);
        torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, 0, dt * 8);
        leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, dt * 8);
        rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, dt * 8);
        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0, dt * 8);
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, 0, dt * 8);
      } else {
        hips.position.y = THREE.MathUtils.lerp(hips.position.y, 0.38, dt * 8);
        torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, 0.06, dt * 8);
        leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, -1.35, dt * 8);
        rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, -1.35, dt * 8);
        const typeWiggle = ch.online && !reducedMotion() ? Math.sin(elapsed * 7 + ch.uid) * 0.06 : 0;
        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -0.75 + typeWiggle, dt * 8);
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -0.75 - typeWiggle, dt * 8);
      }
      return;
    }

    if (ch.state === 'walkToPlot' || ch.state === 'walkBack') {
      const wp = ch.waypoints[ch.wpIdx];
      if (!wp) {
        if (ch.state === 'walkToPlot') {
          ch.state = ch.action === 'harvest' ? 'bendHarvest' : 'bendPlant';
          ch.bendTimer = 0;
        } else {
          ch.state = 'sit';
          root.position.set(ch.homeX, 0.14, ch.homeZ);
          root.rotation.y = ch.noDesk ? 0 : Math.PI;
        }
        return;
      }
      const dx = wp.x - root.position.x;
      const dz = wp.z - root.position.z;
      const dist = Math.hypot(dx, dz);
      const speed = 5.4;
      if (dist < 0.12) {
        root.position.x = wp.x;
        root.position.z = wp.z;
        root.position.y = wp.y;
        ch.wpIdx++;
      } else {
        const step = Math.min(dist, speed * dt);
        root.position.x += (dx / dist) * step;
        root.position.z += (dz / dist) * step;
        root.position.y = THREE.MathUtils.lerp(root.position.y, wp.y, dt * 8);
        const targetYaw = Math.atan2(dx, dz);
        root.rotation.y = lerpAngle(root.rotation.y, targetYaw, dt * 10);
      }
      ch.walkPhase += dt * 9.5;
      const swing = Math.sin(ch.walkPhase) * 0.65;
      hips.position.y = 0.54 + Math.abs(Math.cos(ch.walkPhase)) * 0.04;
      torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, 0.08, dt * 8);
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.85;
      rightArm.rotation.x = swing * 0.85;
      return;
    }

    if (ch.state === 'bendPlant' || ch.state === 'bendHarvest') {
      ch.bendTimer += dt;
      // Face the target soil plot
      if (ch.targetPlotPos) {
        const dx = ch.targetPlotPos.x - root.position.x;
        const dz = ch.targetPlotPos.z - root.position.z;
        root.rotation.y = lerpAngle(root.rotation.y, Math.atan2(dx, dz), dt * 10);
      }
      // Bend down cleanly from the waist with knees slightly bent and arms reaching into the soil
      const bendDur = 1.85;
      const easeIn = Math.min(1, ch.bendTimer / 0.3);
      const easeOut = ch.bendTimer > bendDur - 0.3 ? Math.max(0, (bendDur - ch.bendTimer) / 0.3) : 1;
      const bendAmt = easeIn * easeOut;

      hips.position.y = 0.54 - 0.12 * bendAmt;
      torso.rotation.x = 0.88 * bendAmt;
      leftLeg.rotation.x = -0.26 * bendAmt;
      rightLeg.rotation.x = -0.26 * bendAmt;

      const dig = Math.sin(ch.bendTimer * 10.5) * 0.24;
      leftArm.rotation.x = (-1.12 + dig) * bendAmt;
      rightArm.rotation.x = (-1.12 - dig) * bendAmt;

      // Spawn subtle soil/leaf particles during middle of bend
      if (ch.bendTimer > 0.35 && ch.bendTimer < bendDur - 0.35 && Math.random() < dt * 8 && ch.targetPlotPos) {
        spawnParticles(
          ch.targetPlotPos.x,
          0.32,
          ch.targetPlotPos.z,
          ch.state === 'bendHarvest' ? 0x79C468 : 0x6E4B32,
          2
        );
      }

      if (ch.bendTimer >= bendDur) {
        // Walk back to desk
        const backPath = ch.waypoints.slice().reverse();
        backPath.push(new THREE.Vector3(ch.homeX, 0.14, ch.homeZ));
        ch.state = 'walkBack';
        ch.waypoints = backPath;
        ch.wpIdx = 0;
      }
    }
  }

  function stepPets(dt) {
    const rm = reducedMotion();
    // Ground pets wander gently indoors with anti-overlap spacing
    for (let i = 0; i < groundPets.length; i++) {
      const p = groundPets[i];
      if (rm) continue;
      if (p.wait > 0) {
        p.wait -= dt;
        if (p.wait <= 0) {
          p.tx = -9.6 + Math.random() * 10.0;
          p.tz = -4.8 + Math.random() * 9.6;
        }
      } else {
        const dx = p.tx - p.x, dz = p.tz - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.15) {
          p.wait = 1.6 + Math.random() * 3.0;
        } else {
          let vx = (dx / dist) * p.speed;
          let vz = (dz / dist) * p.speed;
          // Soft repulsion from other pets so they don't clump
          for (let j = 0; j < groundPets.length; j++) {
            if (i === j) continue;
            const o = groundPets[j];
            const ox = p.x - o.x, oz = p.z - o.z;
            const od = Math.hypot(ox, oz);
            if (od > 0.001 && od < 0.75) {
              vx += (ox / od) * 0.6;
              vz += (oz / od) * 0.6;
            }
          }
          p.x = Math.max(-10.2, Math.min(0.9, p.x + vx * dt));
          p.z = Math.max(-5.2, Math.min(5.2, p.z + vz * dt));
          p.phase += dt * 10;
          p.mesh.position.set(p.x, 0.14 + Math.abs(Math.sin(p.phase)) * 0.04, p.z);
          p.mesh.rotation.y = lerpAngle(p.mesh.rotation.y, Math.atan2(vx, vz), dt * 6);
        }
      }
    }

    // Parrots: fly 3D arcs with BOTH wings spread and flapping, then perch with wings folded
    for (const par of parrots) {
      if (rm) {
        par.leftWing.rotation.z = 1.15;
        par.rightWing.rotation.z = -1.15;
        continue;
      }
      if (par.mode === 'perch') {
        // Fold wings neatly against body
        par.leftWing.rotation.z = THREE.MathUtils.lerp(par.leftWing.rotation.z, 1.15, dt * 8);
        par.rightWing.rotation.z = THREE.MathUtils.lerp(par.rightWing.rotation.z, -1.15, dt * 8);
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
        const pos = new THREE.Vector3().lerpVectors(par.from, par.to, t);
        pos.y += Math.sin(t * Math.PI) * 1.9; // graceful high arc above study room
        const dx = pos.x - par.group.position.x;
        const dz = pos.z - par.group.position.z;
        if (Math.hypot(dx, dz) > 0.002) {
          par.group.rotation.y = lerpAngle(par.group.rotation.y, Math.atan2(dx, dz), dt * 8);
        }
        par.group.position.copy(pos);
        // Spread BOTH wings wide and flap smoothly!
        const flap = Math.sin(elapsed * 22) * 0.62;
        par.leftWing.rotation.z = flap;
        par.rightWing.rotation.z = -flap;
        if (t >= 1) {
          par.mode = 'perch';
          par.timer = 4.0 + Math.random() * 5.0;
        }
      }
    }
  }

  function stepParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particleGroup.remove(p.mesh);
        particles.splice(i, 1);
        continue;
      }
      p.vy -= 4.2 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.18, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const sc = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(sc);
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

  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (document.hidden) { prevTime = now; return; }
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

    // Clamp pan target inside world bounds
    controls.target.x = Math.max(-10, Math.min(14, controls.target.x));
    controls.target.z = Math.max(-7, Math.min(7, controls.target.z));
    controls.target.y = Math.max(0, Math.min(3, controls.target.y));
    controls.update();

    for (const ch of characters.values()) stepCharacter(ch, dt);
    stepPets(dt);
    stepParticles(dt);

    // Gently bob ready-to-harvest beacons
    if (!reducedMotion()) {
      for (const pe of plotEntries.values()) {
        pe.cropHolder.traverse(obj => {
          if (obj.userData && obj.userData.isReadyBeacon) {
            obj.position.y = 1.05 + Math.sin(elapsed * 3.2 + pe.slot.plotId) * 0.10;
            obj.rotation.y += dt * 1.8;
          }
        });
      }
    }

    renderer.render(scene, camera);
    updateLabels();
  }
  raf = requestAnimationFrame(tick);

  function unmount() {
    cancelAnimationFrame(raf);
    if (ro) ro.disconnect();
    window.removeEventListener('resize', resize);
    renderer.domElement.removeEventListener('pointermove', onPointerMove);
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    renderer.domElement.removeEventListener('pointerup', onPointerUp);
    controls.dispose();
    renderer.dispose();
    container.innerHTML = '';
    labelEls.clear();
  }

  function getDebugState() {
    const chars = {};
    for (const [uid, c] of characters.entries()) {
      chars[uid] = {
        state: c.state,
        action: c.action,
        torsoPitch: Number(c.rig.torso.rotation.x.toFixed(3)),
        pos: { x: Number(c.rig.root.position.x.toFixed(2)), y: Number(c.rig.root.position.y.toFixed(2)), z: Number(c.rig.root.position.z.toFixed(2)) },
      };
    }
    return {
      deskCount: DESK_SLOTS.length,
      plotCount: PLOT_SLOTS.length,
      characterCount: characters.size,
      characters: chars,
      groundPetCount: groundPets.length,
      parrotCount: parrots.length,
      foosballVisible: foosGroup.visible,
      cameraPos: camera.position.toArray().map(n => Number(n.toFixed(2))),
      target: controls.target.toArray().map(n => Number(n.toFixed(2))),
    };
  }

  function clickPlot(plotId) {
    if (!plotEntries.has(plotId)) return false;
    const rect = renderer.domElement.getBoundingClientRect();
    onPlotClick(plotId, { clientX: rect.left + rect.width * 0.62, clientY: rect.top + rect.height * 0.45 });
    return true;
  }

  return { update, resize, focus, triggerAction, unmount, getDebugState, clickPlot };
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
  mount(container, opts) {
    if (inst) inst.unmount();
    inst = createScene3D(container, opts);
    return inst;
  },
  update(data) { if (inst) inst.update(data); },
  resize() { if (inst) inst.resize(); },
  focus(preset) { if (inst) inst.focus(preset); },
  triggerAction(uid, action, plotId) { if (inst) inst.triggerAction(uid, action, plotId); },
  unmount() { if (inst) { inst.unmount(); inst = null; } },
  getDebugState() { return inst ? inst.getDebugState() : null; },
  clickPlot(plotId) { return inst ? inst.clickPlot(plotId) : false; },
};

window.Scene3D = Scene3D;
export default Scene3D;
