import * as THREE from 'three';
import { createContactShadowTexture } from '../textures';

export type SculptureKind = 'bear' | 'swan' | 'owl' | 'fox';

export interface LandmarkSpec {
  kind: SculptureKind;
  name: string;
  x: number;
  z: number;
}

export interface LandmarkDrift {
  spec: LandmarkSpec;
  group: THREE.Group;
  sculptureGroup: THREE.Group;
  snowCap: THREE.Mesh;
  segments: THREE.Mesh[];
  segmentCleared: boolean[];
  segmentClean: boolean[];
  marker: THREE.Mesh;
  plinthRing: THREE.Mesh;
  uplight: THREE.PointLight;
  revealed: boolean;
  revealProgress: number; // 0..1 smooth rise/shimmer
  cleanRatio: number; // 0..1 precision ratio when revealed
  radius: number;
  baseRadius: number;
}

const shadowTex = createContactShadowTexture();

function createIceMaterial(tintHex = 0xdbf3ff): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: tintHex,
    emissive: 0x3b86b8,
    emissiveIntensity: 0.22,
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    ior: 1.31,
    transparent: true,
    opacity: 0.86,
  });
}

function createFrostAccentMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xf4fbff,
    emissive: 0x62b0df,
    emissiveIntensity: 0.28,
    roughness: 0.26,
    metalness: 0.12,
  });
}

function buildBearSculpture(): THREE.Group {
  const g = new THREE.Group();
  const ice = createIceMaterial(0xd2f0ff);
  const frost = createFrostAccentMaterial();

  // Seated round belly torso
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), ice);
  body.scale.set(0.95, 1.08, 0.88);
  body.position.y = 0.48;
  body.castShadow = true;
  g.add(body);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 12), ice);
  head.position.set(0, 1.08, 0.08);
  head.castShadow = true;
  g.add(head);

  // Snout
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), frost);
  snout.scale.set(1.0, 0.85, 1.25);
  snout.position.set(0, 1.03, 0.34);
  g.add(snout);

  // Round ears
  [-0.22, 0.22].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), frost);
    ear.position.set(ex, 1.32, 0.03);
    ear.castShadow = true;
    g.add(ear);
  });

  // Seated paws
  [-0.24, 0.24].forEach((px) => {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), frost);
    foot.scale.set(0.85, 0.65, 1.3);
    foot.position.set(px, 0.12, 0.32);
    g.add(foot);

    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.22, 5, 8), ice);
    arm.position.set(px * 1.45, 0.64, 0.16);
    arm.rotation.z = px > 0 ? 0.35 : -0.35;
    arm.rotation.x = -0.35;
    g.add(arm);
  });

  return g;
}

function buildSwanSculpture(): THREE.Group {
  const g = new THREE.Group();
  const ice = createIceMaterial(0xe3f7ff);
  const frost = createFrostAccentMaterial();

  // Sculpted floating body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), ice);
  body.scale.set(0.86, 0.64, 1.32);
  body.position.set(0, 0.34, -0.04);
  body.castShadow = true;
  g.add(body);

  // Curved S-neck via TubeGeometry
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.42, 0.38),
    new THREE.Vector3(0, 0.85, 0.52),
    new THREE.Vector3(0, 1.24, 0.28),
    new THREE.Vector3(0, 1.36, 0.44),
  ]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.095, 10, false), ice);
  neck.castShadow = true;
  g.add(neck);

  // Small graceful head + pointed beak
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), frost);
  head.position.set(0, 1.36, 0.48);
  g.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), frost);
  beak.rotation.x = Math.PI / 2 + 0.15;
  beak.position.set(0, 1.33, 0.62);
  g.add(beak);

  // Swept wing fans (ExtrudeGeometry)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(0.35, 0.52, 0.86, 0.68);
  wingShape.quadraticCurveTo(0.62, 0.22, 0.15, -0.08);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });

  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(wingGeo, ice);
    wing.position.set(side * 0.26, 0.36, 0.1);
    wing.rotation.y = side > 0 ? Math.PI * 0.56 : -Math.PI * 0.56;
    wing.rotation.z = side > 0 ? 0.12 : -0.12;
    wing.scale.x = side;
    wing.castShadow = true;
    g.add(wing);
  });

  // Tail plume
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 6), frost);
  tail.rotation.x = -0.65;
  tail.position.set(0, 0.46, -0.62);
  g.add(tail);

  return g;
}

function buildOwlSculpture(): THREE.Group {
  const g = new THREE.Group();
  const ice = createIceMaterial(0xcfeaff);
  const frost = createFrostAccentMaterial();

  // Plump perched body
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.48, 8, 12), ice);
  body.position.y = 0.56;
  body.castShadow = true;
  g.add(body);

  // Chest carving ring
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), frost);
  chest.scale.set(0.88, 1.1, 0.45);
  chest.position.set(0, 0.54, 0.26);
  g.add(chest);

  // Wing flanks
  [-0.3, 0.3].forEach((wx) => {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), frost);
    wing.scale.set(0.55, 1.75, 1.05);
    wing.position.set(wx, 0.58, -0.02);
    wing.castShadow = true;
    g.add(wing);
  });

  // Rounded head + ear tufts
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 12, 10), ice);
  head.position.set(0, 1.1, 0);
  head.castShadow = true;
  g.add(head);

  [-0.22, 0.22].forEach((tx) => {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 4), frost);
    tuft.position.set(tx, 1.36, 0.02);
    tuft.rotation.z = tx > 0 ? -0.32 : 0.32;
    g.add(tuft);

    // Sculpted eye disc
    const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 6, 12), frost);
    eyeRing.position.set(tx * 0.52, 1.14, 0.25);
    g.add(eyeRing);
  });

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 4), frost);
  beak.rotation.x = Math.PI / 2;
  beak.rotation.y = Math.PI / 4;
  beak.position.set(0, 1.06, 0.3);
  g.add(beak);

  // Perched talons
  [-0.14, 0.14].forEach((fx) => {
    const claw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.2), frost);
    claw.position.set(fx, 0.06, 0.16);
    g.add(claw);
  });

  return g;
}

function buildFoxSculpture(): THREE.Group {
  const g = new THREE.Group();
  const ice = createIceMaterial(0xdcf3ff);
  const frost = createFrostAccentMaterial();

  // Proud sitting torso
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.88, 12), ice);
  body.position.set(0, 0.44, 0);
  body.castShadow = true;
  g.add(body);

  // Fluffy ice chest ruff
  const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), frost);
  ruff.scale.set(1.0, 1.05, 0.65);
  ruff.position.set(0, 0.54, 0.2);
  g.add(ruff);

  // Head + pointy muzzle
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), ice);
  head.position.set(0, 1.02, 0.08);
  head.castShadow = true;
  g.add(head);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 6), frost);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.98, 0.34);
  g.add(snout);

  [-0.15, 0.15].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 4), frost);
    ear.position.set(ex, 1.28, 0.04);
    ear.rotation.z = ex > 0 ? -0.18 : 0.18;
    g.add(ear);
  });

  // Sweeping curved tail wrapping forward
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.18, -0.26),
    new THREE.Vector3(0.34, 0.24, -0.22),
    new THREE.Vector3(0.42, 0.32, 0.16),
    new THREE.Vector3(0.26, 0.4, 0.36),
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 16, 0.11, 8, false), frost);
  tail.castShadow = true;
  g.add(tail);

  return g;
}

export function buildLandmarkDrift(spec: LandmarkSpec): LandmarkDrift {
  const group = new THREE.Group();
  group.position.set(spec.x, 0, spec.z);

  // Soft contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 3.8),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  // Carved stone pedestal plinth
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6f7882, roughness: 0.88, metalness: 0.06 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89e4c, roughness: 0.3, metalness: 0.78 });

  const plinthBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.24, 8), stoneMat);
  plinthBase.position.y = 0.12;
  plinthBase.castShadow = true;
  plinthBase.receiveShadow = true;
  group.add(plinthBase);

  const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.9, 0.14, 8), stoneMat);
  plinthTop.position.y = 0.3;
  plinthTop.receiveShadow = true;
  group.add(plinthTop);

  const plinthRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.04, 8, 24),
    brassMat.clone()
  );
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = 0.25;
  group.add(plinthRing);

  // Composite carved ice sculpture perched on plinth (hidden inside snow mound until revealed!)
  const sculptureGroup = new THREE.Group();
  let sculpted: THREE.Group;
  if (spec.kind === 'bear') sculpted = buildBearSculpture();
  else if (spec.kind === 'swan') sculpted = buildSwanSculpture();
  else if (spec.kind === 'owl') sculpted = buildOwlSculpture();
  else sculpted = buildFoxSculpture();
  sculptureGroup.add(sculpted);
  sculptureGroup.position.y = 0.37;
  sculptureGroup.scale.setScalar(0.55); // grows gracefully to 1.0 as revealed!
  sculptureGroup.visible = false;
  group.add(sculptureGroup);

  // Uplight illuminating the revealed crystal ice sculpture
  const uplight = new THREE.PointLight(0x88d4ff, 0, 6.2, 1.5);
  uplight.position.set(0, 1.15, 0);
  group.add(uplight);

  // Buried snow cap covering the sculpture until all 8 ring segments are cleared
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf2f7fc,
    roughness: 0.9,
    metalness: 0.02,
  });
  const snowCap = new THREE.Mesh(new THREE.SphereGeometry(1.18, 12, 10), snowMat);
  snowCap.scale.set(1.05, 0.92, 1.05);
  snowCap.position.y = 0.56;
  snowCap.castShadow = true;
  snowCap.receiveShadow = true;
  group.add(snowCap);

  // 8 precision snow-drift wedge segments ringing the plinth
  const segments: THREE.Mesh[] = [];
  const segCount = 8;
  const ringDist = 1.62;
  for (let i = 0; i < segCount; i++) {
    const a = (i / segCount) * Math.PI * 2;
    const segMat = new THREE.MeshStandardMaterial({
      color: 0xeef5fc,
      emissive: 0x3b76a8,
      emissiveIntensity: 0.14,
      roughness: 0.86,
      metalness: 0.04,
    });
    const seg = new THREE.Mesh(new THREE.SphereGeometry(0.56, 9, 7), segMat);
    seg.scale.set(1.15, 0.52, 0.95);
    seg.position.set(Math.cos(a) * ringDist, 0.2, Math.sin(a) * ringDist);
    seg.rotation.y = -a;
    seg.castShadow = true;
    seg.receiveShadow = true;
    group.add(seg);
    segments.push(seg);
  }

  // Floating icy diamond crystal beacon above unrevealed landmark
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({
      color: 0xc2eeff,
      emissive: 0x5cc5ff,
      emissiveIntensity: 1.15,
      roughness: 0.15,
      metalness: 0.45,
    })
  );
  marker.position.y = 2.25;
  group.add(marker);

  return {
    spec,
    group,
    sculptureGroup,
    snowCap,
    segments,
    segmentCleared: new Array(segCount).fill(false),
    segmentClean: new Array(segCount).fill(false),
    marker,
    plinthRing,
    uplight,
    revealed: false,
    revealProgress: 0,
    cleanRatio: 0,
    radius: ringDist,
    baseRadius: 0.98,
  };
}
