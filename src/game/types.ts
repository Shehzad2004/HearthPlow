export type GamePhase = 'title' | 'playing' | 'paused' | 'victory';

export type TimePreset = 'auto' | 'dawn' | 'day' | 'golden' | 'night';

export type DistrictId = 'pinebrook' | 'lantern' | 'frostpeak';

export type UpgradeKey = 'bladeWidth' | 'engine' | 'turbo' | 'comboHeater' | 'melter';

export type PaintId = 'hearthRed' | 'alpineTeal' | 'honeyMustard' | 'pineGreen' | 'berryPlum' | 'creamVintage';
export type BladeStyleId = 'classic' | 'vblade' | 'brass';
export type TopperId = 'beacon' | 'pineTree' | 'lanternRack';
export type TrailId = 'frost' | 'golden';

export interface UpgradeLevels {
  bladeWidth: number;
  engine: number;
  turbo: number;
  comboHeater: number;
  melter: number;
}

export interface PlowCustomization {
  paint: PaintId;
  bladeStyle: BladeStyleId;
  topper: TopperId;
  trail: TrailId;
}

export interface SaveState {
  coins: number;
  highScore: number;
  totalSnowCleared: number;
  friendsMet: number;
  landmarksRevealed: number;
  upgrades: UpgradeLevels;
  customization: PlowCustomization;
  unlockedPaints: PaintId[];
  unlockedBlades: BladeStyleId[];
  unlockedToppers: TopperId[];
  unlockedTrails: TrailId[];
  clearedDistricts: DistrictId[];
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
}

export interface UpgradeDef {
  key: UpgradeKey;
  label: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  statLabel: (level: number) => string;
}

export interface PaintDef {
  id: PaintId;
  label: string;
  hex: string;
  accentHex: string;
  cost: number;
}

export interface BladeStyleDef {
  id: BladeStyleId;
  label: string;
  desc: string;
  hex: string;
  metalness: number;
  roughness: number;
  cost: number;
}

export interface TopperDef {
  id: TopperId;
  label: string;
  desc: string;
  cost: number;
}

export interface TrailDef {
  id: TrailId;
  label: string;
  color: string;
  cost: number;
}

export interface DistrictDef {
  id: DistrictId;
  name: string;
  subtitle: string;
  snowMultiplier: number;
  driftCount: number;
  clearBonus: number;
  clearTarget: number; // e.g., 0.92 = 92%
}

export interface FloatingCallout {
  id: number;
  text: string;
  x: number; // viewport %
  y: number; // viewport %
  color: string;
  life: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  districtId: DistrictId;
  clearPercent: number;
  score: number;
  coins: number;
  combo: number;
  comboTimer: number; // 0..1
  boost: number; // 0..1
  speed: number;
  driftsCleared: number;
  driftsTotal: number;
  wildlifeBefriended: number;
  wildlifeTotal: number;
  landmarksCleared: number;
  landmarksTotal: number;
  timeOfDay: number; // 0..1 (0=dawn, 0.28=day, 0.62=golden, 0.85=night)
  timePreset: TimePreset;
  elapsedSeconds: number;
  bestCombo: number;
  lastBonusCoins: number;
}

export const DISTRICTS: DistrictDef[] = [
  {
    id: 'pinebrook',
    name: 'Pinebrook Lane',
    subtitle: 'Warm timber cottages and a frozen duck pond',
    snowMultiplier: 1.0,
    driftCount: 10,
    clearBonus: 320,
    clearTarget: 0.92,
  },
  {
    id: 'lantern',
    name: 'Lantern Square',
    subtitle: 'Alpine market stalls strung with amber lights',
    snowMultiplier: 1.25,
    driftCount: 14,
    clearBonus: 480,
    clearTarget: 0.92,
  },
  {
    id: 'frostpeak',
    name: 'Frostpeak Lodge',
    subtitle: 'High-ridge chalet overlooking the deer meadow',
    snowMultiplier: 1.45,
    driftCount: 16,
    clearBonus: 650,
    clearTarget: 0.92,
  },
];

export const UPGRADES: UpgradeDef[] = [
  {
    key: 'bladeWidth',
    label: 'Blade Width',
    desc: 'Wider scoop clears broader lanes each pass',
    maxLevel: 5,
    baseCost: 85,
    costStep: 95,
    statLabel: (lv) => `${(1.9 + (lv - 1) * 0.42).toFixed(1)}m`,
  },
  {
    key: 'engine',
    label: 'Engine Torque',
    desc: 'Higher cruise speed and smoother drift power',
    maxLevel: 5,
    baseCost: 80,
    costStep: 90,
    statLabel: (lv) => `${Math.round(100 + (lv - 1) * 14)}%`,
  },
  {
    key: 'turbo',
    label: 'Turbo Boost',
    desc: 'Longer, stronger boost bursts with faster refill',
    maxLevel: 5,
    baseCost: 90,
    costStep: 100,
    statLabel: (lv) => `${(2.0 + (lv - 1) * 0.55).toFixed(1)}s`,
  },
  {
    key: 'comboHeater',
    label: 'Combo Heater',
    desc: 'Keeps multiplier warm longer and boosts coins',
    maxLevel: 5,
    baseCost: 100,
    costStep: 115,
    statLabel: (lv) => `+${(lv - 1) * 20}%`,
  },
  {
    key: 'melter',
    label: 'Snow Melter',
    desc: 'Warm underglow melts tricky edge patches',
    maxLevel: 5,
    baseCost: 120,
    costStep: 130,
    statLabel: (lv) => `Lv ${lv}`,
  },
];

export const PAINTS: PaintDef[] = [
  { id: 'hearthRed', label: 'Hearth Red', hex: '#c84b3e', accentHex: '#f0b86e', cost: 0 },
  { id: 'alpineTeal', label: 'Alpine Teal', hex: '#2e7f8c', accentHex: '#d7ecf0', cost: 90 },
  { id: 'honeyMustard', label: 'Honey Gold', hex: '#d49a3a', accentHex: '#3f352c', cost: 110 },
  { id: 'pineGreen', label: 'Spruce Green', hex: '#386c52', accentHex: '#e7c98f', cost: 120 },
  { id: 'berryPlum', label: 'Winter Plum', hex: '#7a4b6e', accentHex: '#f0c6d3', cost: 150 },
  { id: 'creamVintage', label: 'Birch Cream', hex: '#dfd6c5', accentHex: '#a34d3f', cost: 180 },
];

export const BLADE_STYLES: BladeStyleDef[] = [
  { id: 'classic', label: 'Classic Steel', desc: 'Curved brushed steel scoop', hex: '#8b99aa', metalness: 0.72, roughness: 0.34, cost: 0 },
  { id: 'vblade', label: 'Heavy V-Plow', desc: 'Wedge blade that splits drifts', hex: '#485666', metalness: 0.78, roughness: 0.28, cost: 160 },
  { id: 'brass', label: 'Heritage Brass', desc: 'Warm polished brass trim blade', hex: '#c89e4c', metalness: 0.88, roughness: 0.22, cost: 260 },
];

export const TOPPERS: TopperDef[] = [
  { id: 'beacon', label: 'Amber Beacon', desc: 'Classic twin warm roof bar', cost: 0 },
  { id: 'pineTree', label: 'Mini Pine', desc: 'Frosted tree tied to the roof', cost: 140 },
  { id: 'lanternRack', label: 'Lantern Rack', desc: 'Brass camping lanterns on top', cost: 220 },
];

export const TRAILS: TrailDef[] = [
  { id: 'frost', label: 'Crisp Frost', color: '#e8f3ff', cost: 0 },
  { id: 'golden', label: 'Hearth Ember', color: '#ffc977', cost: 180 },
];

export const DEFAULT_SAVE: SaveState = {
  coins: 0,
  highScore: 0,
  totalSnowCleared: 0,
  friendsMet: 0,
  landmarksRevealed: 0,
  upgrades: {
    bladeWidth: 1,
    engine: 1,
    turbo: 1,
    comboHeater: 1,
    melter: 1,
  },
  customization: {
    paint: 'hearthRed',
    bladeStyle: 'classic',
    topper: 'beacon',
    trail: 'frost',
  },
  unlockedPaints: ['hearthRed'],
  unlockedBlades: ['classic'],
  unlockedToppers: ['beacon'],
  unlockedTrails: ['frost'],
  clearedDistricts: [],
  muted: false,
  musicVolume: 0.55,
  sfxVolume: 0.72,
};

export function upgradeCost(def: UpgradeDef, currentLevel: number): number {
  return def.baseCost + (currentLevel - 1) * def.costStep;
}

const STORAGE_KEY = 'hearthplow_save_v1';

export function loadSave(): SaveState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      upgrades: {
        ...DEFAULT_SAVE.upgrades,
        ...(parsed.upgrades ?? {}),
      },
      customization: {
        ...DEFAULT_SAVE.customization,
        ...(parsed.customization ?? {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persistSave(save: SaveState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors
  }
}
