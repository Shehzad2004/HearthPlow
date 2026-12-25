import * as THREE from 'three';
import type { DistrictId } from '../types';
import { createContactShadowTexture, createTimberTexture } from '../textures';
import { spawnWildlife, type WildlifeActor } from './wildlife';
import type { LandmarkSpec } from './sculptures';

export interface ColliderCircle {
  x: number;
  z: number;
  r: number;
}

export interface WorldBuildResult {
  group: THREE.Group;
  colliders: ColliderCircle[];
  windowMats: THREE.MeshStandardMaterial[];
  lanternMats: THREE.MeshStandardMaterial[];
  heroLights: THREE.PointLight[];
  chimneyTips: THREE.Vector3[];
  wildlife: WildlifeActor[];
  driftPositions: Array<{ x: number; z: number }>;
  landmarkSpecs: LandmarkSpec[];
  pondCenter: { x: number; z: number; rx: number; rz: number };
}

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildCabin(
  timberTex: THREE.CanvasTexture,
  roofHex: number,
  scaleX: number,
  scaleZ: number,
  windowMats: THREE.MeshStandardMaterial[],
  chimneyTips: THREE.Vector3[],
  worldX: number,
  worldZ: number,
  rotY: number,
  shadowTex: THREE.CanvasTexture
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(worldX, 0, worldZ);
  g.rotation.y = rotY;

  // Grounding contact shadow
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(scaleX * 1.45, scaleZ * 1.5),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.025;
  g.add(sh);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6f7278, roughness: 0.92, metalness: 0.04 });
  const woodMat = new THREE.MeshStandardMaterial({ map: timberTex, roughness: 0.85, metalness: 0.02 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.88 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf0f5fa, roughness: 0.92, metalness: 0.0 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.78 });

  // Stone foundation plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(scaleX + 0.16, 0.36, scaleZ + 0.16), stoneMat);
  base.position.y = 0.18;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Main timber walls
  const walls = new THREE.Mesh(new THREE.BoxGeometry(scaleX, 1.55, scaleZ), woodMat);
  walls.position.y = 1.13;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  // Pitched cozy roof (extruded triangle with overhanging eaves)
  const roofShape = new THREE.Shape();
  const rw = scaleX * 0.62;
  roofShape.moveTo(-rw, 0);
  roofShape.lineTo(0, 1.28);
  roofShape.lineTo(rw, 0);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: scaleZ + 0.65,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -(scaleZ + 0.65) / 2);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 1.88;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Thick fluffy snow blanket resting on roof slopes
  const snowShape = new THREE.Shape();
  snowShape.moveTo(-rw - 0.08, -0.02);
  snowShape.lineTo(0, 1.38);
  snowShape.lineTo(rw + 0.08, -0.02);
  snowShape.lineTo(rw - 0.06, -0.1);
  snowShape.lineTo(0, 1.16);
  snowShape.lineTo(-rw + 0.06, -0.1);
  snowShape.closePath();
  const snowGeo = new THREE.ExtrudeGeometry(snowShape, {
    depth: scaleZ + 0.72,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  snowGeo.translate(0, 0, -(scaleZ + 0.72) / 2);
  const snowCap = new THREE.Mesh(snowGeo, snowMat);
  snowCap.position.y = 1.98;
  snowCap.castShadow = true;
  snowCap.receiveShadow = true;
  g.add(snowCap);

  // Cozy stone chimney
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.55, 0.54), stoneMat);
  chim.position.set(scaleX * 0.28, 2.7, -scaleZ * 0.22);
  chim.castShadow = true;
  g.add(chim);

  const chimRim = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.66), stoneMat);
  chimRim.position.set(scaleX * 0.28, 3.5, -scaleZ * 0.22);
  g.add(chimRim);

  // World position of chimney tip for smoke puffs
  const tipLocal = new THREE.Vector3(scaleX * 0.28, 3.65, -scaleZ * 0.22);
  tipLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  tipLocal.add(new THREE.Vector3(worldX, 0, worldZ));
  chimneyTips.push(tipLocal);

  // Timber front door + porch awning
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.04, 0.12), trimMat);
  door.position.set(0, 0.88, scaleZ / 2 + 0.02);
  g.add(door);

  const wreath = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.045, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x2d6140, roughness: 0.85 })
  );
  wreath.position.set(0, 1.06, scaleZ / 2 + 0.11);
  g.add(wreath);

  // Warm glowing cabin windows (front + sides)
  const wMat = new THREE.MeshStandardMaterial({
    color: 0xffd796,
    emissive: 0xffa038,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  windowMats.push(wMat);

  [-scaleX * 0.3, scaleX * 0.3].forEach((wx) => {
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.62, 0.1), trimMat);
    winFrame.position.set(wx, 1.15, scaleZ / 2 + 0.01);
    g.add(winFrame);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.48), wMat);
    pane.position.set(wx, 1.15, scaleZ / 2 + 0.068);
    g.add(pane);
  });

  [-scaleX / 2 - 0.01, scaleX / 2 + 0.01].forEach((sx, idx) => {
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.64, 0.68), trimMat);
    winFrame.position.set(sx, 1.15, 0);
    g.add(winFrame);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.5), wMat);
    pane.position.set(sx + (idx === 0 ? -0.056 : 0.056), 1.15, 0);
    pane.rotation.y = idx === 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(pane);
  });

  return g;
}

function buildLanternPost(
  x: number,
  z: number,
  lanternMats: THREE.MeshStandardMaterial[],
  heroLights: THREE.PointLight[],
  addLight: boolean
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const iron = new THREE.MeshStandardMaterial({ color: 0x262d35, roughness: 0.65, metalness: 0.55 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb8924d, roughness: 0.35, metalness: 0.72 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.26, 8), iron);
  base.position.y = 0.13;
  base.castShadow = true;
  g.add(base);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.35, 8), iron);
  post.position.y = 1.3;
  post.castShadow = true;
  g.add(post);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.18, 6), brass);
  cap.position.y = 2.66;
  g.add(cap);

  const lMat = new THREE.MeshStandardMaterial({
    color: 0xffe4ad,
    emissive: 0xffa43c,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });
  lanternMats.push(lMat);

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.32, 6), lMat);
  glass.position.y = 2.44;
  g.add(glass);

  if (addLight) {
    const pt = new THREE.PointLight(0xffb454, 1.2, 8.5, 1.6);
    pt.position.set(0, 2.4, 0);
    g.add(pt);
    heroLights.push(pt);
  }
  return g;
}

function buildGazebo(
  timberTex: THREE.CanvasTexture,
  lanternMats: THREE.MeshStandardMaterial[],
  x: number,
  z: number
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const wood = new THREE.MeshStandardMaterial({ map: timberTex, roughness: 0.85 });
  const snow = new THREE.MeshStandardMaterial({ color: 0xf1f5fa, roughness: 0.92 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x455a66, roughness: 0.72 });

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.26, 8), wood);
  deck.position.y = 0.13;
  deck.receiveShadow = true;
  deck.castShadow = true;
  g.add(deck);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.0, 6), wood);
    post.position.set(Math.cos(a) * 1.45, 1.2, Math.sin(a) * 1.45);
    post.castShadow = true;
    g.add(post);
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.25, 8), roofMat);
  roof.position.y = 2.7;
  roof.castShadow = true;
  g.add(roof);

  const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(1.92, 0.65, 8), snow);
  roofSnow.position.y = 3.05;
  g.add(roofSnow);

  const orbMat = new THREE.MeshStandardMaterial({
    color: 0xffebd0,
    emissive: 0xffad42,
    emissiveIntensity: 1.4,
  });
  lanternMats.push(orbMat);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), orbMat);
  orb.position.y = 2.02;
  g.add(orb);
  return g;
}

function buildPineGroves(
  group: THREE.Group,
  colliders: ColliderCircle[],
  innerPositions: Array<[number, number, number]>,
  districtId: DistrictId
): void {
  const rng = createRng(districtId === 'pinebrook' ? 4201 : districtId === 'lantern' ? 4202 : 4203);

  // Outer natural forest ring extending far into horizon fog (no rectangular void walls!)
  const trees: Array<[number, number, number]> = [...innerPositions];
  for (let i = 0; i < 190; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 15.2 + Math.pow(rng(), 0.72) * 38;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    const sc = 0.8 + rng() * 0.75;
    trees.push([tx, tz, sc]);
  }

  const count = trees.length;
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.25, 6);
  trunkGeo.translate(0, 0.625, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x543a27, roughness: 0.92 });

  const tier1Geo = new THREE.ConeGeometry(1.18, 1.9, 7);
  tier1Geo.translate(0, 1.85, 0);
  const tier2Geo = new THREE.ConeGeometry(0.92, 1.6, 7);
  tier2Geo.translate(0, 2.75, 0);
  const tier3Geo = new THREE.ConeGeometry(0.62, 1.3, 7);
  tier3Geo.translate(0, 3.55, 0);

  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  const snowCapGeo = new THREE.ConeGeometry(0.58, 0.62, 7);
  snowCapGeo.translate(0, 3.92, 0);
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f6fb, roughness: 0.94 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const t1 = new THREE.InstancedMesh(tier1Geo, foliageMat, count);
  const t2 = new THREE.InstancedMesh(tier2Geo, foliageMat, count);
  const t3 = new THREE.InstancedMesh(tier3Geo, foliageMat, count);
  const caps = new THREE.InstancedMesh(snowCapGeo, snowCapMat, count);

  trunks.castShadow = true;
  t1.castShadow = true;
  t1.receiveShadow = true;
  t2.castShadow = true;
  t3.castShadow = true;
  caps.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  trees.forEach(([tx, tz, sc], i) => {
    dummy.position.set(tx, 0, tz);
    dummy.rotation.y = rng() * Math.PI * 2;
    dummy.scale.set(sc * (0.9 + rng() * 0.2), sc, sc * (0.9 + rng() * 0.2));
    dummy.updateMatrix();

    trunks.setMatrixAt(i, dummy.matrix);
    t1.setMatrixAt(i, dummy.matrix);
    t2.setMatrixAt(i, dummy.matrix);
    t3.setMatrixAt(i, dummy.matrix);
    caps.setMatrixAt(i, dummy.matrix);

    const gHue = 0.36 + (rng() - 0.5) * 0.06;
    const sat = 0.26 + rng() * 0.14;
    const lit = 0.22 + rng() * 0.1;
    color.setHSL(gHue, sat, lit);
    t1.setColorAt(i, color);
    t2.setColorAt(i, color);
    t3.setColorAt(i, color);

    if (Math.hypot(tx, tz) < 14.5) {
      colliders.push({ x: tx, z: tz, r: 0.58 * sc });
    }
  });

  [trunks, t1, t2, t3, caps].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    group.add(m);
  });
  if (t1.instanceColor) t1.instanceColor.needsUpdate = true;
  if (t2.instanceColor) t2.instanceColor.needsUpdate = true;
  if (t3.instanceColor) t3.instanceColor.needsUpdate = true;
}

function buildBoulders(group: THREE.Group, colliders: ColliderCircle[], seed: number): void {
  const rng = createRng(seed);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6f7982, roughness: 0.9 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5fa, roughness: 0.94 });

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rng() * 0.2;
    const r = 13.5 + rng() * 6.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const sc = 0.55 + rng() * 0.7;

    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(sc, 0), rockMat);
    rock.position.set(x, sc * 0.42, z);
    rock.scale.set(1.2, 0.72, 1.0);
    rock.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.3);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(sc * 0.75, 7, 5), snowMat);
    cap.position.set(x, sc * 0.72, z);
    cap.scale.set(1.05, 0.32, 0.9);
    group.add(cap);

    if (Math.hypot(x, z) < 14.5) {
      colliders.push({ x, z, r: sc * 0.8 });
    }
  }
}

export function buildDistrictWorld(districtId: DistrictId, maxAnisotropy: number): WorldBuildResult {
  const group = new THREE.Group();
  const colliders: ColliderCircle[] = [];
  const windowMats: THREE.MeshStandardMaterial[] = [];
  const lanternMats: THREE.MeshStandardMaterial[] = [];
  const heroLights: THREE.PointLight[] = [];
  const chimneyTips: THREE.Vector3[] = [];
  const wildlife: WildlifeActor[] = [];
  const driftPositions: Array<{ x: number; z: number }> = [];
  const landmarkSpecs: LandmarkSpec[] = [];

  const timberTex = createTimberTexture('#7a5034', maxAnisotropy);
  const darkTimberTex = createTimberTexture('#5e4332', maxAnisotropy);
  const shadowTex = createContactShadowTexture();

  let pondCenter = { x: 5.4, z: 6.2, rx: 3.4, rz: 2.5 };

  if (districtId === 'pinebrook') {
    pondCenter = { x: 5.4, z: 6.2, rx: 3.4, rz: 2.5 };

    // 4 Cozy cabins framing Pinebrook Lane
    const cabins: Array<[number, number, number, number, number, number, THREE.CanvasTexture]> = [
      [-6.8, -5.8, 3.4, 2.7, 0.55, 0x733a32, timberTex],
      [6.4, -5.8, 3.1, 2.5, -0.45, 0x3b5848, darkTimberTex],
      [-7.6, 5.2, 2.9, 2.4, 1.35, 0x5c473e, timberTex],
      [-1.2, -10.8, 3.2, 2.5, 0.0, 0x7c4530, timberTex],
    ];
    cabins.forEach(([cx, cz, sx, sz, ry, rc, tex]) => {
      group.add(buildCabin(tex, rc, sx, sz, windowMats, chimneyTips, cx, cz, ry, shadowTex));
      colliders.push({ x: cx, z: cz, r: Math.max(sx, sz) * 0.56 });
    });

    // Pond collider (keeps truck gently off the thin ice!)
    colliders.push({ x: 5.4, z: 6.2, r: 2.55 });

    // Street lanterns along the lane & plaza
    [
      [-3.8, -1.6, true],
      [2.2, 2.6, true],
      [3.8, -4.4, false],
      [-4.2, 4.4, true],
      [8.2, 0.8, false],
      [-0.8, 5.8, false],
    ].forEach(([lx, lz, hasLight]) => {
      group.add(buildLanternPost(lx as number, lz as number, lanternMats, heroLights, hasLight as boolean));
      colliders.push({ x: lx as number, z: lz as number, r: 0.25 });
    });

    // Village Pine Accents
    buildPineGroves(
      group,
      colliders,
      [
        [-10.2, -2.5, 0.95],
        [-3.2, -8.2, 0.82],
        [3.6, -9.8, 1.0],
        [10.8, 8.6, 1.05],
        [-9.8, 10.6, 0.9],
        [1.2, 9.8, 0.72],
        [10.8, -8.2, 1.02],
      ],
      districtId
    );

    // Adorable winter wildlife!
    wildlife.push(spawnWildlife('fox', -4.2, 1.2, 2.2));
    wildlife.push(spawnWildlife('bunny', -1.8, -4.6, 1.8));
    wildlife.push(spawnWildlife('bunny', 2.4, -3.2, 1.6));
    wildlife.push(spawnWildlife('reindeer', -4.5, -9.2, 1.8));
    wildlife.push(spawnWildlife('penguin', 4.6, 5.8, 1.1));
    wildlife.push(spawnWildlife('penguin', 6.1, 6.6, 0.95));

    // Heavy snowdrift spots along roads
    driftPositions.push(
      { x: -6.2, z: 2.0 },
      { x: -0.8, z: 1.0 },
      { x: 4.5, z: -7.2 },
      { x: 9.8, z: 0.2 },
      { x: 8.8, z: 4.8 },
      { x: -3.2, z: 9.8 },
      { x: -9.8, z: 5.5 },
      { x: -1.4, z: -6.0 },
      { x: 5.2, z: 2.0 },
      { x: 2.0, z: 10.2 }
    );

    landmarkSpecs.push(
      { kind: 'bear', name: 'Hearth Bear', x: 3.8, z: -1.0 },
      { kind: 'swan', name: 'Starlight Swan', x: -1.2, z: 8.2 }
    );
  } else if (districtId === 'lantern') {
    pondCenter = { x: -6.2, z: 5.2, rx: 2.6, rz: 2.1 };

    // Festive central gazebo
    group.add(buildGazebo(timberTex, lanternMats, 0, 0));
    colliders.push({ x: 0, z: 0, r: 1.85 });

    // Corner cozy chalets
    const cabins: Array<[number, number, number, number, number, number, THREE.CanvasTexture]> = [
      [-6.2, -5.8, 3.0, 2.4, 0.25, 0x733a32, timberTex],
      [6.2, -5.8, 3.0, 2.4, -0.25, 0x3b5848, darkTimberTex],
      [6.4, 5.6, 3.0, 2.4, -2.5, 0x7c4530, timberTex],
    ];
    cabins.forEach(([cx, cz, sx, sz, ry, rc, tex]) => {
      group.add(buildCabin(tex, rc, sx, sz, windowMats, chimneyTips, cx, cz, ry, shadowTex));
      colliders.push({ x: cx, z: cz, r: Math.max(sx, sz) * 0.56 });
    });
    colliders.push({ x: -6.2, z: 5.2, r: 2.1 });

    // Market square warm lanterns
    [
      [-3.8, -3.8, true],
      [3.8, -3.8, true],
      [3.8, 3.8, true],
      [-3.8, 3.8, true],
      [0, -9.8, false],
      [0, 10.4, false],
      [-10.8, 0, false],
      [10.8, 0, false],
    ].forEach(([lx, lz, hasLight]) => {
      group.add(buildLanternPost(lx as number, lz as number, lanternMats, heroLights, hasLight as boolean));
      colliders.push({ x: lx as number, z: lz as number, r: 0.25 });
    });

    buildPineGroves(
      group,
      colliders,
      [
        [-11.2, -10.5, 1.0],
        [11.2, -10.5, 0.96],
        [11.2, 10.2, 1.04],
        [-11.2, 10.2, 0.9],
      ],
      districtId
    );

    wildlife.push(spawnWildlife('fox', 2.8, -1.8, 2.0));
    wildlife.push(spawnWildlife('bunny', -2.6, 1.8, 1.8));
    wildlife.push(spawnWildlife('reindeer', 4.6, -9.8, 1.6));
    wildlife.push(spawnWildlife('penguin', -6.2, 5.2, 1.0));
    wildlife.push(spawnWildlife('penguin', -5.4, 4.8, 0.9));

    driftPositions.push(
      { x: -9.5, z: -8.2 },
      { x: 0, z: -8.4 },
      { x: 9.6, z: -8.2 },
      { x: 9.6, z: 0 },
      { x: 9.6, z: 8.6 },
      { x: 0, z: 8.8 },
      { x: -9.6, z: 8.6 },
      { x: -9.6, z: 0 },
      { x: -4.2, z: 0 },
      { x: 4.2, z: 0 },
      { x: 0, z: -4.2 },
      { x: 0, z: 4.2 },
      { x: -3.0, z: -8.4 },
      { x: 3.0, z: 8.8 }
    );

    landmarkSpecs.push(
      { kind: 'owl', name: 'Winter Owl', x: 0.0, z: -6.4 },
      { kind: 'fox', name: 'Lantern Fox', x: 0.0, z: 6.4 }
    );
  } else {
    pondCenter = { x: -6.8, z: -5.8, rx: 2.8, rz: 2.4 };

    // Grand Frostpeak Lodge chalet at north crest
    group.add(buildCabin(darkTimberTex, 0x3b5848, 4.6, 3.0, windowMats, chimneyTips, 0, -10.4, 0, shadowTex));
    colliders.push({ x: 0, z: -10.4, r: 2.45 });

    // Side ranger cabins
    group.add(buildCabin(timberTex, 0x733a32, 3.0, 2.4, windowMats, chimneyTips, 6.8, -7.2, -0.5, shadowTex));
    colliders.push({ x: 6.8, z: -7.2, r: 1.75 });
    group.add(buildCabin(timberTex, 0x5c473e, 3.0, 2.5, windowMats, chimneyTips, -6.2, 2.0, 0.85, shadowTex));
    colliders.push({ x: -6.2, z: 2.0, r: 1.75 });

    colliders.push({ x: -6.8, z: -5.8, r: 2.2 });

    [
      [-3.5, -5.8, true],
      [3.5, -5.8, true],
      [2.2, 3.8, true],
      [-5.2, 7.2, false],
      [7.4, 2.2, false],
      [0.6, 9.8, true],
    ].forEach(([lx, lz, hasLight]) => {
      group.add(buildLanternPost(lx as number, lz as number, lanternMats, heroLights, hasLight as boolean));
      colliders.push({ x: lx as number, z: lz as number, r: 0.25 });
    });

    buildPineGroves(
      group,
      colliders,
      [
        [9.8, -10.2, 1.05],
        [-10.4, -9.8, 0.96],
        [10.2, 9.2, 1.0],
        [-10.6, 4.8, 0.92],
        [4.2, -0.2, 0.78],
      ],
      districtId
    );

    wildlife.push(spawnWildlife('reindeer', 4.6, 0.8, 1.8));
    wildlife.push(spawnWildlife('reindeer', 6.4, -1.2, 1.5));
    wildlife.push(spawnWildlife('fox', -1.8, 6.2, 2.1));
    wildlife.push(spawnWildlife('bunny', -2.2, -6.4, 1.6));
    wildlife.push(spawnWildlife('penguin', -6.8, -5.8, 1.1));

    driftPositions.push(
      { x: -10.2, z: 9.2 },
      { x: -4.8, z: 9.8 },
      { x: 1.2, z: 9.6 },
      { x: 6.4, z: 7.4 },
      { x: 9.6, z: 2.6 },
      { x: 8.2, z: -2.0 },
      { x: 2.8, z: -3.2 },
      { x: -3.4, z: -3.0 },
      { x: -8.6, z: -0.4 },
      { x: -9.0, z: 4.0 },
      { x: -4.8, z: 6.4 },
      { x: 2.0, z: 3.8 },
      { x: 0.0, z: -6.2 },
      { x: -1.4, z: -4.6 },
      { x: 6.2, z: 0.4 },
      { x: -6.2, z: 7.6 }
    );

    landmarkSpecs.push(
      { kind: 'fox', name: 'Frost Fox', x: 0.0, z: -0.2 },
      { kind: 'swan', name: 'Summit Swan', x: 5.8, z: 5.4 }
    );
  }

  // Filter out regular drifts too close to landmark sculpture snowdrifts
  const filteredDrifts = driftPositions.filter(
    (dp) => landmarkSpecs.every((ls) => Math.hypot(dp.x - ls.x, dp.z - ls.z) > 2.8)
  );

  // Add wildlife actors into scene group
  wildlife.forEach((w) => group.add(w.group));

  // Decorative boulders & natural perimeter
  buildBoulders(group, colliders, districtId === 'pinebrook' ? 771 : districtId === 'lantern' ? 882 : 993);

  return {
    group,
    colliders,
    windowMats,
    lanternMats,
    heroLights,
    chimneyTips,
    wildlife,
    driftPositions: filteredDrifts,
    landmarkSpecs,
    pondCenter,
  };
}
