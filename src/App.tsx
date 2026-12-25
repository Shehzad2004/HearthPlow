import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Coins, Play, RotateCcw, Sparkles, ArrowRight } from 'lucide-react';
import { HearthplowEngine } from './game/engine';
import {
  BLADE_STYLES,
  DISTRICTS,
  PAINTS,
  TOPPERS,
  TRAILS,
  UPGRADES,
  loadSave,
  persistSave,
  upgradeCost,
  type BladeStyleId,
  type DistrictId,
  type FloatingCallout,
  type HudSnapshot,
  type PaintId,
  type SaveState,
  type TimePreset,
  type TopperId,
  type TrailId,
  type UpgradeKey,
} from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { Hud } from './components/Hud';
import { GarageModal } from './components/GarageModal';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  districtId: 'pinebrook',
  clearPercent: 0,
  score: 0,
  coins: 0,
  combo: 1,
  comboTimer: 0,
  boost: 1,
  speed: 0,
  driftsCleared: 0,
  driftsTotal: 10,
  wildlifeBefriended: 0,
  wildlifeTotal: 6,
  landmarksCleared: 0,
  landmarksTotal: 2,
  timeOfDay: 0.24,
  timePreset: 'auto',
  elapsedSeconds: 0,
  bestCombo: 1,
  lastBonusCoins: 320,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HearthplowEngine | null>(null);
  const saveRef = useRef<SaveState>(loadSave());

  const [save, setSave] = useState<SaveState>(() => saveRef.current);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    coins: saveRef.current.coins,
  }));
  const [garageOpen, setGarageOpen] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [callouts, setCallouts] = useState<FloatingCallout[]>([]);

  const commitSave = useCallback((next: SaveState) => {
    saveRef.current = next;
    setSave(next);
    persistSave(next);
    engineRef.current?.syncProgression(next.coins, next.upgrades, next.customization);
  }, []);

  // Mount isolated Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initial = saveRef.current;
    const engine = new HearthplowEngine(
      container,
      'pinebrook',
      initial.upgrades,
      initial.customization,
      initial.coins,
      {
        onHudUpdate: (snap) => {
          setHud(snap);
        },
        onCoinsEarned: (coinDelta, snowDelta, friendsDelta, landmarksDelta = 0) => {
          const cur = saveRef.current;
          const next: SaveState = {
            ...cur,
            coins: cur.coins + coinDelta,
            totalSnowCleared: cur.totalSnowCleared + snowDelta,
            friendsMet: cur.friendsMet + friendsDelta,
            landmarksRevealed: cur.landmarksRevealed + landmarksDelta,
          };
          saveRef.current = next;
          persistSave(next);
          setSave(next);
        },
        onDistrictCleared: (districtId, score, bonusCoins) => {
          const cur = saveRef.current;
          const next: SaveState = {
            ...cur,
            coins: cur.coins + bonusCoins,
            highScore: Math.max(cur.highScore, score),
            clearedDistricts: cur.clearedDistricts.includes(districtId)
              ? cur.clearedDistricts
              : [...cur.clearedDistricts, districtId],
          };
          saveRef.current = next;
          persistSave(next);
          setSave(next);
        },
        onCallout: (c) => {
          setCallouts((prev) => [...prev.slice(-6), c]);
          window.setTimeout(() => {
            setCallouts((prev) => prev.filter((item) => item.id !== c.id));
          }, 950);
        },
      }
    );

    engine.toggleMute(initial.muted);
    engine.setVolumes(initial.musicVolume, initial.sfxVolume);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame();
  }, []);

  const handleSelectDistrict = useCallback((id: DistrictId) => {
    engineRef.current?.audio.unlock();
    engineRef.current?.loadDistrict(id, true);
  }, []);

  const handleToggleMute = useCallback(() => {
    const cur = saveRef.current;
    const nextMuted = !cur.muted;
    engineRef.current?.toggleMute(nextMuted);
    const next = { ...cur, muted: nextMuted };
    saveRef.current = next;
    persistSave(next);
    setSave(next);
  }, []);

  const handleVolumeChange = useCallback((musicVol: number, sfxVol: number) => {
    const cur = saveRef.current;
    engineRef.current?.setVolumes(musicVol, sfxVol);
    const next = { ...cur, musicVolume: musicVol, sfxVolume: sfxVol };
    saveRef.current = next;
    persistSave(next);
    setSave(next);
  }, []);

  const handleOpenGarage = useCallback(() => {
    engineRef.current?.audio.unlock();
    setGarageOpen(true);
    engineRef.current?.setPhase('paused');
  }, []);

  const handleCloseGarage = useCallback(() => {
    setGarageOpen(false);
    engineRef.current?.setPhase('playing');
  }, []);

  const handlePauseToggle = useCallback(() => {
    if (garageOpen) {
      handleCloseGarage();
      return;
    }
    if (hud.phase === 'playing') {
      engineRef.current?.setPhase('paused');
    } else if (hud.phase === 'paused') {
      engineRef.current?.setPhase('playing');
    }
  }, [garageOpen, handleCloseGarage, hud.phase]);

  const handleRestart = useCallback(() => {
    setGarageOpen(false);
    engineRef.current?.restartDistrict();
  }, []);

  const handleNextDistrict = useCallback(() => {
    const idx = DISTRICTS.findIndex((d) => d.id === hud.districtId);
    const nextDist = DISTRICTS[(idx + 1) % DISTRICTS.length];
    engineRef.current?.loadDistrict(nextDist.id, true);
    engineRef.current?.setPhase('playing');
  }, [hud.districtId]);

  const handleKeepExploring = useCallback(() => {
    engineRef.current?.setPhase('playing');
  }, []);

  const handleSetTimePreset = useCallback((preset: TimePreset) => {
    engineRef.current?.setTimePreset(preset);
  }, []);

  // Upgrade & customization handlers
  const handleBuyUpgrade = useCallback(
    (key: UpgradeKey) => {
      const cur = saveRef.current;
      const def = UPGRADES.find((u) => u.key === key);
      if (!def) return;
      const lv = cur.upgrades[key];
      if (lv >= def.maxLevel) return;
      const cost = upgradeCost(def, lv);
      if (cur.coins < cost) return;
      const next: SaveState = {
        ...cur,
        coins: cur.coins - cost,
        upgrades: { ...cur.upgrades, [key]: lv + 1 },
      };
      commitSave(next);
      engineRef.current?.audio.playUpgrade();
    },
    [commitSave]
  );

  const handleSelectPaint = useCallback(
    (id: PaintId) => {
      const cur = saveRef.current;
      const def = PAINTS.find((p) => p.id === id);
      if (!def) return;
      const unlocked = cur.unlockedPaints.includes(id);
      if (!unlocked && cur.coins < def.cost) return;
      const next: SaveState = {
        ...cur,
        coins: unlocked ? cur.coins : cur.coins - def.cost,
        unlockedPaints: unlocked ? cur.unlockedPaints : [...cur.unlockedPaints, id],
        customization: { ...cur.customization, paint: id },
      };
      commitSave(next);
      engineRef.current?.audio.playUpgrade();
    },
    [commitSave]
  );

  const handleSelectBlade = useCallback(
    (id: BladeStyleId) => {
      const cur = saveRef.current;
      const def = BLADE_STYLES.find((b) => b.id === id);
      if (!def) return;
      const unlocked = cur.unlockedBlades.includes(id);
      if (!unlocked && cur.coins < def.cost) return;
      const next: SaveState = {
        ...cur,
        coins: unlocked ? cur.coins : cur.coins - def.cost,
        unlockedBlades: unlocked ? cur.unlockedBlades : [...cur.unlockedBlades, id],
        customization: { ...cur.customization, bladeStyle: id },
      };
      commitSave(next);
      engineRef.current?.audio.playUpgrade();
    },
    [commitSave]
  );

  const handleSelectTopper = useCallback(
    (id: TopperId) => {
      const cur = saveRef.current;
      const def = TOPPERS.find((t) => t.id === id);
      if (!def) return;
      const unlocked = cur.unlockedToppers.includes(id);
      if (!unlocked && cur.coins < def.cost) return;
      const next: SaveState = {
        ...cur,
        coins: unlocked ? cur.coins : cur.coins - def.cost,
        unlockedToppers: unlocked ? cur.unlockedToppers : [...cur.unlockedToppers, id],
        customization: { ...cur.customization, topper: id },
      };
      commitSave(next);
      engineRef.current?.audio.playUpgrade();
    },
    [commitSave]
  );

  const handleSelectTrail = useCallback(
    (id: TrailId) => {
      const cur = saveRef.current;
      const def = TRAILS.find((t) => t.id === id);
      if (!def) return;
      const unlocked = cur.unlockedTrails.includes(id);
      if (!unlocked && cur.coins < def.cost) return;
      const next: SaveState = {
        ...cur,
        coins: unlocked ? cur.coins : cur.coins - def.cost,
        unlockedTrails: unlocked ? cur.unlockedTrails : [...cur.unlockedTrails, id],
        customization: { ...cur.customization, trail: id },
      };
      commitSave(next);
      engineRef.current?.audio.playUpgrade();
    },
    [commitSave]
  );

  // Global hotkeys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hud.phase === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStart();
        }
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        handlePauseToggle();
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        if (garageOpen) handleCloseGarage();
        else if (hud.phase === 'playing') handleOpenGarage();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
      } else if (e.code === 'KeyH') {
        setDockOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [garageOpen, handleCloseGarage, handleOpenGarage, handlePauseToggle, handleStart, handleToggleMute, hud.phase]);

  const currentDistrict = DISTRICTS.find((d) => d.id === hud.districtId) ?? DISTRICTS[0];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#182230]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full touch-none" />

      {/* Projected Floating Callouts */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {callouts.map((c) => (
          <div
            key={c.id}
            style={{
              left: `${c.x}%`,
              top: `${c.y}%`,
              color: c.color,
            }}
            className="panel-enter absolute -translate-x-1/2 -translate-y-full text-xs font-bold tracking-wide drop-shadow-[0_2px_6px_rgba(8,14,22,0.9)] whitespace-nowrap"
          >
            {c.text}
          </div>
        ))}
      </div>

      {/* Title Screen */}
      {hud.phase === 'title' && (
        <TitleOverlay
          districtId={hud.districtId}
          highScore={save.highScore}
          coins={save.coins}
          muted={save.muted}
          onStart={handleStart}
          onSelectDistrict={handleSelectDistrict}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Active Gameplay HUD */}
      {hud.phase !== 'title' && (
        <Hud
          hud={hud}
          muted={save.muted}
          dockOpen={dockOpen}
          onToggleDock={() => setDockOpen((v) => !v)}
          onOpenGarage={handleOpenGarage}
          onPause={() => handlePauseToggle()}
          onRestart={handleRestart}
          onToggleMute={handleToggleMute}
          onSetTimePreset={handleSetTimePreset}
          onSelectDistrict={(id) => {
            handleSelectDistrict(id);
            engineRef.current?.setPhase('playing');
          }}
        />
      )}

      {/* Garage Modal (Upgrades & Customize) */}
      {garageOpen && (
        <GarageModal
          save={save}
          liveCoins={hud.coins}
          onClose={handleCloseGarage}
          onBuyUpgrade={handleBuyUpgrade}
          onSelectPaint={handleSelectPaint}
          onSelectBlade={handleSelectBlade}
          onSelectTopper={handleSelectTopper}
          onSelectTrail={handleSelectTrail}
        />
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && !garageOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
          <div className="panel-enter w-full max-w-sm rounded-2xl border border-white/14 bg-[#16202e]/95 p-6 shadow-[0_24px_64px_rgba(6,12,20,0.6)]">
            <h2 className="font-display text-2xl font-semibold text-[#f5f1e8]">Paused</h2>
            <p className="mt-1 text-xs text-[#aab6c6]">
              {currentDistrict.name} · {hud.clearPercent}% cleared
            </p>

            {/* Volume sliders */}
            <div className="mt-5 space-y-3 border-y border-white/10 py-4">
              <div>
                <div className="mb-1 flex justify-between text-xs text-[#cfd6e0]">
                  <span>Lofi Soundtrack</span>
                  <span className="tabular-nums">{Math.round(save.musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={save.musicVolume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value), save.sfxVolume)}
                  className="hearth-slider w-full"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs text-[#cfd6e0]">
                  <span>Snow & Chimes</span>
                  <span className="tabular-nums">{Math.round(save.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={save.sfxVolume}
                  onChange={(e) => handleVolumeChange(save.musicVolume, Number(e.target.value))}
                  className="hearth-slider w-full"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={handlePauseToggle}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#f29f4b] py-2.5 text-sm font-semibold text-[#16202e] transition-colors hover:bg-[#f6b169]"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/6 py-2.5 text-sm font-medium text-[#e4e8ee] transition-colors hover:bg-white/12"
              >
                <RotateCcw className="h-4 w-4" />
                Fresh Snowfall
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('title')}
                className="w-full rounded-xl py-2 text-xs font-medium text-[#a8b4c4] transition-colors hover:text-[#f5f1e8]"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* District Cleared Victory Modal */}
      {hud.phase === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
          <div className="panel-enter w-full max-w-md rounded-2xl border border-[#f29f4b]/35 bg-[#16202e]/96 p-7 text-center shadow-[0_24px_64px_rgba(6,12,20,0.65)]">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#f29f4b]/18 text-[#ffd07f]">
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[#f5f1e8]">
              District Cleared
            </h2>
            <p className="mt-1 text-sm text-[#bcc6d4]">
              {currentDistrict.name} is warm, clear, and cozy for the evening.
            </p>

            {/* Stats row (clean tabular figures) */}
            <div className="my-5 grid grid-cols-3 divide-x divide-white/10 rounded-xl border border-white/10 bg-[#0f1722]/70 py-3">
              <div>
                <div className="text-[11px] text-[#9eaab8]">Score</div>
                <div className="mt-0.5 text-base font-bold text-[#f5f1e8] tabular-nums">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#9eaab8]">Bonus</div>
                <div className="mt-0.5 inline-flex items-center gap-1 text-base font-bold text-[#ffd07f] tabular-nums">
                  <Coins className="h-3.5 w-3.5" />+{hud.lastBonusCoins}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#9eaab8]">Best Combo</div>
                <div className="mt-0.5 inline-flex items-center gap-1 text-base font-bold text-[#f29f4b] tabular-nums">
                  <Award className="h-3.5 w-3.5" />
                  {hud.bestCombo}×
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={handleKeepExploring}
                className="flex-1 rounded-xl border border-white/14 bg-white/6 py-2.5 text-sm font-medium text-[#e4e8ee] transition-colors hover:bg-white/12"
              >
                Keep Exploring
              </button>
              <button
                type="button"
                onClick={handleNextDistrict}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#f29f4b] py-2.5 text-sm font-semibold text-[#16202e] transition-colors hover:bg-[#f6b169]"
              >
                Next District
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleRestart}
              className="mt-3 text-xs font-medium text-[#a6b2c2] transition-colors hover:text-[#f5f1e8]"
            >
              Replay with fresh snowfall
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
