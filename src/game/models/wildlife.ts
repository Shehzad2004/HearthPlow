import * as THREE from 'three';
import { createContactShadowTexture } from '../textures';

export type WildlifeSpecies = 'fox' | 'bunny' | 'reindeer' | 'penguin';

export interface WildlifeActor {
  species: WildlifeSpecies;
  group: THREE.Group;
  body: THREE.Group;
  tail?: THREE.Object3D;
  head?: THREE.Object3D;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  wanderRadius: number;
  targetX: number;
  targetZ: number;
  facing: number;
  phase: number;
  pauseTimer: number;
  hopHeight: number;
  hopVel: number;
  befriended: boolean;
  joyTimer: number;
}

const shadowTex = createContactShadowTexture();

function addShadow(parent: THREE.Group, scale = 0.7): void {
  const s = new THREE.Mesh(
    new THREE.PlaneGeometry(scale, scale),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  s.rotation.x = -Math.PI / 2;
  s.position.y = 0.03;
  parent.add(s);
}

function buildFox(): { group: THREE.Group; body: THREE.Group; tail: THREE.Object3D; head: THREE.Object3D } {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  addShadow(group, 0.85);

  const furMat = new THREE.MeshStandardMaterial({ color: 0xd46b34, roughness: 0.82 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf4ede2, roughness: 0.86 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2422, roughness: 0.75 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.3, 0.62), furMat);
  torso.position.set(0, 0.34, 0);
  torso.castShadow = true;
  body.add(torso);

  // Cream chest ruff
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.16), creamMat);
  chest.position.set(0, 0.3, 0.3);
  body.add(chest);

  // 4 slender legs
  [
    [-0.12, 0.2],
    [0.12, 0.2],
    [-0.12, -0.2],
    [0.12, -0.2],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), darkMat);
    leg.position.set(lx, 0.11, lz);
    leg.castShadow = true;
    body.add(leg);
  });

  // Head group
  const head = new THREE.Group();
  head.position.set(0, 0.52, 0.28);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.3), furMat);
  skull.castShadow = true;
  head.add(skull);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 4), creamMat);
  snout.rotation.x = Math.PI / 2;
  snout.rotation.y = Math.PI / 4;
  snout.position.set(0, -0.04, 0.22);
  head.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), darkMat);
  nose.position.set(0, -0.02, 0.31);
  head.add(nose);

  [-0.09, 0.09].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), darkMat);
    eye.position.set(ex, 0.04, 0.155);
    head.add(eye);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.18, 4), furMat);
    ear.position.set(ex * 1.15, 0.2, -0.02);
    head.add(ear);
  });

  // Fluffy bushy tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.38, -0.32);
  body.add(tail);
  const tailBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.44), furMat);
  tailBase.position.set(0, 0.05, -0.2);
  tailBase.rotation.x = 0.28;
  tailBase.castShadow = true;
  tail.add(tailBase);
  const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.16), creamMat);
  tailTip.position.set(0, 0.12, -0.44);
  tail.add(tailTip);

  return { group, body, tail, head };
}

function buildBunny(): { group: THREE.Group; body: THREE.Group; head: THREE.Object3D } {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  addShadow(group, 0.56);

  const furMat = new THREE.MeshStandardMaterial({ color: 0xf4f0ea, roughness: 0.9 });
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xe6a5ab, roughness: 0.8 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x262223, roughness: 0.7 });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), furMat);
  torso.scale.set(0.95, 0.88, 1.15);
  torso.position.set(0, 0.2, 0);
  torso.castShadow = true;
  body.add(torso);

  const puffTail = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), furMat);
  puffTail.position.set(0, 0.18, -0.25);
  body.add(puffTail);

  const head = new THREE.Group();
  head.position.set(0, 0.36, 0.17);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), furMat);
  skull.castShadow = true;
  head.add(skull);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), pinkMat);
  nose.position.set(0, -0.01, 0.15);
  head.add(nose);

  [-0.065, 0.065].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), darkMat);
    eye.position.set(ex, 0.03, 0.125);
    head.add(eye);
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.18, 4, 6), furMat);
    ear.position.set(ex * 1.1, 0.2, -0.02);
    ear.rotation.z = ex > 0 ? -0.18 : 0.18;
    ear.castShadow = true;
    head.add(ear);
  });

  return { group, body, head };
}

function buildReindeer(): { group: THREE.Group; body: THREE.Group; head: THREE.Object3D; tail: THREE.Object3D } {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  addShadow(group, 1.05);

  const coatMat = new THREE.MeshStandardMaterial({ color: 0x8b6246, roughness: 0.85 });
  const ruffMat = new THREE.MeshStandardMaterial({ color: 0xe6dac8, roughness: 0.88 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0xc2ab8d, roughness: 0.72 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x26201c, roughness: 0.7 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.88), coatMat);
  torso.position.set(0, 0.68, 0);
  torso.castShadow = true;
  body.add(torso);

  const ruff = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.26), ruffMat);
  ruff.position.set(0, 0.72, 0.38);
  body.add(ruff);

  [
    [-0.16, 0.32],
    [0.16, 0.32],
    [-0.16, -0.32],
    [0.16, -0.32],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.48, 0.09), darkMat);
    leg.position.set(lx, 0.24, lz);
    leg.castShadow = true;
    body.add(leg);
  });

  const head = new THREE.Group();
  head.position.set(0, 1.08, 0.48);
  body.add(head);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.24), coatMat);
  neck.position.set(0, -0.18, -0.08);
  neck.rotation.x = 0.22;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.4), coatMat);
  skull.position.set(0, 0.04, 0.06);
  skull.castShadow = true;
  head.add(skull);

  // Cute warm red/berry nose accent!
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xd14b3f, roughness: 0.45 })
  );
  nose.position.set(0, 0.02, 0.28);
  head.add(nose);

  [-0.11, 0.11].forEach((ax) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), darkMat);
    eye.position.set(ax, 0.08, 0.17);
    head.add(eye);

    // Antler stem + branch
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.42, 6), antlerMat);
    stem.position.set(ax * 1.15, 0.32, -0.02);
    stem.rotation.z = ax > 0 ? -0.42 : 0.42;
    stem.castShadow = true;
    head.add(stem);

    const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.2, 5), antlerMat);
    tine.position.set(ax * 1.9, 0.36, 0.06);
    tine.rotation.x = 0.7;
    head.add(tine);
  });

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.16), ruffMat);
  tail.position.set(0, 0.74, -0.48);
  body.add(tail);

  return { group, body, head, tail };
}

function buildPenguin(): { group: THREE.Group; body: THREE.Group; head: THREE.Object3D } {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  addShadow(group, 0.52);

  const darkMat = new THREE.MeshStandardMaterial({ color: 0x243140, roughness: 0.6 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.78 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xe88e35, roughness: 0.55 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xc94a3f, roughness: 0.86 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.28, 6, 10), darkMat);
  torso.position.set(0, 0.32, 0);
  torso.castShadow = true;
  body.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 10), whiteMat);
  belly.scale.set(0.85, 1.15, 0.55);
  belly.position.set(0, 0.28, 0.11);
  body.add(belly);

  // Cute tiny knit scarf!
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.04, 6, 12), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 0.44, 0);
  body.add(scarf);

  const head = new THREE.Group();
  head.position.set(0, 0.5, 0);
  body.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 4), orangeMat);
  beak.rotation.x = Math.PI / 2;
  beak.rotation.y = Math.PI / 4;
  beak.position.set(0, 0.01, 0.19);
  head.add(beak);

  [-0.06, 0.06].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), darkMat);
    eye.position.set(ex, 0.06, 0.15);
    head.add(eye);
  });

  // Flippers
  [-0.2, 0.2].forEach((fx) => {
    const flip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.12), darkMat);
    flip.position.set(fx, 0.28, 0);
    flip.rotation.z = fx > 0 ? -0.35 : 0.35;
    body.add(flip);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.14), orangeMat);
    foot.position.set(fx * 0.45, 0.02, 0.06);
    body.add(foot);
  });

  return { group, body, head };
}

export function spawnWildlife(
  species: WildlifeSpecies,
  homeX: number,
  homeZ: number,
  wanderRadius = 2.0
): WildlifeActor {
  let parts: { group: THREE.Group; body: THREE.Group; tail?: THREE.Object3D; head?: THREE.Object3D };
  if (species === 'fox') parts = buildFox();
  else if (species === 'bunny') parts = buildBunny();
  else if (species === 'reindeer') parts = buildReindeer();
  else parts = buildPenguin();

  parts.group.position.set(homeX, 0.04, homeZ);
  return {
    species,
    group: parts.group,
    body: parts.body,
    tail: parts.tail,
    head: parts.head,
    x: homeX,
    z: homeZ,
    homeX,
    homeZ,
    wanderRadius,
    targetX: homeX,
    targetZ: homeZ,
    facing: Math.random() * Math.PI * 2,
    phase: Math.random() * Math.PI * 2,
    pauseTimer: Math.random() * 2,
    hopHeight: 0,
    hopVel: 0,
    befriended: false,
    joyTimer: 0,
  };
}

export function updateWildlifeActor(actor: WildlifeActor, dt: number, elapsed: number): void {
  actor.phase += dt;

  // Joy hop decay
  if (actor.joyTimer > 0) {
    actor.joyTimer = Math.max(0, actor.joyTimer - dt);
  }
  actor.hopHeight += actor.hopVel * dt;
  actor.hopVel -= 14 * dt;
  if (actor.hopHeight < 0) {
    actor.hopHeight = 0;
    actor.hopVel = actor.joyTimer > 0.25 ? 4.2 : 0;
  }

  // Autonomous cozy wander inside home patch
  const dx = actor.targetX - actor.x;
  const dz = actor.targetZ - actor.z;
  const dist = Math.hypot(dx, dz);

  if (dist < 0.25) {
    actor.pauseTimer -= dt;
    if (actor.pauseTimer <= 0) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * actor.wanderRadius;
      actor.targetX = actor.homeX + Math.cos(a) * r;
      actor.targetZ = actor.homeZ + Math.sin(a) * r;
      actor.pauseTimer = 1.6 + Math.random() * 2.8;
    }
    // Gentle idle animation
    if (actor.species === 'penguin') {
      actor.body.rotation.z = Math.sin(elapsed * 2.8 + actor.phase) * 0.05;
    } else if (actor.species === 'fox' && actor.tail) {
      actor.tail.rotation.y = Math.sin(elapsed * 4.5 + actor.phase) * 0.35;
    } else if (actor.species === 'bunny' && actor.head) {
      actor.head.rotation.x = Math.sin(elapsed * 3.5 + actor.phase) * 0.08;
    }
  } else {
    const speed =
      actor.species === 'bunny' ? 0.9 : actor.species === 'penguin' ? 0.65 : actor.species === 'fox' ? 1.15 : 0.72;
    const step = Math.min(dist, speed * dt);
    actor.x += (dx / dist) * step;
    actor.z += (dz / dist) * step;
    const desiredFacing = Math.atan2(dx, dz);
    let diff = desiredFacing - actor.facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    actor.facing += diff * Math.min(1, dt * 6);

    if (actor.species === 'bunny') {
      actor.body.position.y = Math.abs(Math.sin(elapsed * 8.5 + actor.phase)) * 0.14;
    } else if (actor.species === 'penguin') {
      actor.body.rotation.z = Math.sin(elapsed * 9 + actor.phase) * 0.16;
      actor.body.position.y = Math.abs(Math.sin(elapsed * 9 + actor.phase)) * 0.03;
    } else {
      actor.body.position.y = Math.abs(Math.sin(elapsed * 7 + actor.phase)) * 0.04;
      if (actor.tail) actor.tail.rotation.y = Math.sin(elapsed * 7 + actor.phase) * 0.42;
    }
  }

  actor.group.position.set(actor.x, 0.04 + actor.hopHeight, actor.z);
  actor.group.rotation.y = actor.facing;
  if (actor.joyTimer > 0) {
    actor.group.rotation.y += Math.sin(elapsed * 14) * 0.25;
  }
}
