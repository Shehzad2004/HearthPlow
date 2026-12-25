import * as THREE from 'three';
import {
  BLADE_STYLES,
  PAINTS,
  type BladeStyleId,
  type PaintId,
  type PlowCustomization,
  type TopperId,
} from '../types';
import { createContactShadowTexture, createSoftGlowTexture } from '../textures';

export interface PlowRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bladePivot: THREE.Group;
  bladeGroup: THREE.Group;
  bladeMesh: THREE.Mesh | null;
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  topperGroup: THREE.Group;
  headlightMats: THREE.MeshStandardMaterial[];
  beaconMats: THREE.MeshStandardMaterial[];
  headlightLight: THREE.SpotLight;
  headlightCone: THREE.Mesh;
  beaconLight: THREE.PointLight;
  exhaustTip: THREE.Object3D;
  melterRing: THREE.Mesh;
  applyCustomization: (cust: PlowCustomization, bladeWidthLv: number, melterLv: number) => void;
  setNightFactor: (night: number, elapsed: number) => void;
}

function createClassicBladeGeo(): THREE.BufferGeometry {
  // Curved scoop cross-section extruded along X
  const shape = new THREE.Shape();
  shape.moveTo(-0.18, 0);
  shape.quadraticCurveTo(0.08, 0.25, -0.04, 0.56);
  shape.lineTo(-0.12, 0.56);
  shape.quadraticCurveTo(-0.01, 0.26, -0.25, 0.03);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.9,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Rotate so length is along X and scoop opens toward +Z
  geo.translate(0, 0, -0.95);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createVBladeGeo(): THREE.BufferGeometry {
  // Angular snow-splitting V wedge blade built as two angled wings
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.28);
  shape.lineTo(0.98, -0.18);
  shape.lineTo(0.98, -0.34);
  shape.lineTo(0, 0.06);
  shape.lineTo(-0.98, -0.34);
  shape.lineTo(-0.98, -0.18);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.58,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createWheel(tireMat: THREE.Material, rimMat: THREE.Material, hubMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 16), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  tire.receiveShadow = true;
  g.add(tire);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.255, 12), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 8), hubMat);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);

  // Chunky tread lugs so spinning reads clearly
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.06), tireMat);
    lug.position.set(0, Math.sin(a) * 0.31, Math.cos(a) * 0.31);
    lug.rotation.x = -a;
    g.add(lug);
  }
  return g;
}

export function buildSnowplow(initialCust: PlowCustomization, bladeWidthLv: number, melterLv: number): PlowRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Grounding contact shadow beneath truck
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 3.3),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Shared materials with crisp roughness/metalness contrast
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.78, metalness: 0.35 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.92, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.28, metalness: 0.8 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5134, roughness: 0.82, metalness: 0.04 });
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xc84b3e,
    roughness: 0.34,
    metalness: 0.12,
    clearcoat: 0.72,
    clearcoatRoughness: 0.22,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf0b86e,
    roughness: 0.32,
    metalness: 0.45,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ec4dc,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.82,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x8b99aa,
    roughness: 0.34,
    metalness: 0.72,
  });

  // 1. Primary Chassis frame (bottom-center grounded above wheel radius)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 2.15), chassisMat);
  chassis.position.set(0, 0.36, -0.05);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Heavy front bumper + tow hooks
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.2, 0.22), chassisMat);
  bumper.position.set(0, 0.42, 1.06);
  bumper.castShadow = true;
  bodyGroup.add(bumper);

  // Rear bumper
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 0.16), chassisMat);
  rearBumper.position.set(0, 0.38, -1.14);
  bodyGroup.add(rearBumper);

  // 2. Hood & Engine Nose (forward = +Z)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.44, 0.76), paintMat);
  hood.position.set(0, 0.67, 0.62);
  hood.castShadow = true;
  hood.receiveShadow = true;
  bodyGroup.add(hood);

  // Chrome/brass grille slats
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.08), chassisMat);
  grille.position.set(0, 0.64, 1.0);
  bodyGroup.add(grille);
  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.09), accentMat);
    slat.position.set(0, 0.64 + i * 0.08, 1.01);
    bodyGroup.add(slat);
  }

  // 3. Cozy Rounded Cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.74, 0.88), paintMat);
  cab.position.set(0, 1.02, -0.02);
  cab.castShadow = true;
  cab.receiveShadow = true;
  bodyGroup.add(cab);

  // Roof cap slightly overhanging for cozy toy silhouette
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.96), accentMat);
  roof.position.set(0, 1.42, -0.02);
  roof.castShadow = true;
  bodyGroup.add(roof);

  // Subtle belt stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 1.56), accentMat);
  stripe.position.set(0, 0.74, 0.2);
  bodyGroup.add(stripe);

  // Windshield (front) + side windows + rear window
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.42, 0.08), glassMat);
  windshield.position.set(0, 1.08, 0.42);
  windshield.rotation.x = -0.14;
  bodyGroup.add(windshield);

  const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.56), glassMat);
  sideWinL.position.set(0.61, 1.09, 0.0);
  bodyGroup.add(sideWinL);
  const sideWinR = sideWinL.clone();
  sideWinR.position.x = -0.61;
  bodyGroup.add(sideWinR);

  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.3, 0.06), glassMat);
  rearWin.position.set(0, 1.1, -0.45);
  bodyGroup.add(rearWin);

  // Side mirrors
  [-0.74, 0.74].forEach((sx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), chassisMat);
    arm.position.set(sx * 0.9, 1.03, 0.3);
    bodyGroup.add(arm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.12), chassisMat);
    mirror.position.set(sx, 1.05, 0.3);
    bodyGroup.add(mirror);
  });

  // 4. Rear Cargo Bed + Cozy Firewood / Salt Hopper
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.72), woodMat);
  bedFloor.position.set(0, 0.53, -0.78);
  bedFloor.receiveShadow = true;
  bodyGroup.add(bedFloor);

  // Side bed rails
  [-0.56, 0.56].forEach((sx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.72), paintMat);
    rail.position.set(sx, 0.7, -0.78);
    rail.castShadow = true;
    bodyGroup.add(rail);
  });
  const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.34, 0.1), paintMat);
  tailgate.position.set(0, 0.7, -1.1);
  tailgate.castShadow = true;
  bodyGroup.add(tailgate);

  // Salt hopper mound in cargo bed
  const saltHopper = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 0.36, 4),
    new THREE.MeshStandardMaterial({ color: 0xe6e1d4, roughness: 0.9, metalness: 0.0 })
  );
  saltHopper.rotation.y = Math.PI / 4;
  saltHopper.position.set(0, 0.75, -0.76);
  bodyGroup.add(saltHopper);

  // 5. Exhaust Stack + Puff Anchor
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.85, 8), rimMat);
  stack.position.set(-0.68, 1.12, -0.38);
  stack.castShadow = true;
  bodyGroup.add(stack);
  const stackCap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.06, 8), chassisMat);
  stackCap.position.set(-0.68, 1.56, -0.38);
  bodyGroup.add(stackCap);
  const exhaustTip = new THREE.Object3D();
  exhaustTip.position.set(-0.68, 1.62, -0.38);
  bodyGroup.add(exhaustTip);

  // 6. Headlights & Taillights
  const headlightMats: THREE.MeshStandardMaterial[] = [];
  [-0.44, 0.44].forEach((sx) => {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), chassisMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(sx, 0.65, 1.0);
    bodyGroup.add(bezel);

    const hMat = new THREE.MeshStandardMaterial({
      color: 0xfff5d9,
      emissive: 0xffd27a,
      emissiveIntensity: 0.8,
      roughness: 0.15,
    });
    headlightMats.push(hMat);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), hMat);
    lens.position.set(sx, 0.65, 1.045);
    bodyGroup.add(lens);

    // Warm red taillight
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.1, 0.05),
      new THREE.MeshStandardMaterial({
        color: 0xff4b42,
        emissive: 0xd92626,
        emissiveIntensity: 0.7,
        roughness: 0.25,
      })
    );
    tail.position.set(sx, 0.68, -1.16);
    bodyGroup.add(tail);
  });

  // Real warm headlight glow cone on the snow ahead (visible mainly at dusk/night)
  const coneTex = createSoftGlowTexture();
  const headlightCone = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 5.2),
    new THREE.MeshBasicMaterial({
      map: coneTex,
      color: 0xffdca2,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );
  headlightCone.rotation.x = -Math.PI / 2;
  headlightCone.position.set(0, 0.11, 3.15);
  root.add(headlightCone);

  const headlightLight = new THREE.SpotLight(0xffe1a6, 0, 12, Math.PI / 4, 0.65, 1.4);
  headlightLight.position.set(0, 0.9, 1.0);
  headlightLight.target.position.set(0, 0.1, 5.2);
  root.add(headlightLight);
  root.add(headlightLight.target);

  // 7. Roof Topper Mount (swappable!)
  const topperGroup = new THREE.Group();
  topperGroup.position.set(0, 1.47, -0.02);
  bodyGroup.add(topperGroup);
  const beaconMats: THREE.MeshStandardMaterial[] = [];
  const beaconLight = new THREE.PointLight(0xffb44c, 0, 6.5, 1.6);
  beaconLight.position.set(0, 1.85, 0);
  bodyGroup.add(beaconLight);

  // 8. Front Plow Hydraulic Arms & Articulated Blade
  const bladePivot = new THREE.Group();
  bladePivot.position.set(0, 0.02, 1.16);
  root.add(bladePivot);

  [-0.36, 0.36].forEach((sx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.56), chassisMat);
    arm.position.set(sx, 0.32, 0.22);
    arm.rotation.x = 0.2;
    arm.castShadow = true;
    bladePivot.add(arm);
  });

  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.04, 0.48);
  bladePivot.add(bladeGroup);

  const classicGeo = createClassicBladeGeo();
  const vBladeGeo = createVBladeGeo();
  let bladeMesh: THREE.Mesh | null = null;

  // 9. Four Chunky Wheels (front wheels steer)
  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wheelPositions: Array<[number, number, boolean]> = [
    [-0.68, 0.62, true],
    [0.68, 0.62, true],
    [-0.68, -0.72, false],
    [0.68, -0.72, false],
  ];

  wheelPositions.forEach(([wx, wz, isFront]) => {
    const wheel = createWheel(tireMat, rimMat, chassisMat);
    if (isFront) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0.32, wz);
      pivot.add(wheel);
      root.add(pivot);
      frontWheelPivots.push(pivot);
    } else {
      wheel.position.set(wx, 0.32, wz);
      root.add(wheel);
    }
    wheels.push(wheel);
  });

  // 10. Subtle Snow Melter heated underglow ring
  const melterRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.38, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffa852,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  melterRing.rotation.x = -Math.PI / 2;
  melterRing.position.y = 0.08;
  root.add(melterRing);

  const rebuildTopper = (topper: TopperId) => {
    while (topperGroup.children.length > 0) {
      topperGroup.remove(topperGroup.children[0]);
    }
    beaconMats.length = 0;

    if (topper === 'beacon') {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 0.16), chassisMat);
      bar.position.y = 0.04;
      topperGroup.add(bar);
      [-0.26, 0.26].forEach((bx) => {
        const bMat = new THREE.MeshStandardMaterial({
          color: 0xffb347,
          emissive: 0xff8c1a,
          emissiveIntensity: 1.4,
          roughness: 0.2,
        });
        beaconMats.push(bMat);
        const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 12), bMat);
        dome.position.set(bx, 0.13, 0);
        topperGroup.add(dome);
      });
    } else if (topper === 'pineTree') {
      // Cute mini frosted pine strapped sideways/upright to roof!
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.08, 0.24, 6),
        new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.9 })
      );
      trunk.position.y = 0.12;
      topperGroup.add(trunk);

      const treeMat = new THREE.MeshStandardMaterial({ color: 0x2f6045, roughness: 0.85 });
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.9 });
      [0.34, 0.56, 0.74].forEach((y, i) => {
        const rad = 0.34 - i * 0.085;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, 0.34, 7), treeMat);
        cone.position.y = y;
        cone.castShadow = true;
        topperGroup.add(cone);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.65, 0.14, 7), snowMat);
        cap.position.y = y + 0.11;
        topperGroup.add(cap);
      });
      // Warm tiny star on top
      const starMat = new THREE.MeshStandardMaterial({
        color: 0xffe296,
        emissive: 0xffb84d,
        emissiveIntensity: 1.2,
        roughness: 0.3,
      });
      beaconMats.push(starMat);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), starMat);
      star.position.y = 0.96;
      topperGroup.add(star);
    } else {
      // Cozy brass lantern rack
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.58), chassisMat);
      rack.position.y = 0.03;
      topperGroup.add(rack);
      [
        [-0.32, -0.14],
        [0.32, -0.14],
        [0, 0.14],
      ].forEach(([lx, lz]) => {
        const frame = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.11, 0.24, 6),
          new THREE.MeshStandardMaterial({ color: 0x7e5f34, metalness: 0.7, roughness: 0.35 })
        );
        frame.position.set(lx, 0.16, lz);
        topperGroup.add(frame);
        const lMat = new THREE.MeshStandardMaterial({
          color: 0xffe6b3,
          emissive: 0xffa640,
          emissiveIntensity: 1.5,
          roughness: 0.15,
        });
        beaconMats.push(lMat);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.15, 6), lMat);
        core.position.set(lx, 0.16, lz);
        topperGroup.add(core);
      });
    }
  };

  const rebuildBlade = (styleId: BladeStyleId, bladeWidthLv: number) => {
    while (bladeGroup.children.length > 0) {
      bladeGroup.remove(bladeGroup.children[0]);
    }
    const def = BLADE_STYLES.find((b) => b.id === styleId) ?? BLADE_STYLES[0];
    bladeMat.color.set(def.hex);
    bladeMat.metalness = def.metalness;
    bladeMat.roughness = def.roughness;

    const geo = styleId === 'vblade' ? vBladeGeo : classicGeo;
    bladeMesh = new THREE.Mesh(geo, bladeMat);
    const widthScale = 1 + (bladeWidthLv - 1) * 0.22;
    bladeMesh.scale.set(widthScale, 1, 1);
    bladeMesh.castShadow = true;
    bladeMesh.receiveShadow = true;
    bladeGroup.add(bladeMesh);

    // High-visibility warm accent edge strip along the bottom scraper
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(1.92 * widthScale, 0.07, 0.06),
      accentMat
    );
    strip.position.set(0, 0.06, styleId === 'vblade' ? 0.12 : 0.1);
    bladeGroup.add(strip);

    // Cute side marker flags so blade width reads clearly from isometric view
    [-0.95 * widthScale, 0.95 * widthScale].forEach((fx) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6), accentMat);
      pole.position.set(fx, 0.65, styleId === 'vblade' ? -0.18 : 0.02);
      bladeGroup.add(pole);
      const knob = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xff8c42, emissive: 0xff7029, emissiveIntensity: 0.4 })
      );
      knob.position.set(fx, 1.0, styleId === 'vblade' ? -0.18 : 0.02);
      bladeGroup.add(knob);
    });
  };

  const rig: PlowRig = {
    root,
    bodyGroup,
    bladePivot,
    bladeGroup,
    bladeMesh,
    wheels,
    frontWheelPivots,
    topperGroup,
    headlightMats,
    beaconMats,
    headlightLight,
    headlightCone,
    beaconLight,
    exhaustTip,
    melterRing,
    applyCustomization(cust, lvBlade, lvMelter) {
      const paint = PAINTS.find((p) => p.id === cust.paint) ?? PAINTS[0];
      paintMat.color.set(paint.hex);
      accentMat.color.set(paint.accentHex);
      rebuildBlade(cust.bladeStyle, lvBlade);
      rebuildTopper(cust.topper);
      // Melter ring subtly widens & brightens with level
      const ringMat = melterRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = lvMelter > 1 ? 0.11 + (lvMelter - 1) * 0.045 : 0;
      const s = 0.92 + (lvMelter - 1) * 0.12;
      melterRing.scale.set(s, s, 1);
    },
    setNightFactor(night, elapsed) {
      const hEmit = 0.55 + night * 2.1;
      headlightMats.forEach((m) => (m.emissiveIntensity = hEmit));
      const coneMat = headlightCone.material as THREE.MeshBasicMaterial;
      coneMat.opacity = night * 0.34;
      headlightLight.intensity = night * 5.2;

      const gentleWave = 0.85 + 0.35 * Math.sin(elapsed * 3.8);
      beaconMats.forEach((m) => (m.emissiveIntensity = (0.7 + night * 1.45) * gentleWave));
      beaconLight.intensity = night * 1.65 * gentleWave;
    },
  };

  rig.applyCustomization(initialCust, bladeWidthLv, melterLv);
  return rig;
}
