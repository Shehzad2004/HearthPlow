import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  DISTRICTS,
  TRAILS,
  type DistrictId,
  type FloatingCallout,
  type GamePhase,
  type HudSnapshot,
  type PlowCustomization,
  type TimePreset,
  type UpgradeLevels,
} from './types';
import {
  SNOW_GRID_N,
  WORLD_PLAY_SIZE,
  buildDistrictBaseTexture,
  type RoadMaskData,
} from './textures';
import { buildSnowplow, type PlowRig } from './models/plow';
import { buildDistrictWorld, type WorldBuildResult } from './models/world';
import { updateWildlifeActor } from './models/wildlife';
import { buildLandmarkDrift, type LandmarkDrift } from './models/sculptures';
import { CozyAudioEngine } from './audio';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  age: number;
  maxAge: number;
  color: THREE.Color;
  gravity: number;
  kind: 'snow' | 'smoke' | 'sparkle';
}

interface DriftNode {
  x: number;
  z: number;
  cleared: boolean;
  mesh: THREE.Group;
}

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onCoinsEarned: (amount: number, snowDelta: number, friendsDelta: number, landmarksDelta?: number) => void;
  onDistrictCleared: (districtId: DistrictId, score: number, bonusCoins: number) => void;
  onCallout: (callout: FloatingCallout) => void;
}

const SNOW_VERTS = 64; // 64x64 vertex grid for smooth carving

const _tmpV = new THREE.Vector3();
const _tmpDummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();

// Precomputed day-night palette keyframes (t in 0..1)
const SKY_KEYS = [
  { t: 0.0, sky: new THREE.Color(0xd2c4d9), key: new THREE.Color(0xffb58a), keyI: 1.55, hemiSky: new THREE.Color(0x9ab4e0), hemiGnd: new THREE.Color(0x7c7b91), hemiI: 0.85, night: 0.42 },
  { t: 0.25, sky: new THREE.Color(0xcde0f0), key: new THREE.Color(0xfff0d4), keyI: 2.05, hemiSky: new THREE.Color(0xaad2fa), hemiGnd: new THREE.Color(0x8a9eb2), hemiI: 1.0, night: 0.0 },
  { t: 0.56, sky: new THREE.Color(0xe3c2ad), key: new THREE.Color(0xffa65c), keyI: 1.85, hemiSky: new THREE.Color(0x8ba2d4), hemiGnd: new THREE.Color(0x7a6c7a), hemiI: 0.85, night: 0.32 },
  { t: 0.78, sky: new THREE.Color(0x1b273e), key: new THREE.Color(0x7ea4de), keyI: 0.92, hemiSky: new THREE.Color(0x3a537e), hemiGnd: new THREE.Color(0x1e2636), hemiI: 0.62, night: 1.0 },
  { t: 1.0, sky: new THREE.Color(0xd2c4d9), key: new THREE.Color(0xffb58a), keyI: 1.55, hemiSky: new THREE.Color(0x9ab4e0), hemiGnd: new THREE.Color(0x7c7b91), hemiI: 0.85, night: 0.42 },
];

const _skyC = new THREE.Color();
const _keyC = new THREE.Color();
const _hemiSkyC = new THREE.Color();
const _hemiGndC = new THREE.Color();

function sampleDayNight(t: number) {
  const tt = ((t % 1) + 1) % 1;
  let a = SKY_KEYS[0];
  let b = SKY_KEYS[1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (tt >= SKY_KEYS[i].t && tt <= SKY_KEYS[i + 1].t) {
      a = SKY_KEYS[i];
      b = SKY_KEYS[i + 1];
      break;
    }
  }
  const f = (tt - a.t) / Math.max(0.0001, b.t - a.t);
  const s = f * f * (3 - 2 * f);
  _skyC.copy(a.sky).lerp(b.sky, s);
  _keyC.copy(a.key).lerp(b.key, s);
  _hemiSkyC.copy(a.hemiSky).lerp(b.hemiSky, s);
  _hemiGndC.copy(a.hemiGnd).lerp(b.hemiGnd, s);
  return {
    sky: _skyC,
    key: _keyC,
    keyI: THREE.MathUtils.lerp(a.keyI, b.keyI, s),
    hemiSky: _hemiSkyC,
    hemiGnd: _hemiGndC,
    hemiI: THREE.MathUtils.lerp(a.hemiI, b.hemiI, s),
    night: THREE.MathUtils.lerp(a.night, b.night, s),
  };
}

export class HearthplowEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  public audio: CozyAudioEngine;

  private isSoftwareGl = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.OrthographicCamera;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;

  private groundMesh: THREE.Mesh | null = null;
  private snowMesh: THREE.Mesh | null = null;
  private snowDepth: Float32Array = new Float32Array(SNOW_GRID_N * SNOW_GRID_N);
  private initialSnowCells = 1;
  private clearedSnowCells = 0;
  private roadMask: RoadMaskData | null = null;

  private world: WorldBuildResult | null = null;
  private plow!: PlowRig;
  private drifts: DriftNode[] = [];
  private driftsGroup = new THREE.Group();
  private landmarks: LandmarkDrift[] = [];
  private landmarksGroup = new THREE.Group();

  // Falling ambient snowflakes
  private snowFlakes!: THREE.Points;
  private flakePositions!: Float32Array;
  private flakeSpeeds!: Float32Array;

  // Pooled particles (snow spray, chimney smoke, sparkles)
  private particles: Particle[] = [];
  private particleMesh!: THREE.InstancedMesh;
  private maxParticles = 240;

  // State
  private phase: GamePhase = 'title';
  private districtId: DistrictId = 'pinebrook';
  private upgrades: UpgradeLevels;
  private customization: PlowCustomization;

  // Truck kinematics
  private plowX = -3.8;
  private plowZ = 2.0;
  private plowAngle = Math.PI * 0.5;
  private plowSpeed = 0;
  private steerVisual = 0;
  private wheelSpin = 0;
  private bodyRoll = 0;
  private bodyPitch = 0;
  private boost = 1.0;
  private boosting = false;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private zoomLevel = 1.0;

  // Score & combo
  private score = 0;
  private coins = 0;
  private combo = 1;
  private comboJuice = 0; // 0..1
  private comboPoints = 0;
  private bestCombo = 1;
  private elapsedSeconds = 0;
  private totalTime = 0;
  private driftsCleared = 0;
  private wildlifeBefriended = 0;
  private landmarksCleared = 0;
  private districtVictorySent = false;
  private lastBonusCoins = 0;
  private pendingCoinAccum = 0;
  private pendingSnowAccum = 0;
  private pendingLandmarkAccum = 0;
  private coinFlushTimer = 0;

  // Day-night cycle
  private timeOfDay = 0.24; // Starts at crisp cozy daylight
  private timePreset: TimePreset = 'auto';

  // Camera tracking
  private camTargetX = 0;
  private camTargetZ = 0;
  private camFrustum = 16.5;

  // Input state
  private held = new Set<string>();
  private pointerDown = false;
  private pointerVecX = 0;
  private pointerVecZ = 0;
  private smokeTimer = 0;
  private exhaustTimer = 0;
  private calloutId = 1;

  // Loop
  private frameId = 0;
  private lastFrameMs = 0;
  private hudEmitTimer = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialDistrict: DistrictId,
    initialUpgrades: UpgradeLevels,
    initialCust: PlowCustomization,
    initialCoins: number,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.districtId = initialDistrict;
    this.upgrades = { ...initialUpgrades };
    this.customization = { ...initialCust };
    this.coins = initialCoins;
    this.callbacks = callbacks;
    this.audio = new CozyAudioEngine();

    this.initRendererAndScene();
    this.loadDistrict(this.districtId, false);
    this.bindEvents();

    this.lastFrameMs = performance.now();
    this.emitHud();
    this.tick();
  }

  private initRendererAndScene(): void {
    // Detect software WebGL strictly from renderer string
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    this.container.appendChild(this.renderer.domElement);

    // WebGL context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcde0f0);
    this.fog = new THREE.FogExp2(0xcde0f0, 0.0145);
    this.scene.fog = this.fog;

    // Mandatory studio environment map for crisp metal & clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // True isometric OrthographicCamera
    const aspect = w / Math.max(1, h);
    const fs = this.camFrustum;
    this.camera = new THREE.OrthographicCamera((-fs * aspect) / 2, (fs * aspect) / 2, fs / 2, -fs / 2, 0.5, 160);
    this.camera.position.set(22, 20, 22);
    this.camera.lookAt(0, 0, 0);

    // 3-point warm/cool outdoor rig
    this.hemiLight = new THREE.HemisphereLight(0xaad2fa, 0x8a9eb2, 1.0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff0d4, 2.05);
    this.keyLight.position.set(18, 28, 12);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.left = -22;
    this.keyLight.shadow.camera.right = 22;
    this.keyLight.shadow.camera.top = 22;
    this.keyLight.shadow.camera.bottom = -22;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 70;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x9bc4f2, 0.48);
    this.rimLight.position.set(-16, 14, -18);
    this.scene.add(this.rimLight);

    // Extended surrounding alpine snowfield so world blends seamlessly into fog
    const outerSnow = new THREE.Mesh(
      new THREE.CircleGeometry(90, 48),
      new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.94, metalness: 0.0 })
    );
    outerSnow.rotation.x = -Math.PI / 2;
    outerSnow.position.y = -0.03;
    outerSnow.receiveShadow = true;
    this.scene.add(outerSnow);

    // Build reusable snowplow rig
    this.plow = buildSnowplow(this.customization, this.upgrades.bladeWidth, this.upgrades.melter);
    this.scene.add(this.plow.root);
    this.scene.add(this.driftsGroup);
    this.scene.add(this.landmarksGroup);

    // Pooled instanced particle system
    const pGeo = new THREE.IcosahedronGeometry(0.14, 0);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.0,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
        age: 0,
        maxAge: 1,
        color: new THREE.Color(0xffffff),
        gravity: 9.8,
        kind: 'snow',
      });
      _tmpDummy.position.set(0, -50, 0);
      _tmpDummy.scale.set(0, 0, 0);
      _tmpDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _tmpDummy.matrix);
      this.particleMesh.setColorAt(i, _tmpColor.setHex(0xffffff));
    }

    // Ambient falling snowflakes
    const flakeCount = 380;
    this.flakePositions = new Float32Array(flakeCount * 3);
    this.flakeSpeeds = new Float32Array(flakeCount);
    for (let i = 0; i < flakeCount; i++) {
      this.flakePositions[i * 3] = (Math.random() - 0.5) * 44;
      this.flakePositions[i * 3 + 1] = Math.random() * 18;
      this.flakePositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
      this.flakeSpeeds[i] = 0.8 + Math.random() * 1.1;
    }
    const flakeGeo = new THREE.BufferGeometry();
    flakeGeo.setAttribute('position', new THREE.BufferAttribute(this.flakePositions, 3));
    const flakeMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.14,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.snowFlakes = new THREE.Points(flakeGeo, flakeMat);
    this.scene.add(this.snowFlakes);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public loadDistrict(districtId: DistrictId, resetRunState = true): void {
    this.districtId = districtId;
    const def = DISTRICTS.find((d) => d.id === districtId) ?? DISTRICTS[0];

    // Clean previous world & meshes
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world = null;
    }
    if (this.groundMesh) {
      this.scene.remove(this.groundMesh);
      this.groundMesh.geometry.dispose();
      (this.groundMesh.material as THREE.Material).dispose();
      this.groundMesh = null;
    }
    if (this.snowMesh) {
      this.scene.remove(this.snowMesh);
      this.snowMesh.geometry.dispose();
      (this.snowMesh.material as THREE.Material).dispose();
      this.snowMesh = null;
    }
    while (this.driftsGroup.children.length > 0) {
      this.driftsGroup.remove(this.driftsGroup.children[0]);
    }
    this.drifts = [];
    while (this.landmarksGroup.children.length > 0) {
      this.landmarksGroup.remove(this.landmarksGroup.children[0]);
    }
    this.landmarks = [];

    // Build cobblestone/pond base texture + query mask
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const { texture, roughnessMap, mask } = buildDistrictBaseTexture(districtId, maxAniso);
    this.roadMask = mask;

    const baseGeo = new THREE.PlaneGeometry(WORLD_PLAY_SIZE, WORLD_PLAY_SIZE);
    const baseMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughnessMap,
      roughness: 0.86,
      metalness: 0.04,
    });
    this.groundMesh = new THREE.Mesh(baseGeo, baseMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = 0.0;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // Populate logical snow depth grid
    this.initialSnowCells = 0;
    this.clearedSnowCells = 0;
    for (let gz = 0; gz < SNOW_GRID_N; gz++) {
      for (let gx = 0; gx < SNOW_GRID_N; gx++) {
        const idx = gz * SNOW_GRID_N + gx;
        const wx = ((gx + 0.5) / SNOW_GRID_N - 0.5) * WORLD_PLAY_SIZE;
        const wz = ((gz + 0.5) / SNOW_GRID_N - 0.5) * WORLD_PLAY_SIZE;
        if (mask.isPondAt(wx, wz)) {
          this.snowDepth[idx] = 0;
        } else if (mask.snowableCells[idx]) {
          // Crisp uniform fresh blanket with subtle organic undulation
          const wave = 0.88 + Math.sin(wx * 0.45) * 0.07 + Math.cos(wz * 0.52) * 0.06;
          this.snowDepth[idx] = Math.min(1.05, wave * (0.94 + Math.random() * 0.1));
          this.initialSnowCells++;
        } else {
          // Cozy meadow snow surrounding roads
          this.snowDepth[idx] = 0.65 + Math.random() * 0.25;
        }
      }
    }

    // Build sculpted heightfield mesh (64x64 vertices)
    const snowGeo = new THREE.PlaneGeometry(WORLD_PLAY_SIZE, WORLD_PLAY_SIZE, SNOW_VERTS - 1, SNOW_VERTS - 1);
    snowGeo.rotateX(-Math.PI / 2);
    const colors = new Float32Array(SNOW_VERTS * SNOW_VERTS * 3);
    snowGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const snowMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
      flatShading: false,
    });
    this.snowMesh = new THREE.Mesh(snowGeo, snowMat);
    this.snowMesh.receiveShadow = true;
    this.scene.add(this.snowMesh);

    // Build village structures, pines, lanterns, wildlife
    this.world = buildDistrictWorld(districtId, maxAniso);
    this.scene.add(this.world.group);

    // Spawn sparkling heavy snowdrift mounds
    const driftMat = new THREE.MeshStandardMaterial({
      color: 0xf4f8fc,
      roughness: 0.88,
      metalness: 0.04,
    });
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xffd27a,
      emissive: 0xff9f38,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.6,
    });

    this.world.driftPositions.forEach((dp) => {
      const dg = new THREE.Group();
      dg.position.set(dp.x, 0, dp.z);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 7), driftMat);
      mound.scale.set(1.25, 0.42, 1.15);
      mound.position.y = 0.22;
      mound.castShadow = true;
      mound.receiveShadow = true;
      dg.add(mound);

      const lump = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 6), driftMat);
      lump.position.set(0.55, 0.22, -0.3);
      lump.scale.set(1.0, 0.55, 1.0);
      dg.add(lump);

      // Floating warm golden diamond indicator gently bobbing above drift
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), gemMat);
      star.position.set(0, 1.18, 0);
      star.name = 'driftStar';
      dg.add(star);

      this.driftsGroup.add(dg);
      this.drifts.push({ x: dp.x, z: dp.z, cleared: false, mesh: dg });
    });

    // Spawn special landmark snowdrifts hiding carved ice sculptures
    this.world.landmarkSpecs.forEach((spec) => {
      const lm = buildLandmarkDrift(spec);
      this.landmarksGroup.add(lm.group);
      this.landmarks.push(lm);
      // Small inner plinth collider so the truck gracefully orbits while trimming the ring
      this.world!.colliders.push({ x: spec.x, z: spec.z, r: lm.baseRadius });
    });

    // Place snowplow on clean starting spot
    if (districtId === 'pinebrook') {
      this.plowX = -0.8;
      this.plowZ = 1.4;
      this.plowAngle = Math.PI * 0.5;
    } else if (districtId === 'lantern') {
      this.plowX = -6.0;
      this.plowZ = 0.0;
      this.plowAngle = Math.PI * 0.5;
    } else {
      this.plowX = -9.6;
      this.plowZ = 7.2;
      this.plowAngle = Math.PI * 0.5;
    }
    this.plowSpeed = 0;
    this.camTargetX = this.plowX;
    this.camTargetZ = this.plowZ;

    // Carve initial landing pad under truck so cobblestones welcome the player immediately
    this.carveSnowAt(this.plowX, this.plowZ, 1.4, 0, true);
    this.rebuildSnowMesh();

    if (resetRunState || this.phase === 'title') {
      this.score = 0;
      this.combo = 1;
      this.comboJuice = 0;
      this.comboPoints = 0;
      this.bestCombo = 1;
      this.elapsedSeconds = 0;
      this.driftsCleared = 0;
      this.wildlifeBefriended = 0;
      this.landmarksCleared = 0;
      this.boost = 1.0;
      this.districtVictorySent = false;
      this.lastBonusCoins = def.clearBonus;
    }
    this.emitHud();
  }

  public startGame(): void {
    this.audio.unlock();
    this.phase = 'playing';
    this.emitHud();
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase !== 'playing') {
      this.held.clear();
      this.pointerDown = false;
      this.audio.updatePlowCrunch(0, 0);
      if (this.pendingCoinAccum > 0 || this.pendingSnowAccum > 0 || this.pendingLandmarkAccum > 0) {
        this.callbacks.onCoinsEarned(this.pendingCoinAccum, this.pendingSnowAccum, 0, this.pendingLandmarkAccum);
        this.pendingCoinAccum = 0;
        this.pendingSnowAccum = 0;
        this.pendingLandmarkAccum = 0;
        this.coinFlushTimer = 0;
      }
    }
    this.emitHud();
  }

  public restartDistrict(): void {
    this.audio.unlock();
    this.loadDistrict(this.districtId, true);
    this.phase = 'playing';
    this.emitHud();
  }

  public setTimePreset(preset: TimePreset): void {
    this.timePreset = preset;
    if (preset === 'dawn') this.timeOfDay = 0.02;
    else if (preset === 'day') this.timeOfDay = 0.25;
    else if (preset === 'golden') this.timeOfDay = 0.56;
    else if (preset === 'night') this.timeOfDay = 0.8;
    this.emitHud();
  }

  public syncProgression(coins: number, upgrades: UpgradeLevels, customization: PlowCustomization): void {
    this.coins = coins;
    this.upgrades = { ...upgrades };
    this.customization = { ...customization };
    this.plow.applyCustomization(this.customization, this.upgrades.bladeWidth, this.upgrades.melter);
    this.emitHud();
  }

  public toggleMute(muted: boolean): void {
    this.audio.unlock();
    this.audio.setMuted(muted);
  }

  public setVolumes(musicVol: number, sfxVol: number): void {
    this.audio.setVolumes(musicVol, sfxVol);
  }

  private sampleSnowAt(wx: number, wz: number): number {
    const fx = ((wx + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * SNOW_GRID_N;
    const fz = ((wz + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * SNOW_GRID_N;
    const gx = THREE.MathUtils.clamp(Math.floor(fx), 0, SNOW_GRID_N - 1);
    const gz = THREE.MathUtils.clamp(Math.floor(fz), 0, SNOW_GRID_N - 1);
    return this.snowDepth[gz * SNOW_GRID_N + gx];
  }

  private carveSnowAt(wx: number, wz: number, radius: number, speedNorm: number, silent = false): number {
    if (!this.roadMask) return 0;
    const cellSize = WORLD_PLAY_SIZE / SNOW_GRID_N;
    const cx = ((wx + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * SNOW_GRID_N;
    const cz = ((wz + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * SNOW_GRID_N;
    const rCells = Math.ceil(radius / cellSize) + 1;

    let amountCleared = 0;
    let newlyClearedRoad = 0;

    for (let dz = -rCells; dz <= rCells; dz++) {
      for (let dx = -rCells; dx <= rCells; dx++) {
        const gx = Math.floor(cx) + dx;
        const gz = Math.floor(cz) + dz;
        if (gx < 0 || gx >= SNOW_GRID_N || gz < 0 || gz >= SNOW_GRID_N) continue;
        const cellX = ((gx + 0.5) / SNOW_GRID_N - 0.5) * WORLD_PLAY_SIZE;
        const cellZ = ((gz + 0.5) / SNOW_GRID_N - 0.5) * WORLD_PLAY_SIZE;
        const d = Math.hypot(cellX - wx, cellZ - wz);
        if (d > radius) continue;

        const idx = gz * SNOW_GRID_N + gx;
        const cur = this.snowDepth[idx];
        if (cur <= 0.01) continue;

        const isRoad = this.roadMask.snowableCells[idx];
        // Clear cleanly inside blade swath
        const strength = THREE.MathUtils.smoothstep(radius, 0, d) * 0.95 + 0.35;
        const next = Math.max(0, cur - strength);
        const diff = cur - next;
        this.snowDepth[idx] = next < 0.14 ? 0 : next;

        if (isRoad) {
          amountCleared += diff;
          if (cur > 0.14 && this.snowDepth[idx] === 0) {
            newlyClearedRoad++;
          }
        } else if (!this.roadMask.isPondAt(cellX, cellZ)) {
          // Smaller visual satisfaction if plowing over meadow edges
          amountCleared += diff * 0.18;
        }
      }
    }

    if (newlyClearedRoad > 0) {
      this.clearedSnowCells += newlyClearedRoad;
      if (!silent) {
        const coinBonusMult = 1 + (this.upgrades.comboHeater - 1) * 0.2;
        const baseScore = newlyClearedRoad * 6 * this.combo;
        const coinGain = Math.max(1, Math.round(newlyClearedRoad * 0.9 * (1 + (this.combo - 1) * 0.15) * coinBonusMult));
        this.score += baseScore;
        this.coins += coinGain;
        this.pendingCoinAccum += coinGain;
        this.pendingSnowAccum += newlyClearedRoad;

        // Combo progression
        const heaterWindow = 1 + (this.upgrades.comboHeater - 1) * 0.22;
        this.comboJuice = Math.min(1.0, this.comboJuice + 0.22 * heaterWindow);
        this.comboPoints += newlyClearedRoad;
        const nextTier =
          this.comboPoints >= 180 ? 12 :
          this.comboPoints >= 120 ? 8 :
          this.comboPoints >= 75 ? 5 :
          this.comboPoints >= 40 ? 3 :
          this.comboPoints >= 16 ? 2 : 1;
        if (nextTier > this.combo) {
          this.combo = nextTier;
          this.bestCombo = Math.max(this.bestCombo, this.combo);
          this.spawnCalloutAtWorld(wx, 1.3, wz, `${this.combo}× COMBO`, '#ffd17a');
        }
        this.audio.playSnowChime(this.combo);
        this.boost = Math.min(1.0, this.boost + newlyClearedRoad * 0.012);
      }
    }

    if (amountCleared > 0.08 && !silent) {
      // Throw fluffy snow spray out from the blade edges
      const sideX = Math.cos(this.plowAngle);
      const sideZ = -Math.sin(this.plowAngle);
      const trailDef = TRAILS.find((t) => t.id === this.customization.trail) ?? TRAILS[0];
      const sprays = Math.min(6, Math.ceil(amountCleared * 2.5));
      for (let i = 0; i < sprays; i++) {
        const s = Math.random() > 0.5 ? 1 : -1;
        const useGold = trailDef.id === 'golden' && Math.random() > 0.55;
        this.spawnParticle(
          'snow',
          wx + sideX * s * (0.4 + Math.random() * 0.65),
          0.32 + Math.random() * 0.22,
          wz + sideZ * s * (0.4 + Math.random() * 0.65),
          sideX * s * (1.8 + speedNorm * 2.8) + (Math.random() - 0.5) * 0.9,
          2.1 + Math.random() * 1.9 + speedNorm * 1.4,
          sideZ * s * (1.8 + speedNorm * 2.8) + (Math.random() - 0.5) * 0.9,
          0.85 + Math.random() * 0.85,
          0.42 + Math.random() * 0.28,
          useGold ? 0xffd284 : 0xf4f8fc,
          9.5
        );
      }
    }

    return amountCleared;
  }

  private rebuildSnowMesh(): void {
    if (!this.snowMesh) return;
    const geo = this.snowMesh.geometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col = geo.attributes.color as THREE.BufferAttribute;

    for (let vz = 0; vz < SNOW_VERTS; vz++) {
      for (let vx = 0; vx < SNOW_VERTS; vx++) {
        const i = vz * SNOW_VERTS + vx;
        const wx = pos.getX(i);
        const wz = pos.getZ(i);

        // Bilinear sample from snowDepth grid for velvety curved edges
        const fx = THREE.MathUtils.clamp(((wx + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * SNOW_GRID_N - 0.5, 0, SNOW_GRID_N - 1.001);
        const fz = THREE.MathUtils.clamp(((wz + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * SNOW_GRID_N - 0.5, 0, SNOW_GRID_N - 1.001);
        const x0 = Math.floor(fx);
        const z0 = Math.floor(fz);
        const tx = fx - x0;
        const tz = fz - z0;
        const d00 = this.snowDepth[z0 * SNOW_GRID_N + x0];
        const d10 = this.snowDepth[z0 * SNOW_GRID_N + x0 + 1];
        const d01 = this.snowDepth[(z0 + 1) * SNOW_GRID_N + x0];
        const d11 = this.snowDepth[(z0 + 1) * SNOW_GRID_N + x0 + 1];
        const depth = (d00 * (1 - tx) + d10 * tx) * (1 - tz) + (d01 * (1 - tx) + d11 * tx) * tz;

        // Sink cleanly below base cobblestone plane when cleared (zero Z-fighting!)
        const y = depth < 0.08 ? -0.065 : depth * 0.34 - 0.015;
        pos.setY(i, y);

        // Crisp cool-blue shadows in crevices, bright pure snow on ridges
        const shade = THREE.MathUtils.clamp(depth / 1.05, 0, 1);
        col.setXYZ(
          i,
          0.83 + shade * 0.14,
          0.88 + shade * 0.10,
          0.95 + shade * 0.04
        );
      }
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    geo.computeVertexNormals();
  }

  private spawnParticle(
    kind: Particle['kind'],
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    scale: number,
    maxAge: number,
    hex: number,
    gravity: number
  ): void {
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.kind = kind;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.scale = scale;
        p.age = 0;
        p.maxAge = maxAge;
        p.color.setHex(hex);
        p.gravity = gravity;
        return;
      }
    }
  }

  private spawnCalloutAtWorld(wx: number, wy: number, wz: number, text: string, color: string): void {
    _tmpV.set(wx, wy, wz);
    _tmpV.project(this.camera);
    const xPct = (_tmpV.x * 0.5 + 0.5) * 100;
    const yPct = (-_tmpV.y * 0.5 + 0.5) * 100;
    this.callbacks.onCallout({
      id: this.calloutId++,
      text,
      x: THREE.MathUtils.clamp(xPct, 12, 88),
      y: THREE.MathUtils.clamp(yPct, 14, 82),
      color,
      life: 1.0,
    });
  }

  private updateLighting(dt: number): void {
    if (this.timePreset === 'auto') {
      // Relaxing full day-night loop every ~140 seconds
      this.timeOfDay = (this.timeOfDay + dt * 0.0072) % 1;
    }

    const rig = sampleDayNight(this.timeOfDay);
    this.scene.background = rig.sky;
    this.fog.color.copy(rig.sky);

    // Sun/moon arc across the village
    const angle = this.timeOfDay * Math.PI * 2 + 0.4;
    this.keyLight.position.set(
      Math.cos(angle) * 22,
      14 + Math.max(4, Math.sin(angle) * 18),
      Math.sin(angle) * 18 + 8
    );
    this.keyLight.color.copy(rig.key);
    this.keyLight.intensity = rig.keyI;

    this.hemiLight.color.copy(rig.hemiSky);
    this.hemiLight.groundColor.copy(rig.hemiGnd);
    this.hemiLight.intensity = rig.hemiI;

    this.rimLight.intensity = 0.36 + rig.night * 0.25;

    // Warm cabin windows & village lanterns awaken at twilight/night
    if (this.world) {
      const glow = 0.55 + rig.night * 2.15;
      this.world.windowMats.forEach((m) => (m.emissiveIntensity = glow));
      this.world.lanternMats.forEach((m) => (m.emissiveIntensity = 0.75 + rig.night * 2.1));
      this.world.heroLights.forEach((l) => (l.intensity = 0.25 + rig.night * 4.2));
    }
    for (const lm of this.landmarks) {
      if (lm.revealed) {
        const isPerfect = lm.cleanRatio >= 0.75;
        lm.uplight.color.setHex(isPerfect ? 0xffd180 : 0x8cd9ff);
        lm.uplight.intensity = (1.1 + rig.night * 3.4) * lm.revealProgress;
      }
    }
    this.plow.setNightFactor(rig.night, this.totalTime);
  }

  private updateGameplay(dt: number): void {
    // 1. Gather desired movement direction in **screen-aligned isometric XZ plane**
    // Because camera sits at (+X, +Y, +Z) looking at (0,0,0):
    //   Screen UP    = (-1, -1) normalized
    //   Screen RIGHT = ( 1, -1) normalized
    let inputX = 0;
    let inputZ = 0;
    if (this.held.has('KeyW') || this.held.has('ArrowUp')) { inputX -= 1; inputZ -= 1; }
    if (this.held.has('KeyS') || this.held.has('ArrowDown')) { inputX += 1; inputZ += 1; }
    if (this.held.has('KeyA') || this.held.has('ArrowLeft')) { inputX -= 1; inputZ += 1; }
    if (this.held.has('KeyD') || this.held.has('ArrowRight')) { inputX += 1; inputZ -= 1; }

    if (this.pointerDown && Math.hypot(this.pointerVecX, this.pointerVecZ) > 0.08) {
      inputX = this.pointerVecX;
      inputZ = this.pointerVecZ;
    }

    const inputMag = Math.hypot(inputX, inputZ);
    const wantsBoost = this.held.has('Space') || this.held.has('ShiftLeft') || this.held.has('ShiftRight');

    const engineMult = 1 + (this.upgrades.engine - 1) * 0.14;
    const turboDur = 2.0 + (this.upgrades.turbo - 1) * 0.55;
    const wasBoosting = this.boosting;
    this.boosting = wantsBoost && inputMag > 0.1 && this.boost > 0.06;

    if (this.boosting) {
      if (!wasBoosting) this.audio.playBoost();
      this.boost = Math.max(0, this.boost - dt / turboDur);
    } else {
      this.boost = Math.min(1, this.boost + dt * (0.22 + (this.upgrades.turbo - 1) * 0.04));
    }

    const maxSpeed = 6.2 * engineMult * (this.boosting ? 1.48 : 1.0);
    const targetSpeed = inputMag > 0.05 ? maxSpeed * Math.min(1, inputMag) : 0;

    // Silky acceleration & snow drag damping
    const accelLambda = targetSpeed > this.plowSpeed ? 6.5 : 8.2;
    this.plowSpeed = THREE.MathUtils.damp(this.plowSpeed, targetSpeed, accelLambda, dt);

    let turnDelta = 0;
    if (inputMag > 0.05) {
      const desiredAngle = Math.atan2(inputX, inputZ);
      let diff = desiredAngle - this.plowAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate = (this.boosting ? 7.2 : 6.2) * dt;
      const step = THREE.MathUtils.clamp(diff, -turnRate, turnRate);
      this.plowAngle += step;
      turnDelta = THREE.MathUtils.clamp(diff, -1, 1);
    }

    // Move plow forward
    const vx = Math.sin(this.plowAngle) * this.plowSpeed;
    const vz = Math.cos(this.plowAngle) * this.plowSpeed;
    this.plowX += vx * dt;
    this.plowZ += vz * dt;

    // Soft outer play bounds
    const maxR = 12.6;
    this.plowX = THREE.MathUtils.clamp(this.plowX, -maxR, maxR);
    this.plowZ = THREE.MathUtils.clamp(this.plowZ, -maxR, maxR);

    // Gentle circle collision against cabins, gazebo, pine trees, lanterns, pond
    if (this.world) {
      const plowRad = 0.88;
      for (const col of this.world.colliders) {
        const dx = this.plowX - col.x;
        const dz = this.plowZ - col.z;
        const dist = Math.hypot(dx, dz);
        const minDist = plowRad + col.r;
        if (dist < minDist && dist > 0.0001) {
          const push = minDist - dist;
          this.plowX += (dx / dist) * push;
          this.plowZ += (dz / dist) * push;
          this.plowSpeed *= 0.84;
        }
      }
    }

    // 2. Carve snow directly in front of blade + optional heated Snow Melter aura
    const bladeDist = 1.48;
    const bladeX = this.plowX + Math.sin(this.plowAngle) * bladeDist;
    const bladeZ = this.plowZ + Math.cos(this.plowAngle) * bladeDist;
    const bladeRadius = 1.0 + (this.upgrades.bladeWidth - 1) * 0.24;
    const speedNorm = THREE.MathUtils.clamp(this.plowSpeed / 8.5, 0, 1);

    let cleared = 0;
    if (this.plowSpeed > 0.25) {
      cleared = this.carveSnowAt(bladeX, bladeZ, bladeRadius, speedNorm);
      // Slight extra clearing right under front tires
      cleared += this.carveSnowAt(this.plowX, this.plowZ, bladeRadius * 0.72, speedNorm) * 0.35;
    }

    if (this.upgrades.melter > 1) {
      cleared += this.carveSnowAt(this.plowX, this.plowZ, 1.05 + (this.upgrades.melter - 1) * 0.22, speedNorm * 0.4);
    }

    if (cleared > 0.01) {
      this.rebuildSnowMesh();
    }

    // Audio snow crunch modulation
    const depthHere = this.sampleSnowAt(bladeX, bladeZ);
    const crunchIntensity = this.plowSpeed > 0.35 ? Math.min(1, cleared * 0.65 + depthHere * speedNorm * 0.55) : 0;
    this.audio.updatePlowCrunch(crunchIntensity, speedNorm);

    // 3. Heavy Snowdrift clearing check
    for (const drift of this.drifts) {
      if (drift.cleared) continue;
      // Gently bob floating golden indicator star
      const star = drift.mesh.getObjectByName('driftStar');
      if (star) {
        star.position.y = 1.15 + Math.sin(this.totalTime * 3.2 + drift.x) * 0.14;
        star.rotation.y += dt * 1.6;
      }

      const d = Math.hypot(bladeX - drift.x, bladeZ - drift.z);
      if (d < bladeRadius + 0.72) {
        drift.cleared = true;
        drift.mesh.visible = false;
        this.driftsCleared++;
        const bonusCoins = Math.round((45 + (this.upgrades.comboHeater - 1) * 10) * (1 + (this.combo - 1) * 0.15));
        const bonusScore = 180 * this.combo;
        this.score += bonusScore;
        this.coins += bonusCoins;
        this.pendingCoinAccum += bonusCoins;
        this.comboJuice = 1.0;
        this.boost = Math.min(1, this.boost + 0.35);
        this.hitstopTimer = 0.04; // Tactile 40ms impact hitstop!
        this.shakeIntensity = 0.38;
        this.audio.playDriftBurst();
        this.spawnCalloutAtWorld(drift.x, 1.4, drift.z, `DRIFT +${bonusCoins}`, '#ffd27a');

        for (let k = 0; k < 22; k++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 2.0 + Math.random() * 4.2;
          this.spawnParticle(
            'sparkle',
            drift.x,
            0.55,
            drift.z,
            Math.cos(a) * sp,
            3.2 + Math.random() * 3.4,
            Math.sin(a) * sp,
            0.9 + Math.random() * 0.8,
            0.6 + Math.random() * 0.35,
            k % 3 === 0 ? 0xffd175 : 0xf4f8fc,
            9.2
          );
        }
      }
    }

    // 3b. Landmark snowdrift precision clearing -> reveals carved ice sculptures!
    for (const lm of this.landmarks) {
      if (!lm.revealed) {
        // Gently bob floating crystal snowflake beacon
        lm.marker.position.y = 2.25 + Math.sin(this.totalTime * 2.6 + lm.spec.x) * 0.16;
        lm.marker.rotation.y += dt * 1.4;

        let clearedCount = 0;
        let cleanCount = 0;
        for (let i = 0; i < lm.segments.length; i++) {
          if (lm.segmentCleared[i]) {
            clearedCount++;
            if (lm.segmentClean[i]) cleanCount++;
            continue;
          }
          const a = (i / lm.segments.length) * Math.PI * 2;
          const sx = lm.spec.x + Math.cos(a) * lm.radius;
          const sz = lm.spec.z + Math.sin(a) * lm.radius;
          const d = Math.hypot(bladeX - sx, bladeZ - sz);
          if (d < bladeRadius + 0.36 && this.plowSpeed > 0.22) {
            lm.segmentCleared[i] = true;
            // Precision pass: gentle carving speed without turbo slam
            const isClean = !this.boosting && this.plowSpeed < 6.4;
            lm.segmentClean[i] = isClean;
            lm.segments[i].visible = false;
            clearedCount++;
            if (isClean) cleanCount++;

            const progress = clearedCount / lm.segments.length;
            this.audio.playPrecisionCarve(progress);
            // Shrink buried snow cap subtly as you uncover the pedestal rim
            const capScale = 1.0 - progress * 0.42;
            lm.snowCap.scale.set(1.05 * capScale, 0.92 * capScale, 1.05 * capScale);
            lm.snowCap.position.y = 0.56 - progress * 0.14;

            for (let k = 0; k < 8; k++) {
              const pa = Math.random() * Math.PI * 2;
              this.spawnParticle(
                'sparkle',
                sx,
                0.35,
                sz,
                Math.cos(pa) * 1.9,
                2.2 + Math.random() * 1.8,
                Math.sin(pa) * 1.9,
                0.7,
                0.48,
                isClean ? 0xb4ebff : 0xf4f8fc,
                7.8
              );
            }
          }
        }

        // All 8 segments cleared -> unveil the carved ice sculpture!
        if (clearedCount === lm.segments.length) {
          lm.revealed = true;
          lm.cleanRatio = cleanCount / lm.segments.length;
          lm.snowCap.visible = false;
          lm.marker.visible = false;
          lm.sculptureGroup.visible = true;
          this.landmarksCleared++;
          this.pendingLandmarkAccum++;

          const perfect = lm.cleanRatio >= 0.75;
          const fine = lm.cleanRatio >= 0.4;
          const bonusCoins = perfect ? 220 : fine ? 150 : 100;
          const tier = perfect ? 'PERFECT' : fine ? 'FINE' : 'REVEALED';
          this.score += (perfect ? 520 : fine ? 340 : 220) * this.combo;
          this.coins += bonusCoins;
          this.pendingCoinAccum += bonusCoins;
          this.comboJuice = 1.0;
          this.boost = 1.0;
          this.hitstopTimer = 0.055;
          this.shakeIntensity = 0.42;
          this.audio.playSculptureReveal(perfect);

          // Highlight plinth ring in warm gold for Perfect precision
          const ringMat = lm.plinthRing.material as THREE.MeshStandardMaterial;
          if (perfect) {
            ringMat.color.setHex(0xffd27a);
            ringMat.emissive.setHex(0xffa83c);
            ringMat.emissiveIntensity = 0.85;
          } else {
            ringMat.color.setHex(0x8cd9ff);
            ringMat.emissive.setHex(0x3ba6de);
            ringMat.emissiveIntensity = 0.5;
          }

          this.spawnCalloutAtWorld(
            lm.spec.x,
            2.1,
            lm.spec.z,
            `${tier}! ${lm.spec.name} +${bonusCoins}`,
            perfect ? '#ffd27a' : '#b2ebff'
          );

          for (let k = 0; k < 28; k++) {
            const pa = (k / 28) * Math.PI * 2;
            const sp = 2.0 + Math.random() * 4.4;
            this.spawnParticle(
              'sparkle',
              lm.spec.x,
              0.9,
              lm.spec.z,
              Math.cos(pa) * sp,
              3.5 + Math.random() * 3.8,
              Math.sin(pa) * sp,
              0.95 + Math.random() * 0.65,
              0.85 + Math.random() * 0.35,
              perfect && k % 2 === 0 ? 0xffd27a : 0xbef0ff,
              6.8
            );
          }
        }
      } else {
        // Smooth sculptural rise & gentle glint after unveiling
        if (lm.revealProgress < 1) {
          lm.revealProgress = Math.min(1, lm.revealProgress + dt * 2.2);
          const eased = 1 - Math.pow(1 - lm.revealProgress, 3);
          lm.sculptureGroup.scale.setScalar(0.55 + eased * 0.45);
          lm.sculptureGroup.position.y = 0.25 + eased * 0.12;
        }
        lm.sculptureGroup.rotation.y += dt * 0.22;
      }
    }

    // 4. Wildlife befriending check
    if (this.world) {
      for (const critter of this.world.wildlife) {
        const d = Math.hypot(this.plowX - critter.x, this.plowZ - critter.z);
        if (!critter.befriended && d < 2.8) {
          critter.befriended = true;
          critter.joyTimer = 1.9;
          critter.hopVel = 4.6;
          this.wildlifeBefriended++;
          const bonus = 55;
          this.score += bonus * this.combo;
          this.coins += bonus;
          this.pendingCoinAccum += bonus;
          this.comboJuice = 1.0;
          this.audio.playWildlifeChirp();
          this.callbacks.onCoinsEarned(0, 0, 1);
          const name =
            critter.species === 'fox' ? 'FOX' :
            critter.species === 'bunny' ? 'BUNNY' :
            critter.species === 'reindeer' ? 'REINDEER' : 'PENGUIN';
          this.spawnCalloutAtWorld(critter.x, 1.45, critter.z, `${name} +${bonus} ♥`, '#ffb8c6');

          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            this.spawnParticle(
              'sparkle',
              critter.x,
              0.7,
              critter.z,
              Math.cos(a) * 1.9,
              2.8 + Math.random() * 2.1,
              Math.sin(a) * 1.9,
              0.75,
              0.7,
              k % 2 === 0 ? 0xffa8be : 0xffe09c,
              5.5
            );
          }
        }
      }
    }

    // 5. Combo drain timer
    if (this.comboJuice > 0) {
      const drainRate = 0.34 / (1 + (this.upgrades.comboHeater - 1) * 0.25);
      this.comboJuice = Math.max(0, this.comboJuice - drainRate * dt);
      if (this.comboJuice === 0) {
        this.combo = 1;
        this.comboPoints = 0;
      }
    }

    // 6. Update truck visual kinematics (squash, roll, wheel spin, steering)
    this.steerVisual = THREE.MathUtils.damp(this.steerVisual, turnDelta * 0.45, 10, dt);
    this.wheelSpin += this.plowSpeed * dt * 2.2;
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, -turnDelta * speedNorm * 0.085, 9, dt);
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, this.boosting ? -0.055 : cleared > 0.02 ? 0.025 : 0, 8, dt);

    this.plow.root.position.set(this.plowX, 0, this.plowZ);
    this.plow.root.rotation.y = this.plowAngle;
    this.plow.bodyGroup.rotation.z = this.bodyRoll;
    this.plow.bodyGroup.rotation.x = this.bodyPitch;
    this.plow.bladePivot.rotation.y = this.steerVisual * 0.35;

    this.plow.wheels.forEach((w) => (w.rotation.x = this.wheelSpin));
    this.plow.frontWheelPivots.forEach((p) => (p.rotation.y = this.steerVisual));

    // Exhaust vapor puffs
    this.exhaustTimer -= dt;
    if (this.exhaustTimer <= 0) {
      this.exhaustTimer = this.boosting ? 0.05 : 0.14;
      this.plow.exhaustTip.getWorldPosition(_tmpV);
      this.spawnParticle(
        'smoke',
        _tmpV.x,
        _tmpV.y,
        _tmpV.z,
        (Math.random() - 0.5) * 0.4,
        1.1 + Math.random() * 0.5,
        (Math.random() - 0.5) * 0.4,
        this.boosting ? 0.85 : 0.52,
        0.55,
        this.boosting ? 0xffd79e : 0xe8edf2,
        -0.6
      );
    }

    // Flush coins periodically to React save
    this.coinFlushTimer += dt;
    if (this.coinFlushTimer > 0.65 && (this.pendingCoinAccum > 0 || this.pendingSnowAccum > 0 || this.pendingLandmarkAccum > 0)) {
      this.callbacks.onCoinsEarned(this.pendingCoinAccum, this.pendingSnowAccum, 0, this.pendingLandmarkAccum);
      this.pendingCoinAccum = 0;
      this.pendingSnowAccum = 0;
      this.pendingLandmarkAccum = 0;
      this.coinFlushTimer = 0;
    }

    // Check district clear victory
    this.elapsedSeconds += dt;
    const def = DISTRICTS.find((d) => d.id === this.districtId) ?? DISTRICTS[0];
    const pct = this.clearedSnowCells / Math.max(1, this.initialSnowCells);
    if (!this.districtVictorySent && pct >= def.clearTarget) {
      this.districtVictorySent = true;
      this.lastBonusCoins = def.clearBonus;
      this.coins += def.clearBonus;
      this.score += def.clearBonus * 4;
      this.audio.playVictory();
      this.audio.updatePlowCrunch(0, 0);
      this.phase = 'victory';
      if (this.pendingCoinAccum > 0 || this.pendingSnowAccum > 0 || this.pendingLandmarkAccum > 0) {
        this.callbacks.onCoinsEarned(this.pendingCoinAccum, this.pendingSnowAccum, 0, this.pendingLandmarkAccum);
        this.pendingCoinAccum = 0;
        this.pendingSnowAccum = 0;
        this.pendingLandmarkAccum = 0;
      }
      this.callbacks.onDistrictCleared(this.districtId, this.score, def.clearBonus);
      this.emitHud();
    }
  }

  private updateAmbientEffects(dt: number): void {
    // Update wildlife cozy wandering
    if (this.world) {
      for (const actor of this.world.wildlife) {
        updateWildlifeActor(actor, dt, this.totalTime);
      }

      // Chimney smoke puffs
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.28;
        const tip = this.world.chimneyTips[Math.floor(Math.random() * this.world.chimneyTips.length)];
        if (tip) {
          this.spawnParticle(
            'smoke',
            tip.x + (Math.random() - 0.5) * 0.14,
            tip.y,
            tip.z + (Math.random() - 0.5) * 0.14,
            0.35 + Math.random() * 0.2,
            0.95 + Math.random() * 0.4,
            -0.2 + (Math.random() - 0.5) * 0.2,
            0.85 + Math.random() * 0.45,
            2.4,
            0xeef2f6,
            -0.18
          );
        }
      }
    }

    // Gentle falling snowflakes
    const arr = this.flakePositions;
    for (let i = 0; i < this.flakeSpeeds.length; i++) {
      const sp = this.flakeSpeeds[i];
      arr[i * 3 + 1] -= sp * dt;
      arr[i * 3] += Math.sin(this.totalTime * 0.6 + i) * 0.35 * dt + 0.45 * dt;
      if (arr[i * 3 + 1] < 0) {
        arr[i * 3 + 1] = 18;
        arr[i * 3] = (Math.random() - 0.5) * 44;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 44;
      }
    }
    this.snowFlakes.geometry.attributes.position.needsUpdate = true;

    // Update pooled instanced particles
    let dirtyColor = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        _tmpDummy.position.set(0, -50, 0);
        _tmpDummy.scale.set(0, 0, 0);
        _tmpDummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _tmpDummy.matrix);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'snow' && p.y < 0.05) {
        p.y = 0.05;
        p.vy *= -0.25;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      const lifeRatio = 1 - p.age / p.maxAge;
      const sc = p.kind === 'smoke' ? p.scale * (1 + p.age * 0.85) * lifeRatio : p.scale * lifeRatio;
      _tmpDummy.position.set(p.x, p.y, p.z);
      _tmpDummy.rotation.set(p.age * 2, p.age * 3, 0);
      _tmpDummy.scale.setScalar(Math.max(0.001, sc));
      _tmpDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _tmpDummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
      dirtyColor = true;
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (dirtyColor && this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateCamera(dt: number): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);

    if (this.phase === 'title') {
      // Atmospheric slow scenic orbit framing the cozy village
      const orbitA = this.totalTime * 0.14;
      const dist = 28;
      this.camera.position.set(Math.cos(orbitA) * dist, 19.5, Math.sin(orbitA) * dist);
      this.camera.lookAt(0, 0.5, 0);
      const fs = 17.5;
      this.camera.left = (-fs * aspect) / 2;
      this.camera.right = (fs * aspect) / 2;
      this.camera.top = fs / 2;
      this.camera.bottom = -fs / 2;
      this.camera.updateProjectionMatrix();
      return;
    }

    // Smooth isometric follow with gentle shake decay
    this.camTargetX = THREE.MathUtils.damp(this.camTargetX, this.plowX * 0.72, 4.5, dt);
    this.camTargetZ = THREE.MathUtils.damp(this.camTargetZ, this.plowZ * 0.72, 4.5, dt);
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);

    const sx = (Math.random() - 0.5) * this.shakeIntensity;
    const sz = (Math.random() - 0.5) * this.shakeIntensity;

    this.camera.position.set(this.camTargetX + 22 + sx, 20.5, this.camTargetZ + 22 + sz);
    this.camera.lookAt(this.camTargetX, 0.2, this.camTargetZ);

    const fs = this.camFrustum * this.zoomLevel;
    this.camera.left = (-fs * aspect) / 2;
    this.camera.right = (fs * aspect) / 2;
    this.camera.top = fs / 2;
    this.camera.bottom = -fs / 2;
    this.camera.updateProjectionMatrix();
  }

  private emitHud(): void {
    const clearPercent = Math.min(100, Math.round((this.clearedSnowCells / Math.max(1, this.initialSnowCells)) * 100));
    this.callbacks.onHudUpdate({
      phase: this.phase,
      districtId: this.districtId,
      clearPercent,
      score: this.score,
      coins: this.coins,
      combo: this.combo,
      comboTimer: this.comboJuice,
      boost: this.boost,
      speed: Math.round(this.plowSpeed * 4.5),
      driftsCleared: this.driftsCleared,
      driftsTotal: this.drifts.length,
      wildlifeBefriended: this.wildlifeBefriended,
      wildlifeTotal: this.world ? this.world.wildlife.length : 0,
      landmarksCleared: this.landmarksCleared,
      landmarksTotal: this.landmarks.length,
      timeOfDay: this.timeOfDay,
      timePreset: this.timePreset,
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      bestCombo: this.bestCombo,
      lastBonusCoins: this.lastBonusCoins,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.totalTime += dt;
    this.updateLighting(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else {
      if (this.phase === 'playing') {
        this.updateGameplay(dt);
      } else {
        this.plow.root.position.set(this.plowX, 0, this.plowZ);
        this.plow.root.rotation.y = this.plowAngle;
        this.audio.updatePlowCrunch(0, 0);
      }
      this.updateAmbientEffects(dt);
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.held.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.held.delete(e.code);
  };

  private onBlur = () => {
    this.held.clear();
    this.pointerDown = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.pointerDown = true;
    this.updatePointerSteering(e);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.pointerDown || this.phase !== 'playing') return;
    this.updatePointerSteering(e);
  };

  private onPointerUp = () => {
    this.pointerDown = false;
    this.pointerVecX = 0;
    this.pointerVecZ = 0;
  };

  private updatePointerSteering(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    // Map screen delta to isometric XZ
    const sx = nx;
    const sy = ny;
    this.pointerVecX = sx + sy;
    this.pointerVecZ = sy - sx;
    const len = Math.hypot(this.pointerVecX, this.pointerVecZ);
    if (len > 1) {
      this.pointerVecX /= len;
      this.pointerVecZ /= len;
    }
  }

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    this.zoomLevel = THREE.MathUtils.clamp(this.zoomLevel + e.deltaY * 0.0005, 0.72, 1.38);
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('wheel', this.onWheel, { passive: true });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('wheel', this.onWheel);

    if (this.pendingCoinAccum > 0 || this.pendingSnowAccum > 0 || this.pendingLandmarkAccum > 0) {
      this.callbacks.onCoinsEarned(this.pendingCoinAccum, this.pendingSnowAccum, 0, this.pendingLandmarkAccum);
    }

    this.audio.dispose();
    this.renderer.dispose();
    if (el.parentElement) el.parentElement.removeChild(el);
  }
}
