import * as THREE from 'three';
import type { DistrictId } from './types';

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface RoadMaskData {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  size: number;
  isRoadAt: (wx: number, wz: number) => boolean;
  isPondAt: (wx: number, wz: number) => boolean;
  isDriveableAt: (wx: number, wz: number) => boolean;
  snowableCells: boolean[];
}

export const WORLD_PLAY_SIZE = 28; // -14..+14
export const SNOW_GRID_N = 40; // 40x40 logical cells

/**
 * Generates both the high-res sRGB cobblestone/meadow/pond base map for a district
 * and a fast query mask for where snow piles naturally sit and where the plow can drive.
 */
export function buildDistrictBaseTexture(
  districtId: DistrictId,
  maxAnisotropy: number
): { texture: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; mask: RoadMaskData } {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d')!;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = 128;
  maskCanvas.height = 128;
  const mctx = maskCanvas.getContext('2d')!;

  const pondCanvas = document.createElement('canvas');
  pondCanvas.width = 128;
  pondCanvas.height = 128;
  const pctx = pondCanvas.getContext('2d')!;

  const rng = createRng(
    districtId === 'pinebrook' ? 104729 : districtId === 'lantern' ? 219311 : 334177
  );

  // Base winter meadow frost ground (warm slate-sage under snow)
  ctx.fillStyle = districtId === 'frostpeak' ? '#586970' : '#566b60';
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = '#e0e0e0'; // matte ground
  rctx.fillRect(0, 0, 512, 512);

  // Subtle dappled winter earth/pine needles
  for (let i = 0; i < 4500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 2 + rng() * 14;
    const tone = rng();
    ctx.fillStyle =
      tone < 0.33
        ? 'rgba(130, 148, 158, 0.14)'
        : tone < 0.66
          ? 'rgba(72, 92, 82, 0.18)'
          : 'rgba(195, 210, 224, 0.10)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Helper to convert world coords (-14..14) to canvas px
  const wxToPx = (wx: number, w = size) => ((wx + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * w;
  const wzToPy = (wz: number, h = size) => ((wz + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * h;

  // Draw road paths into maskCanvas (white = road/plaza)
  mctx.fillStyle = '#000000';
  mctx.fillRect(0, 0, 128, 128);
  mctx.strokeStyle = '#ffffff';
  mctx.fillStyle = '#ffffff';
  mctx.lineCap = 'round';
  mctx.lineJoin = 'round';

  pctx.fillStyle = '#000000';
  pctx.fillRect(0, 0, 128, 128);
  pctx.fillStyle = '#ffffff';

  const drawRoadStroke = (
    drawFn: (c: CanvasRenderingContext2D, scale: number) => void,
    worldWidth: number
  ) => {
    // Mask
    mctx.lineWidth = (worldWidth / WORLD_PLAY_SIZE) * 128;
    mctx.beginPath();
    drawFn(mctx, 128);
    mctx.stroke();

    // Base road edge border (dark wet stone curb)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#605853';
    ctx.lineWidth = (worldWidth / WORLD_PLAY_SIZE) * size + 14;
    ctx.beginPath();
    drawFn(ctx, size);
    ctx.stroke();

    // Warm cobblestone fill base
    ctx.strokeStyle = '#8b7f76';
    ctx.lineWidth = (worldWidth / WORLD_PLAY_SIZE) * size;
    ctx.beginPath();
    drawFn(ctx, size);
    ctx.stroke();

    // Center worn lighter lane highlight
    ctx.strokeStyle = '#a29689';
    ctx.lineWidth = (worldWidth / WORLD_PLAY_SIZE) * size * 0.72;
    ctx.beginPath();
    drawFn(ctx, size);
    ctx.stroke();

    // Roughness smoother on stone roads
    rctx.lineCap = 'round';
    rctx.lineJoin = 'round';
    rctx.strokeStyle = '#9a9a9a';
    rctx.lineWidth = (worldWidth / WORLD_PLAY_SIZE) * 512;
    rctx.beginPath();
    drawFn(rctx, 512);
    rctx.stroke();
  };

  const drawPlazaCircle = (wx: number, wz: number, radius: number) => {
    mctx.beginPath();
    mctx.arc(wxToPx(wx, 128), wzToPy(wz, 128), (radius / WORLD_PLAY_SIZE) * 128, 0, Math.PI * 2);
    mctx.fill();

    ctx.fillStyle = '#5d554f';
    ctx.beginPath();
    ctx.arc(wxToPx(wx), wzToPy(wz), (radius / WORLD_PLAY_SIZE) * size + 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#9e9081';
    ctx.beginPath();
    ctx.arc(wxToPx(wx), wzToPy(wz), (radius / WORLD_PLAY_SIZE) * size, 0, Math.PI * 2);
    ctx.fill();

    // Decorative radial stone ring
    ctx.strokeStyle = '#73675d';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(wxToPx(wx), wzToPy(wz), (radius / WORLD_PLAY_SIZE) * size * 0.65, 0, Math.PI * 2);
    ctx.stroke();

    rctx.fillStyle = '#888888';
    rctx.beginPath();
    rctx.arc(wxToPx(wx, 512), wzToPy(wz, 512), (radius / WORLD_PLAY_SIZE) * 512, 0, Math.PI * 2);
    rctx.fill();
  };

  const drawPond = (wx: number, wz: number, rx: number, rz: number) => {
    pctx.beginPath();
    pctx.ellipse(
      wxToPx(wx, 128),
      wzToPy(wz, 128),
      (rx / WORLD_PLAY_SIZE) * 128,
      (rz / WORLD_PLAY_SIZE) * 128,
      0.15,
      0,
      Math.PI * 2
    );
    pctx.fill();

    // Snowy stone shoreline rim
    ctx.fillStyle = '#707d85';
    ctx.beginPath();
    ctx.ellipse(
      wxToPx(wx),
      wzToPy(wz),
      (rx / WORLD_PLAY_SIZE) * size + 14,
      (rz / WORLD_PLAY_SIZE) * size + 14,
      0.15,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Frozen ice surface gradient
    const g = ctx.createRadialGradient(
      wxToPx(wx) - 30,
      wzToPy(wz) - 25,
      10,
      wxToPx(wx),
      wzToPy(wz),
      (Math.max(rx, rz) / WORLD_PLAY_SIZE) * size
    );
    g.addColorStop(0, '#c2e4f2');
    g.addColorStop(0.55, '#8ec2d9');
    g.addColorStop(1, '#6c9cb5');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(
      wxToPx(wx),
      wzToPy(wz),
      (rx / WORLD_PLAY_SIZE) * size,
      (rz / WORLD_PLAY_SIZE) * size,
      0.15,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Delicate ice skate lines / cracks
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const a = rng() * Math.PI * 2;
      const sx = wxToPx(wx) + Math.cos(a) * 35;
      const sy = wzToPy(wz) + Math.sin(a) * 28;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + (rng() - 0.5) * 90, sy + (rng() - 0.5) * 70, sx + (rng() - 0.5) * 120, sy + (rng() - 0.5) * 90);
      ctx.stroke();
    }

    // Glossy roughness on ice
    rctx.fillStyle = '#222222';
    rctx.beginPath();
    rctx.ellipse(
      wxToPx(wx, 512),
      wzToPy(wz, 512),
      (rx / WORLD_PLAY_SIZE) * 512,
      (rz / WORLD_PLAY_SIZE) * 512,
      0.15,
      0,
      Math.PI * 2
    );
    rctx.fill();
  };

  if (districtId === 'pinebrook') {
    // Cozy curved village lane + central courtyard + cabin driveways
    drawRoadStroke((c, s) => {
      c.moveTo(wxToPx(-11.2, s), wzToPy(8.2, s));
      c.bezierCurveTo(wxToPx(-9, s), wzToPy(0, s), wxToPx(-4, s), wzToPy(-7.5, s), wxToPx(2.5, s), wzToPy(-7.8, s));
      c.bezierCurveTo(wxToPx(8.5, s), wzToPy(-8, s), wxToPx(10.8, s), wzToPy(-2.5, s), wxToPx(9.5, s), wzToPy(4.5, s));
      c.bezierCurveTo(wxToPx(8, s), wzToPy(10.2, s), wxToPx(-2, s), wzToPy(10.4, s), wxToPx(-11.2, s), wzToPy(8.2, s));
    }, 3.6);

    // Cross lane through center plaza
    drawRoadStroke((c, s) => {
      c.moveTo(wxToPx(-8.5, s), wzToPy(2.2, s));
      c.quadraticCurveTo(wxToPx(-1, s), wzToPy(0.5, s), wxToPx(9.8, s), wzToPy(2.4, s));
    }, 3.0);

    // North spur to cabin
    drawRoadStroke((c, s) => {
      c.moveTo(wxToPx(-1.5, s), wzToPy(-1.5, s));
      c.lineTo(wxToPx(-1.2, s), wzToPy(-8.8, s));
    }, 2.6);

    drawPlazaCircle(-0.8, 0.8, 3.8);
    drawPond(5.4, 6.2, 3.4, 2.5);
  } else if (districtId === 'lantern') {
    // Wide festive market square with perimeter loop & corner stalls
    drawRoadStroke((c, s) => {
      c.moveTo(wxToPx(-9.8, s), wzToPy(-8.5, s));
      c.lineTo(wxToPx(9.8, s), wzToPy(-8.5, s));
      c.lineTo(wxToPx(9.8, s), wzToPy(8.8, s));
      c.lineTo(wxToPx(-9.8, s), wzToPy(8.8, s));
      c.closePath();
    }, 3.5);

    drawRoadStroke((c, s) => {
      c.moveTo(wxToPx(-10, s), wzToPy(0, s));
      c.lineTo(wxToPx(10, s), wzToPy(0, s));
    }, 3.2);
    drawRoadStroke((c, s) => {
      c.moveTo(wxToPx(0, s), wzToPy(-8.8, s));
      c.lineTo(wxToPx(0, s), wzToPy(9.2, s));
    }, 3.2);

    drawPlazaCircle(0, 0, 5.4);
    drawPond(-6.2, 5.2, 2.6, 2.1);
  } else {
    // Frostpeak Lodge: grand winding alpine switchback + circular chalet drive
    drawRoadStroke((c, s) => {
      c.moveTo(wxToPx(-11.0, s), wzToPy(9.5, s));
      c.bezierCurveTo(wxToPx(-6, s), wzToPy(10.5, s), wxToPx(4, s), wzToPy(9.5, s), wxToPx(8.5, s), wzToPy(5.0, s));
      c.bezierCurveTo(wxToPx(11.0, s), wzToPy(2.0, s), wxToPx(9.0, s), wzToPy(-3.0, s), wxToPx(2.5, s), wzToPy(-3.2, s));
      c.bezierCurveTo(wxToPx(-4.5, s), wzToPy(-3.5, s), wxToPx(-9.5, s), wzToPy(-0.5, s), wxToPx(-9.0, s), wzToPy(4.2, s));
      c.bezierCurveTo(wxToPx(-8.5, s), wzToPy(7.5, s), wxToPx(-3.0, s), wzToPy(5.8, s), wxToPx(2.0, s), wzToPy(3.8, s));
    }, 3.6);

    drawRoadStroke((c, s) => {
      c.moveTo(wxToPx(-1.5, s), wzToPy(-3.2, s));
      c.lineTo(wxToPx(0.0, s), wzToPy(-8.2, s));
    }, 3.0);

    drawPlazaCircle(0, -6.2, 3.8);
    drawPlazaCircle(2.0, 3.8, 3.3);
    drawPond(-6.8, -5.8, 2.8, 2.4);
  }

  // Stamp cozy cobblestone details onto road pixels
  const mData = mctx.getImageData(0, 0, 128, 128).data;
  const pData = pctx.getImageData(0, 0, 128, 128).data;

  for (let i = 0; i < 6500; i++) {
    const px = Math.floor(rng() * size);
    const py = Math.floor(rng() * size);
    const mx = Math.min(127, Math.floor((px / size) * 128));
    const my = Math.min(127, Math.floor((py / size) * 128));
    const isRoad = mData[(my * 128 + mx) * 4] > 128;
    if (!isRoad) continue;
    const w = 8 + rng() * 11;
    const h = 6 + rng() * 8;
    const shade = 122 + Math.floor(rng() * 52);
    const warm = Math.floor(rng() * 16);
    ctx.fillStyle = `rgba(${shade + warm}, ${shade + 4}, ${shade - 8}, 0.42)`;
    ctx.strokeStyle = 'rgba(65, 58, 52, 0.25)';
    ctx.lineWidth = 1;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((rng() - 0.5) * 0.25);
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  // Build logical 40x40 snowable grid query (roads + plazas + cozy surrounding paths)
  const snowableCells: boolean[] = new Array(SNOW_GRID_N * SNOW_GRID_N).fill(false);
  const isRoadAt = (wx: number, wz: number) => {
    const mx = Math.floor(((wx + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * 128);
    const my = Math.floor(((wz + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * 128);
    if (mx < 0 || mx >= 128 || my < 0 || my >= 128) return false;
    return mData[(my * 128 + mx) * 4] > 128;
  };
  const isPondAt = (wx: number, wz: number) => {
    const mx = Math.floor(((wx + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * 128);
    const my = Math.floor(((wz + WORLD_PLAY_SIZE / 2) / WORLD_PLAY_SIZE) * 128);
    if (mx < 0 || mx >= 128 || my < 0 || my >= 128) return false;
    return pData[(my * 128 + mx) * 4] > 128;
  };

  for (let gz = 0; gz < SNOW_GRID_N; gz++) {
    for (let gx = 0; gx < SNOW_GRID_N; gx++) {
      const wx = ((gx + 0.5) / SNOW_GRID_N - 0.5) * WORLD_PLAY_SIZE;
      const wz = ((gz + 0.5) / SNOW_GRID_N - 0.5) * WORLD_PLAY_SIZE;
      const insideYard = Math.abs(wx) < 12.2 && Math.abs(wz) < 11.8;
      if (insideYard && !isPondAt(wx, wz)) {
        snowableCells[gz * SNOW_GRID_N + gx] = isRoadAt(wx, wz);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = Math.min(4, maxAnisotropy);
  roughnessMap.needsUpdate = true;

  return {
    texture,
    roughnessMap,
    mask: {
      canvas: maskCanvas,
      ctx: mctx,
      size: 128,
      isRoadAt,
      isPondAt,
      isDriveableAt: (wx, wz) => !isPondAt(wx, wz),
      snowableCells,
    },
  };
}

/**
 * Generates a subtle warm timber plank texture for cabins & market stalls
 */
export function createTimberTexture(baseHex = '#7c5338', maxAnisotropy = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const rng = createRng(9931);
  const planks = 8;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const shade = (rng() - 0.5) * 18;
    ctx.fillStyle = shade > 0 ? `rgba(255,235,205,${shade / 255})` : `rgba(20,10,5,${-shade / 255})`;
    ctx.fillRect(0, i * ph, 256, ph);
    // Horizontal seam
    ctx.fillStyle = 'rgba(28, 18, 12, 0.55)';
    ctx.fillRect(0, i * ph, 256, 3);
    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(42, 24, 14, 0.16)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 5; g++) {
      ctx.beginPath();
      const yy = i * ph + 6 + rng() * (ph - 10);
      ctx.moveTo(0, yy);
      ctx.bezierCurveTo(80, yy + (rng() - 0.5) * 5, 170, yy + (rng() - 0.5) * 5, 256, yy);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Radial soft contact shadow texture
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(18, 28, 42, 0.55)');
  grad.addColorStop(0.55, 'rgba(18, 28, 42, 0.22)');
  grad.addColorStop(1, 'rgba(18, 28, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft glowing snow sparkle / headlight ground cone sprite
 */
export function createSoftGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
  g.addColorStop(0, 'rgba(255, 240, 200, 0.95)');
  g.addColorStop(0.35, 'rgba(255, 224, 165, 0.45)');
  g.addColorStop(1, 'rgba(255, 210, 140, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
