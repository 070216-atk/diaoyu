import * as THREE from 'three';

/**
 * 微 3D 鱼塘场景：
 * - 第三人称：WASD 移动、拖动鼠标转视角，走到水边提示开始钓鱼
 * - 第一人称：站在岸边看向水面，显示鱼竿、鱼线与浮标
 * 只负责表现层，钓鱼判定仍然沿用后端接口与张力条逻辑。
 */

const RIVER = { halfWidth: 8, length: 160, amplitude: 5, frequency: 0.085, bank: 2.4 };
const EYE_HEIGHT = 1.75;
const WALK_SPEED = 5.2;
const MAP_IMAGE_BASE = '/me/assets/maps';

const MAP_THEMES = {
  river: {
    skyTop: '#a8dcff',
    skyBottom: '#f0fbe6',
    sun: '#fff4d1',
    sunIntensity: 1.25,
    hemiSky: '#eaf7ff',
    hemiGround: '#79a95f',
    fogNear: 38,
    fogFar: 90,
    ground: 0x9ed37a,
    groundAlt: 0x8ecb6d,
    sand: 0xead9ab,
    water: 0x4aabe0,
    waterDeep: 0x2b7fb5,
    foliage: 0x5fae63,
    foliageAlt: 0x86cb74,
    trunk: 0x8a5a3b,
    rock: 0xb9bcae,
    flower: 0xff8fb1,
    accent: 0xffd45c,
    tree: 'pine',
  },
  lake: {
    skyTop: '#c3e6ff',
    skyBottom: '#f2fbff',
    sun: '#fff8e0',
    sunIntensity: 1.2,
    hemiSky: '#f0f8ff',
    hemiGround: '#6f9d76',
    fogNear: 36,
    fogFar: 84,
    ground: 0x8fc98c,
    groundAlt: 0x7fbc7f,
    sand: 0xdccfa8,
    water: 0x3d98cf,
    waterDeep: 0x246f9f,
    foliage: 0x4f9d6c,
    foliageAlt: 0x77bd8b,
    trunk: 0x7d5438,
    rock: 0x9fb0a6,
    flower: 0xffe066,
    accent: 0x74d3e8,
    tree: 'mixed',
  },
  bay: {
    skyTop: '#bfe3ff',
    skyBottom: '#fdf6e6',
    sun: '#fff2c9',
    sunIntensity: 1.3,
    hemiSky: '#eaf6ff',
    hemiGround: '#c9b98d',
    fogNear: 42,
    fogFar: 96,
    ground: 0xe0d2a8,
    groundAlt: 0xd2c396,
    sand: 0xf4e8c6,
    water: 0x2f96c4,
    waterDeep: 0x1c6f99,
    foliage: 0x6fae7a,
    foliageAlt: 0x8bc394,
    trunk: 0x9a7448,
    rock: 0xa9a79c,
    flower: 0xff9f76,
    accent: 0x6fd8c8,
    tree: 'palm',
  },
  deep: {
    skyTop: '#7fa6c4',
    skyBottom: '#d3e6f2',
    sun: '#cfe8ff',
    sunIntensity: 0.9,
    hemiSky: '#cfe6f5',
    hemiGround: '#4e6f68',
    fogNear: 26,
    fogFar: 62,
    ground: 0x7d9c90,
    groundAlt: 0x6f8f86,
    sand: 0xb7b8a6,
    water: 0x22608f,
    waterDeep: 0x123c5e,
    foliage: 0x4e7f86,
    foliageAlt: 0x6d9c96,
    trunk: 0x5d5a52,
    rock: 0x7e8b8c,
    flower: 0x8ef0d8,
    accent: 0x8ef0d8,
    tree: 'deep',
  },
  realm: {
    skyTop: '#a9a2ff',
    skyBottom: '#ffe6c2',
    sun: '#ffe6b0',
    sunIntensity: 1.25,
    hemiSky: '#e8e0ff',
    hemiGround: '#8fbfae',
    fogNear: 44,
    fogFar: 105,
    ground: 0xa8d8c8,
    groundAlt: 0x99cdc0,
    sand: 0xf1e4cc,
    water: 0x6a8fd8,
    waterDeep: 0x4663b0,
    foliage: 0x8fd8b0,
    foliageAlt: 0xaee8c8,
    trunk: 0x8d7a6a,
    rock: 0xb8b0d8,
    flower: 0xffc2e2,
    accent: 0xffd98a,
    tree: 'spirit',
  },
};

function riverCenter(x) {
  return Math.sin(x * RIVER.frequency) * RIVER.amplitude;
}

function distToRiver(x, z) {
  return Math.abs(z - riverCenter(x));
}

/** 河岸宽度随位置轻微变化，避免笔直的假河岸 */
function riverHalfWidth(x) {
  return RIVER.halfWidth + Math.sin(x * 0.23) * 0.65 + Math.sin(x * 0.11 + 1.7) * 0.85;
}

function isInRiver(x, z, pad = 0) {
  return distToRiver(x, z) < riverHalfWidth(x) + pad;
}

/** 装饰物若落在河道内，推到最近的岸上 */
function avoidRiver(x, z, pad = 1.6) {
  const zc = riverCenter(x);
  const offset = z - zc;
  const limit = riverHalfWidth(x) + pad;
  if (Math.abs(offset) >= limit) return { x, z };
  return { x, z: zc + Math.sign(offset || 1) * limit };
}

/** 沿河道生成条带几何，offsetA/offsetB 是随 x 变化的岸线偏移函数 */
function createBandGeometry(offsetA, offsetB) {
  const segments = 140;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segments; i += 1) {
    const x = -RIVER.length / 2 + (i / segments) * RIVER.length;
    const zc = riverCenter(x);
    positions.push(x, 0, zc + offsetA(x), x, 0, zc + offsetB(x));
    uvs.push((i / segments) * 18, 0, (i / segments) * 18, 1.5);
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeSkyTexture(top, bottom) {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeExclaimSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8463a';
  ctx.font = 'bold 92px "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 64, 70);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }),
  );
  sprite.scale.set(1, 1, 1);
  sprite.visible = false;
  return sprite;
}

function buildChicken() {
  const group = new THREE.Group();
  const mats = {
    body: new THREE.MeshLambertMaterial({ color: 0xffd84d }),
    belly: new THREE.MeshLambertMaterial({ color: 0xfff0b0 }),
    wing: new THREE.MeshLambertMaterial({ color: 0xf7ca3e }),
    comb: new THREE.MeshLambertMaterial({ color: 0xe8453c }),
    beak: new THREE.MeshLambertMaterial({ color: 0xf59e0b }),
    leg: new THREE.MeshLambertMaterial({ color: 0xef8a2a }),
    dark: new THREE.MeshLambertMaterial({ color: 0x2a1a12 }),
    white: new THREE.MeshLambertMaterial({ color: 0xffffff }),
    blush: new THREE.MeshLambertMaterial({ color: 0xffb0a3 }),
  };

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.82, 24, 18), mats.body);
  body.position.y = 1.06;
  body.scale.set(1, 0.94, 0.9);
  group.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 16), mats.belly);
  belly.position.set(0, 0.94, 0.18);
  belly.scale.set(0.92, 0.86, 0.8);
  group.add(belly);

  // 翅膀独立分组，走路时轻微摆动
  const wings = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.72, 1.1, -0.02);
    const wingMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), mats.wing);
    wingMesh.scale.set(0.42, 0.95, 1.3);
    wingMesh.position.set(side * 0.06, -0.02, 0);
    wing.add(wingMesh);
    wing.rotation.z = side * -0.12;
    group.add(wing);
    wings.push(wing);
  }

  // 尾羽
  const tailAngles = [-0.38, 0, 0.38];
  tailAngles.forEach((angle, index) => {
    const feather = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.74, 5),
      index === 1 ? mats.body : mats.wing,
    );
    feather.position.set(Math.sin(angle) * 0.24, 1.52, -0.74);
    feather.rotation.set(-1.02, 0, angle);
    feather.scale.set(0.58, 1, 1);
    group.add(feather);
  });

  // 头部独立分组，便于点头与摇晃
  const head = new THREE.Group();
  head.position.set(0, 1.86, 0.28);
  group.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.56, 22, 18), mats.body);
  skull.position.set(0, 0.14, 0.12);
  skull.scale.set(1, 1.02, 0.98);
  head.add(skull);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 8), mats.beak);
  beak.position.set(0, 0.02, 0.72);
  beak.rotation.x = Math.PI / 2;
  beak.scale.set(1, 1, 0.72);
  head.add(beak);

  for (const [x, y, r] of [
    [0, 0.66, 0.15],
    [-0.16, 0.58, 0.12],
    [0.16, 0.58, 0.12],
  ]) {
    const comb = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mats.comb);
    comb.position.set(x, y, 0.08);
    head.add(comb);
  }

  for (const x of [-0.07, 0.07]) {
    const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), mats.comb);
    wattle.position.set(x, -0.24, 0.58);
    wattle.scale.set(0.8, 1.25, 0.8);
    head.add(wattle);
  }

  for (const side of [-1, 1]) {
    const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), mats.white);
    eyeWhite.position.set(side * 0.24, 0.22, 0.52);
    head.add(eyeWhite);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), mats.dark);
    pupil.position.set(side * 0.245, 0.22, 0.61);
    head.add(pupil);

    const highlight = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), mats.white);
    highlight.position.set(side * 0.27, 0.25, 0.655);
    head.add(highlight);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), mats.blush);
    blush.position.set(side * 0.4, 0.02, 0.44);
    blush.scale.set(1, 0.62, 0.5);
    head.add(blush);
  }

  // 腿独立分组，走路时前后摆动
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.28, 0.62, 0.04);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.56, 6), mats.leg);
    shin.position.y = -0.28;
    leg.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.3), mats.leg);
    foot.position.set(0, -0.58, 0.06);
    leg.add(foot);
    group.add(leg);
    legs.push(leg);
  }

  // 简易落地阴影，不开启真实阴影以节省性能
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.14, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.set(1, 0.7, 1);
  group.add(shadow);

  return { group, head, legs, wings };
}

function makePineTree(theme, scale) {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.2, 1.2, 6),
    new THREE.MeshLambertMaterial({ color: theme.trunk }),
  );
  trunk.position.y = 0.6;
  group.add(trunk);

  const lower = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 1.7, 7),
    new THREE.MeshLambertMaterial({ color: theme.foliage, flatShading: true }),
  );
  lower.position.y = 1.85;
  group.add(lower);

  const upper = new THREE.Mesh(
    new THREE.ConeGeometry(0.68, 1.3, 7),
    new THREE.MeshLambertMaterial({ color: theme.foliageAlt, flatShading: true }),
  );
  upper.position.y = 2.75;
  group.add(upper);

  group.scale.setScalar(scale);
  return group;
}

function makeRoundTree(theme, scale) {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 1.5, 6),
    new THREE.MeshLambertMaterial({ color: theme.trunk }),
  );
  trunk.position.y = 0.75;
  group.add(trunk);

  const canopyMat = new THREE.MeshLambertMaterial({ color: theme.foliage, flatShading: true });
  const canopyAltMat = new THREE.MeshLambertMaterial({ color: theme.foliageAlt, flatShading: true });
  for (const [x, y, z, r, mat] of [
    [0, 2.15, 0, 1, canopyMat],
    [-0.62, 1.85, 0.24, 0.72, canopyAltMat],
    [0.6, 1.92, -0.18, 0.78, canopyMat],
    [0.1, 2.7, -0.2, 0.6, canopyAltMat],
  ]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    ball.position.set(x, y, z);
    group.add(ball);
  }

  group.scale.setScalar(scale);
  return group;
}

function makePalm(theme, scale) {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshLambertMaterial({ color: theme.trunk });
  for (const [x, y, tilt] of [
    [0, 0.42, 0.06],
    [0.1, 1.18, 0.18],
    [0.28, 1.9, 0.3],
  ]) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.82, 6), trunkMat);
    seg.position.set(x, y, 0);
    seg.rotation.z = tilt;
    group.add(seg);
  }

  const leafMat = new THREE.MeshLambertMaterial({
    color: theme.foliage,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const fronds = new THREE.Group();
  fronds.position.set(0.44, 2.32, 0);
  for (let i = 0; i < 8; i += 1) {
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2, 4), leafMat);
    frond.rotation.z = -Math.PI / 2 + 0.22;
    frond.rotation.y = (i / 8) * Math.PI * 2;
    frond.position.set(0.9, 0.05, 0);
    fronds.add(frond);
  }
  group.add(fronds);

  const coconutMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
  for (const [x, z] of [[0.35, 0.18], [0.5, -0.15]]) {
    const coconut = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), coconutMat);
    coconut.position.set(x, 2.16, z);
    group.add(coconut);
  }

  group.scale.setScalar(scale);
  return group;
}

function makeSpiritTree(theme, scale) {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.2, 1.5, 6),
    new THREE.MeshLambertMaterial({ color: theme.trunk }),
  );
  trunk.position.y = 0.75;
  group.add(trunk);

  const canopyMat = new THREE.MeshLambertMaterial({ color: theme.foliage, flatShading: true });
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), canopyMat);
  canopy.position.y = 2.15;
  canopy.scale.set(1, 0.85, 1);
  group.add(canopy);

  const crystalMat = new THREE.MeshLambertMaterial({
    color: theme.accent,
    emissive: theme.accent,
    emissiveIntensity: 0.55,
    flatShading: true,
  });
  for (const [x, y, z, r] of [
    [0, 2.9, 0, 0.26],
    [-0.55, 2.4, 0.2, 0.18],
    [0.52, 2.5, -0.14, 0.2],
  ]) {
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), crystalMat);
    crystal.position.set(x, y, z);
    group.add(crystal);
  }

  group.scale.setScalar(scale);
  return group;
}

function makeTree(theme, scale) {
  if (theme.tree === 'palm') return makePalm(theme, scale);
  if (theme.tree === 'spirit') return makeSpiritTree(theme, scale);
  if (theme.tree === 'mixed') return Math.random() > 0.45 ? makeRoundTree(theme, scale) : makePineTree(theme, scale);
  return makePineTree(theme, scale);
}

function makeRock(theme, scale, mossy = false) {
  const group = new THREE.Group();
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.8, 0),
    new THREE.MeshLambertMaterial({ color: theme.rock, flatShading: true }),
  );
  rock.position.y = 0.34;
  group.add(rock);

  if (mossy) {
    const moss = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 8, 6),
      new THREE.MeshLambertMaterial({ color: theme.foliage, flatShading: true }),
    );
    moss.position.set(-0.1, 0.78, 0);
    moss.scale.set(1, 0.42, 1);
    group.add(moss);
  }

  group.scale.setScalar(scale);
  return group;
}

function makeFlower(theme) {
  const group = new THREE.Group();
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.022, 0.34, 4),
    new THREE.MeshLambertMaterial({ color: 0x5f9e4f }),
  );
  stem.position.y = 0.17;
  group.add(stem);

  const bloom = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 8, 6),
    new THREE.MeshLambertMaterial({ color: theme.flower }),
  );
  bloom.position.y = 0.36;
  bloom.scale.set(1, 0.72, 1);
  group.add(bloom);
  return group;
}

function makeGrassTuft(theme) {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: theme.foliageAlt });
  for (const [angle, height] of [[-0.24, 0.34], [0, 0.44], [0.24, 0.3]]) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.05, height, 4), mat);
    blade.position.set(angle * 0.6, height / 2, 0);
    blade.rotation.z = angle;
    group.add(blade);
  }
  return group;
}

function makeFence(theme, length = 4) {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: theme.trunk });
  const posts = 4;
  for (let i = 0; i < posts; i += 1) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.05, 5), mat);
    post.position.set((i / (posts - 1) - 0.5) * length, 0.52, 0);
    group.add(post);
  }
  for (const y of [0.42, 0.82]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.09, 0.07), mat);
    rail.position.set(0, y, 0);
    group.add(rail);
  }
  return group;
}

function makeDock(theme) {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: theme.trunk });
  for (let i = 0; i < 7; i += 1) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.58), woodMat);
    plank.position.set(0, 0.16, -i * 0.68);
    group.add(plank);
  }
  for (const [x, z] of [[-0.68, -0.4], [0.68, -0.4], [-0.68, -4.2], [0.68, -4.2]]) {
    const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.1, 5), woodMat);
    pile.position.set(x, 0.05, z);
    group.add(pile);
  }
  return group;
}

function makeCrystal(color, height = 1.5) {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.5,
    flatShading: true,
  });
  const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mat);
  main.position.y = height * 0.5;
  main.scale.set(0.8, height * 0.75, 0.8);
  group.add(main);

  for (const [x, z, scale] of [[0.38, 0.16, 0.6], [-0.34, -0.1, 0.5]]) {
    const small = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mat);
    small.position.set(x, height * scale * 0.5, z);
    small.scale.set(0.6, height * scale * 0.6, 0.6);
    group.add(small);
  }
  return group;
}

function makeMushroom(color) {
  const group = new THREE.Group();
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.12, 0.42, 6),
    new THREE.MeshLambertMaterial({ color: 0xd9e4de }),
  );
  stem.position.y = 0.21;
  group.add(stem);

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 10, 8),
    new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.55 }),
  );
  cap.position.y = 0.46;
  cap.scale.set(1, 0.58, 1);
  group.add(cap);
  return group;
}

function makeCloud() {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.94 });
  for (const [x, y, z, r] of [
    [0, 0, 0, 1.7],
    [1.6, -0.18, 0.3, 1.1],
    [-1.5, -0.22, 0.1, 1],
    [0.6, 0.48, -0.2, 0.95],
    [-0.7, 0.36, 0.34, 0.8],
  ]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    puff.position.set(x, y, z);
    puff.scale.y = 0.62;
    group.add(puff);
  }
  return group;
}

function makeShell(color) {
  const shell = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.2, 8),
    new THREE.MeshLambertMaterial({ color, flatShading: true }),
  );
  shell.rotation.x = -Math.PI / 2;
  shell.position.y = 0.1;
  return shell;
}

function makeWaterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 12; i += 1) {
    ctx.strokeStyle = `rgba(152, 206, 232, ${0.14 + (i % 3) * 0.05})`;
    ctx.beginPath();
    for (let x = 0; x <= 128; x += 8) {
      const y = 10 + i * 11 + Math.sin((x / 128) * Math.PI * 6 + i * 1.7) * 2.4;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 24; i += 1) {
    const x = (i * 47) % 128;
    const y = (i * 29) % 128;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 7, y + 1.2);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createPond3D(canvas, options = {}) {
  const onNearWater = options.onNearWater || (() => {});
  const onModeChange = options.onModeChange || (() => {});

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 220);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x89a878, 1.05);
  const sun = new THREE.DirectionalLight(0xffffff, 1.15);
  sun.position.set(12, 18, 9);
  scene.add(hemi, sun);

  const worldGroup = new THREE.Group();
  const rippleGroup = new THREE.Group();
  scene.add(worldGroup, rippleGroup);

  const chickenRig = buildChicken();
  const chicken = chickenRig.group;
  chicken.position.set(0, 0, 14);
  scene.add(chicken);

  const player = { pos: new THREE.Vector3(0, 0, 14) };
  const keys = new Set();

  let mapId = options.mapId || 'river';
  let theme = MAP_THEMES[mapId] || MAP_THEMES.river;
  let mode = 'walk';
  let phase = 'idle';
  let nearWater = false;
  let yaw = 0;
  let dragging = false;
  let lastPointerX = 0;
  let moving = false;
  let walkPhase = 0;
  let elapsed = 0;
  let ambientTimer = 0;
  let biteRippleTimer = 0;
  let fly = null;

  const ripples = [];
  const clouds = [];
  const floaters = [];
  const glowObjects = [];
  const driftLeaves = [];
  let waterTexture = null;
  let starField = null;
  let buildToken = 0;
  let backdropTexture = null;
  const tmpForward = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpMove = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  // ===== 钓鱼第一人称装备 =====
  // 鱼竿按「握把 -> 竿尖」的方向摆放，保证竿尖稳定落在画面中下部
  const ROD_HANDLE = new THREE.Vector3(0.62, -0.78, -0.5);
  const ROD_TIP_LOCAL = new THREE.Vector3(-0.12, 0.5, -2.9);
  const ROD_LENGTH = ROD_HANDLE.distanceTo(ROD_TIP_LOCAL);
  const ROD_TIP_Y = ROD_LENGTH;

  const rod = new THREE.Group();
  const rodShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.024, ROD_LENGTH, 8),
    new THREE.MeshLambertMaterial({ color: 0x8a5a3b }),
  );
  rodShaft.position.y = ROD_LENGTH / 2;
  rod.add(rodShaft);

  const rodHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.036, 0.5, 8),
    new THREE.MeshLambertMaterial({ color: 0x2f2f2f }),
  );
  rodHandle.position.y = 0.12;
  rod.add(rodHandle);

  rod.position.copy(ROD_HANDLE);
  rod.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    ROD_TIP_LOCAL.clone().sub(ROD_HANDLE).normalize(),
  );
  rod.visible = false;
  camera.add(rod);

  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const line = new THREE.Line(
    lineGeometry,
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
  );
  line.visible = false;
  scene.add(line);

  const bobber = new THREE.Group();
  const bobberBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 12, 10),
    new THREE.MeshLambertMaterial({ color: 0xe8463a }),
  );
  bobber.add(bobberBody);
  const bobberCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
  );
  bobberCap.position.y = 0.13;
  bobber.add(bobberCap);
  const bobberStick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.26, 6),
    new THREE.MeshLambertMaterial({ color: 0x333333 }),
  );
  bobberStick.position.y = 0.26;
  bobber.add(bobberStick);
  bobber.visible = false;
  scene.add(bobber);

  const exclaim = makeExclaimSprite();
  scene.add(exclaim);

  const fishing = {
    shore: new THREE.Vector3(),
    outward: new THREE.Vector3(),
    target: new THREE.Vector3(),
  };

  function disposeGroup(group) {
    group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
    group.clear();
  }

  function clearAnimated() {
    clouds.length = 0;
    floaters.length = 0;
    glowObjects.length = 0;
    driftLeaves.length = 0;
    starField = null;
    if (waterTexture) {
      waterTexture.dispose();
      waterTexture = null;
    }
  }

  /** 收集带自发光材质的物体，用于呼吸式闪烁 */
  function registerGlow(object) {
    object.traverse((child) => {
      const mat = child.material;
      if (!mat || !mat.emissive) return;
      if (mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.15) {
        child.userData.baseGlow = mat.emissiveIntensity ?? 1;
        glowObjects.push(child);
      }
    });
  }

  /** 从地图插画中采样天空、地面、水面主色，让 3D 场景与原画配色一致 */
  function sampleImageColors(image) {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 54;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 96, 54);
    const { data } = ctx.getImageData(0, 0, 96, 54);

    const sample = (x0, y0, x1, y1) => {
      const color = new THREE.Color(0, 0, 0);
      let count = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const i = (y * 96 + x) * 4;
          color.r += data[i] / 255;
          color.g += data[i + 1] / 255;
          color.b += data[i + 2] / 255;
          count += 1;
        }
      }
      return color.multiplyScalar(1 / Math.max(1, count));
    };

    return {
      skyTop: sample(0, 0, 96, 9),
      skyBottom: sample(0, 20, 96, 26),
      ground: sample(0, 46, 96, 54),
      meadow: sample(0, 42, 96, 47),
      water: sample(18, 28, 78, 42),
    };
  }

  function applySampledColors(colors, refs) {
    const white = new THREE.Color(0xffffff);
    const skyTop = colors.skyTop.clone().lerp(white, 0.08);
    const skyBottom = colors.skyBottom.clone().lerp(white, 0.1);
    const ground = colors.ground.clone().lerp(white, 0.06);
    const meadow = colors.meadow.clone().lerp(white, 0.05);

    if (scene.background && scene.background.dispose) scene.background.dispose();
    scene.background = makeSkyTexture(
      `#${skyTop.getHexString()}`,
      `#${skyBottom.getHexString()}`,
    );
    scene.fog.color.copy(skyBottom);

    refs.groundMat.color.copy(ground);
    refs.meadowMat.color.copy(meadow);
    refs.hillMatA.color.copy(ground.clone().multiplyScalar(0.94));
    refs.hillMatB.color.copy(ground.clone().multiplyScalar(0.84));
  }

  /** 把地图插画做成远景背景板，并异步采样图片配色 */
  function createBackdrop(token, refs) {
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(170, 95.6), material);
    // 插画地平线约在画面 45% 高度处，对齐到场景 y=0，避免插画内容浮空
    mesh.position.set(0, -4.8, -50);
    mesh.visible = false;
    worldGroup.add(mesh);

    const loader = new THREE.TextureLoader();
    loader.load(`${MAP_IMAGE_BASE}/${mapId}.jpg`, (texture) => {
      if (token !== buildToken) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      backdropTexture = texture;
      material.map = texture;
      material.needsUpdate = true;
      mesh.visible = true;

      if (texture.image) {
        applySampledColors(sampleImageColors(texture.image), refs);
      }
    });
  }

  function buildWorld() {
    disposeGroup(worldGroup);
    if (scene.background && scene.background.dispose) scene.background.dispose();
    clearAnimated();
    if (backdropTexture) {
      backdropTexture.dispose();
      backdropTexture = null;
    }
    buildToken += 1;
    const token = buildToken;
    theme = { ...(MAP_THEMES[mapId] || MAP_THEMES.river) };

    scene.background = makeSkyTexture(theme.skyTop, theme.skyBottom);
    scene.fog = new THREE.Fog(new THREE.Color(theme.skyBottom), theme.fogNear, theme.fogFar);
    hemi.color.set(theme.hemiSky);
    hemi.groundColor.set(theme.hemiGround);
    sun.color.set(theme.sun);
    sun.intensity = theme.sunIntensity;

    const groundMat = new THREE.MeshLambertMaterial({ color: theme.ground });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 72), groundMat);
    ground.rotation.x = -Math.PI / 2;
    worldGroup.add(ground);

    const meadowMat = new THREE.MeshLambertMaterial({ color: theme.groundAlt });
    const meadow = new THREE.Mesh(new THREE.CircleGeometry(21, 48), meadowMat);
    meadow.rotation.x = -Math.PI / 2;
    meadow.position.y = 0.012;
    worldGroup.add(meadow);

    // 远处低多边形山丘，拉开画面层次
    const hillMatA = new THREE.MeshLambertMaterial({ color: theme.groundAlt, flatShading: true });
    const hillMatB = new THREE.MeshLambertMaterial({ color: theme.foliage, flatShading: true });
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2;
      const radius = 33 + (i % 3) * 2.5;
      const width = 7 + (i % 4) * 1.2;
      const height = 4.5 + ((i * 7) % 4) * 0.9;
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(1, 7, 5),
        i % 2 ? hillMatA : hillMatB,
      );
      hill.scale.set(width, height, width * 0.9);
      hill.position.set(
        Math.cos(angle) * radius,
        -height * 0.45,
        Math.sin(angle) * radius,
      );
      hill.rotation.y = angle;
      worldGroup.add(hill);
    }

    // 湿沙 + 干沙两岸
    const sandMat = new THREE.MeshLambertMaterial({
      color: theme.sand,
      side: THREE.DoubleSide,
    });
    const wetSandMat = new THREE.MeshLambertMaterial({
      color: new THREE.Color(theme.sand).multiplyScalar(0.84),
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      const wet = new THREE.Mesh(
        createBandGeometry(
          (x) => side * riverHalfWidth(x),
          (x) => side * (riverHalfWidth(x) + 0.9),
        ),
        wetSandMat,
      );
      wet.position.y = 0.035;
      worldGroup.add(wet);

      const sand = new THREE.Mesh(
        createBandGeometry(
          (x) => side * (riverHalfWidth(x) + 0.9),
          (x) => side * (riverHalfWidth(x) + RIVER.bank),
        ),
        sandMat,
      );
      sand.position.y = 0.03;
      worldGroup.add(sand);
    }

    // 深色河床，让水体看起来有深度
    const bedMat = new THREE.MeshLambertMaterial({
      color: new THREE.Color(theme.waterDeep).multiplyScalar(0.5),
    });
    const bed = new THREE.Mesh(
      createBandGeometry((x) => -riverHalfWidth(x), (x) => riverHalfWidth(x)),
      bedMat,
    );
    bed.position.y = 0.02;
    worldGroup.add(bed);

    waterTexture = makeWaterTexture();
    const waterMat = new THREE.MeshPhongMaterial({
      color: theme.water,
      map: waterTexture,
      transparent: true,
      opacity: 0.84,
      shininess: 120,
      specular: 0xdfefff,
    });
    const water = new THREE.Mesh(
      createBandGeometry((x) => -riverHalfWidth(x), (x) => riverHalfWidth(x)),
      waterMat,
    );
    water.position.y = 0.07;
    worldGroup.add(water);

    // 河心深水，形成由浅到深的层次
    const deepMat = new THREE.MeshLambertMaterial({
      color: theme.waterDeep,
      transparent: true,
      opacity: 0.42,
    });
    const deepWater = new THREE.Mesh(
      createBandGeometry(
        (x) => -riverHalfWidth(x) * 0.58,
        (x) => riverHalfWidth(x) * 0.58,
      ),
      deepMat,
    );
    deepWater.position.y = 0.078;
    worldGroup.add(deepWater);

    // 水岸泡沫
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      const foam = new THREE.Mesh(
        createBandGeometry(
          (x) => side * (riverHalfWidth(x) - 0.7),
          (x) => side * riverHalfWidth(x),
        ),
        foamMat,
      );
      foam.position.y = 0.085;
      worldGroup.add(foam);
    }

    // 河面漂流的树叶，让河水看起来在流动
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x6f9e4f });
    const leafMatB = new THREE.MeshLambertMaterial({ color: 0xa9854f });
    for (let i = 0; i < 12; i += 1) {
      const x = -44 + i * 7.5;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.2), i % 2 ? leafMat : leafMatB);
      leaf.position.set(
        x,
        0.09,
        riverCenter(x) + (Math.random() * 2 - 1) * riverHalfWidth(x) * 0.6,
      );
      leaf.userData.offset = leaf.position.z - riverCenter(x);
      leaf.rotation.y = Math.random() * Math.PI;
      worldGroup.add(leaf);
      driftLeaves.push(leaf);
    }

    // 河心反光带，模拟天空倒影
    const glintMat = new THREE.MeshBasicMaterial({
      color: 0xdff3ff,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const glint = new THREE.Mesh(
      createBandGeometry(
        (x) => -riverHalfWidth(x) * 0.26,
        (x) => riverHalfWidth(x) * 0.08,
      ),
      glintMat,
    );
    glint.position.y = 0.082;
    worldGroup.add(glint);

    // 树
    const treeSpots = [
      [-18, -14, 1.25],
      [-22, -3, 1],
      [-19, 7, 1.15],
      [-14, 16, 0.9],
      [-24, 15, 1.05],
      [18, -13, 1.2],
      [22, -2, 1],
      [20, 9, 1.25],
      [14, 17, 1],
      [24, 15, 0.9],
      [0, -21, 1.1],
      [8, -23, 0.9],
      [-8, -22, 1],
    ];
    for (const [x, z, scale] of treeSpots) {
      const spot = avoidRiver(x, z, 1.8);
      const tree = makeTree(theme, scale);
      tree.position.set(spot.x, 0, spot.z);
      tree.rotation.y = (x + z) * 0.2;
      worldGroup.add(tree);
    }

    // 岸边石头
    for (const [x, z, scale] of [
      [-16, 2, 0.7],
      [-13, -11, 0.5],
      [15, 12, 0.65],
      [17, -9, 0.45],
      [4, -17, 0.55],
      [-3, 18, 0.5],
    ]) {
      const rock = makeRock(theme, scale, mapId === 'lake');
      const spot = avoidRiver(x, z, 1.2);
      rock.position.set(spot.x, 0, spot.z);
      rock.rotation.y = (x + z) * 0.3;
      worldGroup.add(rock);
    }

    // 沿岸芦苇
    if (mapId !== 'bay') {
      const reedMat = new THREE.MeshLambertMaterial({ color: theme.foliage });
      for (let i = 0; i < 13; i += 1) {
        const x = -32 + i * 5.2;
        for (const side of [-1, 1]) {
          const baseZ =
            riverCenter(x) + side * (riverHalfWidth(x) + 0.85 + (i % 3) * 0.18);
          for (let j = 0; j < 3; j += 1) {
            const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 1.1, 5), reedMat);
            reed.position.set(x + (j - 1) * 0.24, 0.55, baseZ + (j - 1) * 0.16);
            reed.rotation.z = (j - 1) * 0.12;
            worldGroup.add(reed);
          }
        }
      }
    }

    // 草丛与野花，丰富岸边细节
    for (let i = 0; i < 22; i += 1) {
      const angle = i * 2.399;
      const radius = 13.5 + ((i * 37) % 90) / 10;
      const spot = avoidRiver(Math.cos(angle) * radius * 1.06, Math.sin(angle) * radius * 0.9, 1.2);
      const tuft = makeGrassTuft(theme);
      tuft.position.set(spot.x, 0, spot.z);
      tuft.rotation.y = angle;
      worldGroup.add(tuft);
    }
    for (let i = 0; i < 18; i += 1) {
      const angle = i * 1.7 + 0.6;
      const radius = 14 + ((i * 53) % 70) / 10;
      const spot = avoidRiver(Math.cos(angle) * radius * 1.05, Math.sin(angle) * radius * 0.92, 1.2);
      const flower = makeFlower(theme);
      flower.position.set(spot.x, 0, spot.z);
      flower.rotation.y = angle;
      worldGroup.add(flower);
    }

    // 睡莲漂在河面上
    if (mapId !== 'bay' && mapId !== 'deep') {
      const lilyMat = new THREE.MeshLambertMaterial({ color: 0x63b96a });
      for (const [x, offset, scale] of [
        [3.2, -2.4, 0.8],
        [-5.4, 2.2, 0.6],
        [6.2, 3.0, 0.7],
        [-2.5, -3.0, 0.55],
      ]) {
        const lily = new THREE.Mesh(new THREE.CircleGeometry(0.7, 14), lilyMat);
        lily.rotation.x = -Math.PI / 2;
        lily.position.set(x, 0.09, riverCenter(x) + offset);
        lily.scale.setScalar(scale);
        worldGroup.add(lily);
      }
    }

    // ===== 各主题专属装饰 =====
    if (mapId === 'river') {
      const fence = makeFence(theme, 4.4);
      fence.position.set(-9.4, 0, 11.2);
      fence.rotation.y = 0.55;
      worldGroup.add(fence);

      const fence2 = makeFence(theme, 3.4);
      fence2.position.set(9.8, 0, 11.8);
      fence2.rotation.y = -0.42;
      worldGroup.add(fence2);

      const sign = new THREE.Group();
      const signMat = new THREE.MeshLambertMaterial({ color: theme.trunk });
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.25, 6), signMat);
      post.position.y = 0.62;
      sign.add(post);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 0.08), signMat);
      board.position.set(0, 1.15, 0.02);
      sign.add(board);
      sign.position.set(2.6, 0, 14.2);
      sign.rotation.y = -0.3;
      worldGroup.add(sign);
    } else if (mapId === 'lake') {
      const dock = makeDock(theme);
      dock.position.set(-3.8, 0, riverCenter(-3.8) + riverHalfWidth(-3.8) + 0.8);
      worldGroup.add(dock);

      for (const [x, z, scale] of [
        [-15, 13, 1.2],
        [16, 14, 1],
        [-17, -13, 1.1],
      ]) {
        const willow = makeRoundTree(theme, scale);
        willow.position.set(x, 0, z);
        worldGroup.add(willow);
      }

      for (const [x, z] of [
        [3.4, -2.2],
        [-5.2, 2.8],
      ]) {
        const lotus = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 8, 6),
          new THREE.MeshLambertMaterial({ color: 0xffb4d0 }),
        );
        lotus.position.set(x, 0.16, z);
        lotus.scale.set(1, 0.7, 1);
        worldGroup.add(lotus);
      }
    } else if (mapId === 'bay') {
      for (const [x, z, scale] of [
        [-15, -12, 1.1],
        [17, 12, 1.2],
        [-20, 8, 0.95],
      ]) {
        const palm = makePalm(theme, scale);
        palm.position.set(x, 0, z);
        palm.rotation.y = (x + z) * 0.15;
        worldGroup.add(palm);
      }

      for (let i = 0; i < 12; i += 1) {
        const x = -30 + i * 5.1;
        const side = i % 2 === 0 ? 1 : -1;
        const shell = makeShell(i % 2 ? 0xffe0c0 : 0xfff0e0);
        shell.position.x = x;
        shell.position.z = riverCenter(x) + side * (riverHalfWidth(x) + 1.5);
        shell.rotation.z = x * 0.2;
        worldGroup.add(shell);
      }

      for (const [x, z, scale] of [
        [-14, 6, 1.1],
        [15, 8, 0.9],
      ]) {
        const rock = makeRock(theme, scale, true);
        const spot = avoidRiver(x, z, 1.2);
        rock.position.set(spot.x, 0, spot.z);
        worldGroup.add(rock);
      }
    } else if (mapId === 'deep') {
      for (const [x, z, scale] of [
        [-11, 10, 1.2],
        [12, -8, 0.9],
        [-14, -7, 1],
      ]) {
        const crystal = makeCrystal(theme.accent, 1.6 * scale);
        const spot = avoidRiver(x, z, 1.4);
        crystal.position.set(spot.x, 0, spot.z);
        worldGroup.add(crystal);
      }

      for (const [x, z, scale] of [
        [-8, 12, 1],
        [9, 11, 0.85],
        [6, -13, 0.9],
      ]) {
        const base = avoidRiver(x, z, 1.4);
        for (let i = 0; i < 3; i += 1) {
          const mushroom = makeMushroom(theme.accent);
          mushroom.scale.setScalar(scale * (0.8 + i * 0.18));
          mushroom.position.set(base.x + (i - 1) * 0.55, 0, base.z + (i - 1) * 0.4);
          worldGroup.add(mushroom);
        }
      }

      for (const [x, z] of [
        [-4.8, 3.2],
        [4.2, -4.6],
      ]) {
        const pad = new THREE.Mesh(
          new THREE.CircleGeometry(0.6, 12),
          new THREE.MeshLambertMaterial({
            color: 0x3f7f8c,
            emissive: theme.accent,
            emissiveIntensity: 0.2,
          }),
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(x, 0.09, z);
        worldGroup.add(pad);
      }
    } else if (mapId === 'realm') {
      for (const [x, y, z, scale] of [
        [-9, 4.4, -11, 0.85],
        [10, 5.6, -6, 0.7],
        [-4, 6.4, -16, 1],
        [13, 4.2, 9, 0.6],
      ]) {
        const rock = makeRock(theme, scale, true);
        rock.position.set(x, y, z);
        rock.userData.baseY = y;
        rock.userData.floatPhase = Math.random() * Math.PI * 2;
        worldGroup.add(rock);
        floaters.push(rock);
      }

      for (const [x, z, height] of [
        [-13, 10, 2.4],
        [14, -9, 2],
        [-16, -8, 1.8],
      ]) {
        const crystal = makeCrystal(theme.accent, height);
        const spot = avoidRiver(x, z, 1.4);
        crystal.position.set(spot.x, 0, spot.z);
        worldGroup.add(crystal);
      }
    }

    // 云朵
    for (let i = 0; i < 5; i += 1) {
      const cloud = makeCloud();
      cloud.position.set(-28 + i * 14, 13 + (i % 3) * 2.6, -26 + (i % 2) * 46);
      cloud.scale.setScalar(1 + (i % 3) * 0.3);
      cloud.userData.baseY = cloud.position.y;
      worldGroup.add(cloud);
      clouds.push(cloud);
    }

    // 深海与秘境的星空
    if (mapId === 'deep' || mapId === 'realm') {
      const positions = [];
      for (let i = 0; i < 180; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 40 + Math.random() * 24;
        positions.push(
          Math.cos(angle) * radius,
          7 + Math.random() * 42,
          Math.sin(angle) * radius,
        );
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      starField = new THREE.Points(
        geometry,
        new THREE.PointsMaterial({
          color: 0xffffff,
          size: 0.55,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          fog: false,
        }),
      );
      worldGroup.add(starField);
    }

    createBackdrop(token, { groundMat, meadowMat, hillMatA, hillMatB, waterMat, deepMat });
    registerGlow(worldGroup);
  }

  function createRipple() {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.035, 6, 30),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    rippleGroup.add(mesh);
    ripples.push(mesh);
    return mesh;
  }

  function spawnRipple(x, z, strong = false) {
    const mesh = ripples.find((item) => !item.visible) || createRipple();
    mesh.position.set(x, 0.09, z);
    mesh.scale.setScalar(0.25);
    mesh.material.opacity = strong ? 0.9 : 0.6;
    mesh.userData.age = 0;
    mesh.userData.life = strong ? 1.1 : 1.6;
    mesh.userData.max = strong ? 3.2 : 2.2;
    mesh.visible = true;
  }

  function updateRipples(dt) {
    for (const mesh of ripples) {
      if (!mesh.visible) continue;
      const data = mesh.userData;
      data.age += dt;
      const t = Math.min(data.age / data.life, 1);
      mesh.scale.setScalar(0.25 + t * data.max);
      mesh.material.opacity = (1 - t) * 0.75;
      if (t >= 1) mesh.visible = false;
    }
  }

  function setNearWater(value) {
    if (nearWater === value) return;
    nearWater = value;
    onNearWater(value);
  }

  function updateMovement(dt) {
    if (mode !== 'walk') return;

    tmpForward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    tmpRight.crossVectors(tmpForward, up).normalize();
    tmpMove.set(0, 0, 0);

    if (keys.has('KeyW')) tmpMove.add(tmpForward);
    if (keys.has('KeyS')) tmpMove.sub(tmpForward);
    if (keys.has('KeyD')) tmpMove.add(tmpRight);
    if (keys.has('KeyA')) tmpMove.sub(tmpRight);

    moving = tmpMove.lengthSq() > 0;
    if (!moving) {
      setNearWater(
        distToRiver(player.pos.x, player.pos.z) < riverHalfWidth(player.pos.x) + 4.5,
      );
      return;
    }

    tmpMove.normalize();
    const step = WALK_SPEED * dt;
    const nextX = player.pos.x + tmpMove.x * step;
    const nextZ = player.pos.z + tmpMove.z * step;

    // 不能走进河里，逐轴尝试实现贴边滑动
    const standable = (x, z) => !isInRiver(x, z, 0.5);
    if (standable(nextX, nextZ)) {
      player.pos.x = nextX;
      player.pos.z = nextZ;
    } else if (standable(nextX, player.pos.z)) {
      player.pos.x = nextX;
    } else if (standable(player.pos.x, nextZ)) {
      player.pos.z = nextZ;
    }

    player.pos.x = Math.max(-38, Math.min(38, player.pos.x));
    player.pos.z = Math.max(-25, Math.min(25, player.pos.z));

    const targetHeading = Math.atan2(tmpMove.x, tmpMove.z);
    let delta = targetHeading - chicken.rotation.y;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    chicken.rotation.y += delta * Math.min(1, dt * 12);

    setNearWater(
      distToRiver(player.pos.x, player.pos.z) < riverHalfWidth(player.pos.x) + 4.5,
    );
  }

  function updateWalkCamera(dt, snap = false) {
    const dist = 6.9;
    const targetX = player.pos.x + Math.sin(yaw) * dist;
    const targetZ = player.pos.z + Math.cos(yaw) * dist;
    const targetY = 4.15;

    if (snap) {
      camera.position.set(targetX, targetY, targetZ);
    } else {
      const k = 1 - Math.pow(0.0001, dt);
      camera.position.x += (targetX - camera.position.x) * k;
      camera.position.y += (targetY - camera.position.y) * k;
      camera.position.z += (targetZ - camera.position.z) * k;
    }
    camera.lookAt(player.pos.x, player.pos.y + 1.45, player.pos.z);
  }

  function updateChicken(dt) {
    chicken.position.copy(player.pos);
    const rig = chickenRig;

    if (moving) {
      walkPhase += dt * 10;
      chicken.position.y = Math.abs(Math.sin(walkPhase)) * 0.09;
      const swing = Math.sin(walkPhase) * 0.6;
      rig.legs[0].rotation.x = swing;
      rig.legs[1].rotation.x = -swing;
      rig.head.rotation.z = Math.sin(walkPhase * 0.5) * 0.05;
      rig.head.rotation.x = 0.05 + Math.sin(walkPhase) * 0.03;
      rig.wings[0].rotation.z = 0.1 + Math.sin(walkPhase) * 0.12;
      rig.wings[1].rotation.z = -0.1 - Math.sin(walkPhase) * 0.12;
    } else {
      chicken.position.y *= 0.85;
      rig.legs[0].rotation.x *= 0.85;
      rig.legs[1].rotation.x *= 0.85;
      rig.head.rotation.z = Math.sin(elapsed * 1.3) * 0.04;
      rig.head.rotation.x *= 0.9;
      rig.wings[0].rotation.z = 0.09 + Math.sin(elapsed * 1.6) * 0.03;
      rig.wings[1].rotation.z = -0.09 - Math.sin(elapsed * 1.6) * 0.03;
    }
  }

  function updateRodAndLine() {
    if (mode !== 'fishing') return;
    rod.updateWorldMatrix(true, false);
    tmpVec.set(0, ROD_TIP_Y, 0);
    rod.localToWorld(tmpVec);

    const bobberWorld = bobber.position.clone();
    bobberWorld.y += 0.05;
    const positions = lineGeometry.attributes.position.array;
    positions[0] = tmpVec.x;
    positions[1] = tmpVec.y;
    positions[2] = tmpVec.z;
    positions[3] = bobberWorld.x;
    positions[4] = bobberWorld.y;
    positions[5] = bobberWorld.z;
    lineGeometry.attributes.position.needsUpdate = true;
  }

  function updateBobber(dt) {
    if (mode !== 'fishing') return;

    if (phase === 'waiting' && fly && fly.t < 1) {
      fly.t = Math.min(1, fly.t + dt / 0.45);
      bobber.position.lerpVectors(fly.from, fishing.target, fly.t);
      bobber.position.y += Math.sin(fly.t * Math.PI) * 1.8;
      if (fly.t >= 1) fly = null;
    } else {
      const baseY = 0.1;
      const t = elapsed;
      if (phase === 'idle') {
        bobber.position.set(fishing.target.x, baseY + Math.sin(t * 1.6) * 0.05, fishing.target.z);
      } else if (phase === 'waiting') {
        bobber.position.set(
          fishing.target.x,
          baseY + Math.sin(t * 2.2) * 0.08,
          fishing.target.z,
        );
      } else if (phase === 'bite') {
        bobber.position.set(
          fishing.target.x,
          baseY - 0.28 - Math.abs(Math.sin(t * 16)) * 0.12,
          fishing.target.z,
        );
        biteRippleTimer -= dt;
        if (biteRippleTimer <= 0) {
          biteRippleTimer = 0.28;
          spawnRipple(fishing.target.x, fishing.target.z, true);
        }
      } else if (phase === 'fighting') {
        bobber.position.set(
          fishing.target.x + Math.sin(t * 17) * 0.45,
          baseY - 0.1 + Math.cos(t * 13) * 0.06,
          fishing.target.z + Math.cos(t * 15) * 0.4,
        );
        biteRippleTimer -= dt;
        if (biteRippleTimer <= 0) {
          biteRippleTimer = 0.22;
          spawnRipple(bobber.position.x, bobber.position.z, true);
        }
      }
    }

    exclaim.visible = phase === 'bite';
    if (exclaim.visible) {
      exclaim.position.set(bobber.position.x, bobber.position.y + 1.35, bobber.position.z);
      const s = 0.95 + Math.sin(elapsed * 12) * 0.08;
      exclaim.scale.set(s, s, s);
    }
  }

  /** 场景动态元素：水面流动、云漂移、浮空石、发光物呼吸、星空旋转 */
  function updateWorld(dt) {
    if (waterTexture) {
      waterTexture.offset.x += dt * 0.035;
    }

    for (const cloud of clouds) {
      cloud.position.x += dt * 0.45;
      if (cloud.position.x > 34) cloud.position.x = -34;
      cloud.position.y = cloud.userData.baseY + Math.sin(elapsed * 0.3 + cloud.position.x) * 0.18;
    }

    for (const leaf of driftLeaves) {
      leaf.position.x += dt * 0.9;
      if (leaf.position.x > 46) leaf.position.x = -46;
      leaf.position.z = riverCenter(leaf.position.x) + leaf.userData.offset;
      leaf.rotation.y += dt * 0.3;
    }

    for (const rock of floaters) {
      rock.position.y =
        rock.userData.baseY + Math.sin(elapsed * 0.8 + rock.userData.floatPhase) * 0.35;
      rock.rotation.y += dt * 0.25;
    }

    glowObjects.forEach((object, index) => {
      const mat = object.material;
      if (mat && mat.emissive) {
        mat.emissiveIntensity =
          object.userData.baseGlow * (0.72 + 0.28 * Math.sin(elapsed * 2 + index));
      }
    });

    if (starField) starField.rotation.y += dt * 0.012;
  }

  function updateAmbientRipples(dt) {
    if (mode !== 'walk') {
      ambientTimer = 0;
      return;
    }
    ambientTimer += dt;
    if (ambientTimer < 2.4) return;
    ambientTimer = 0;
    const x = (Math.random() * 2 - 1) * 30;
    const z = riverCenter(x) + (Math.random() * 2 - 1) * riverHalfWidth(x) * 0.75;
    spawnRipple(x, z);
  }

  function resize() {
    const width = canvas.clientWidth || 760;
    const height = canvas.clientHeight || Math.round(width * 0.5625);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function enterFishing() {
    if (mode === 'fishing') return;
    mode = 'fishing';
    moving = false;
    chicken.visible = false;

    const x = player.pos.x;
    const centerZ = riverCenter(x);
    const side = player.pos.z >= centerZ ? 1 : -1;
    const bankZ = centerZ + side * (riverHalfWidth(x) + 0.5);
    fishing.shore.set(x, 0, bankZ);
    fishing.outward.set(0, 0, side);

    const eye = fishing.shore.clone().addScaledVector(fishing.outward, 0.85);
    eye.y = EYE_HEIGHT;
    camera.position.copy(eye);

    camera.lookAt(x, 0.3, centerZ);

    fishing.target.set(x, 0, centerZ);
    bobber.position.set(fishing.target.x, 0.1, fishing.target.z);

    rod.visible = true;
    line.visible = true;
    bobber.visible = true;
    exclaim.visible = false;
    setNearWater(false);
    phase = 'idle';
    fly = null;
    onModeChange('fishing');
  }

  function exitFishing() {
    if (mode !== 'fishing') return;
    mode = 'walk';
    rod.visible = false;
    line.visible = false;
    bobber.visible = false;
    exclaim.visible = false;
    chicken.visible = true;
    fly = null;
    updateWalkCamera(0, true);
    onModeChange('walk');
  }

  function setPhase(nextPhase) {
    phase = nextPhase;
    if (nextPhase === 'waiting' && mode === 'fishing') {
      rod.updateWorldMatrix(true, false);
      const from = new THREE.Vector3(0, ROD_TIP_Y, 0);
      rod.localToWorld(from);
      fly = { t: 0, from };
      bobber.position.copy(from);
    }
    if (nextPhase === 'idle') {
      fly = null;
      exclaim.visible = false;
    }
  }

  function setMap(nextMapId) {
    if (!nextMapId || nextMapId === mapId) return;
    mapId = nextMapId;
    buildWorld();
  }

  function onKeyDown(event) {
    if (canvas.offsetParent === null) return;
    const tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) {
      if (mode === 'walk') keys.add(event.code);
    }
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onPointerDown(event) {
    if (mode !== 'walk') return;
    if (event.button !== 0) return;
    dragging = true;
    lastPointerX = event.clientX;
    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event) {
    if (!dragging || mode !== 'walk') return;
    const dx = event.clientX - lastPointerX;
    lastPointerX = event.clientX;
    yaw -= dx * 0.006;
  }

  function onPointerUp() {
    dragging = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('blur', () => {
    keys.clear();
    dragging = false;
  });

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(canvas.parentElement || canvas);
  }
  window.addEventListener('resize', resize);

  buildWorld();
  resize();
  updateWalkCamera(0, true);

  let lastTime = 0;
  let rafId = 0;

  function loop(timestamp) {
    rafId = requestAnimationFrame(loop);
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;
    elapsed = timestamp / 1000;

    if (canvas.offsetParent === null) return;

    updateMovement(dt);
    updateChicken(dt);
    if (mode === 'walk') updateWalkCamera(dt);
    updateBobber(dt);
    updateRodAndLine();
    updateRipples(dt);
    updateAmbientRipples(dt);
    updateWorld(dt);

    renderer.render(scene, camera);
  }
  rafId = requestAnimationFrame(loop);

  return {
    setMap,
    setPhase,
    enterFishing,
    exitFishing,
    isNearWater: () => nearWater,
    getMode: () => mode,
    resize,
    dispose() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', resize);
      if (resizeObserver) resizeObserver.disconnect();
      disposeGroup(worldGroup);
      disposeGroup(rippleGroup);
      if (backdropTexture) backdropTexture.dispose();
      if (waterTexture) waterTexture.dispose();
      renderer.dispose();
    },
  };
}
