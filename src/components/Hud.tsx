import {
  ChevronDown,
  ChevronUp,
  Coins,
  Pause,
  RotateCcw,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  Volume2,
  VolumeX,
  Wrench,
  Clock,
} from 'lucide-react';
import {
  DISTRICTS,
  type DistrictId,
  type HudSnapshot,
  type TimePreset,
} from '../game/types';

interface HudProps {
  hud: HudSnapshot;
  muted: boolean;
  dockOpen: boolean;
  onToggleDock: () => void;
  onOpenGarage: () => void;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onSetTimePreset: (preset: TimePreset) => void;
  onSelectDistrict: (id: DistrictId) => void;
}

const TIME_OPTIONS: Array<{ id: TimePreset; label: string; Icon: typeof Sun }> = [
  { id: 'auto', label: 'Auto', Icon: Clock },
  { id: 'dawn', label: 'Dawn', Icon: Sunrise },
  { id: 'day', label: 'Day', Icon: Sun },
  { id: 'golden', label: 'Gold', Icon: Sunset },
  { id: 'night', label: 'Night', Icon: Moon },
];

export function Hud({
  hud,
  muted,
  dockOpen,
  onToggleDock,
  onOpenGarage,
  onPause,
  onRestart,
  onToggleMute,
  onSetTimePreset,
  onSelectDistrict,
}: HudProps) {
  const district = DISTRICTS.find((d) => d.id === hud.districtId) ?? DISTRICTS[0];
  const targetPct = Math.round(district.clearTarget * 100);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-5">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: District progress & score cluster (unboxed, clean, tabular-nums) */}
        <div className="pointer-events-auto rounded-xl border border-white/12 bg-[#16202e]/88 px-4 py-3 shadow-[0_6px_24px_rgba(8,14,22,0.35)]">
          <div className="flex items-baseline justify-between gap-5">
            <h1 className="font-display text-base font-semibold tracking-tight text-[#f5f1e8] whitespace-nowrap">
              {district.name}
            </h1>
            <span className="text-sm font-semibold text-[#f29f4b] tabular-nums whitespace-nowrap">
              {hud.clearPercent}%
            </span>
          </div>

          {/* Crisp clear-progress bar */}
          <div className="mt-2 h-1.5 w-44 overflow-hidden rounded-full bg-white/12 md:w-52">
            <div
              className="h-full rounded-full bg-[#f29f4b] transition-transform duration-150 ease-out origin-left"
              style={{ transform: `scaleX(${Math.min(1, hud.clearPercent / targetPct)})` }}
            />
          </div>

          {/* Quiet unboxed metadata row */}
          <div className="mt-2 flex items-center gap-2 text-xs text-[#c7d0dc] tabular-nums">
            <span className="inline-flex items-center gap-1 text-[#ffd07f] font-medium">
              <Coins className="h-3.5 w-3.5" />
              {hud.coins.toLocaleString()}
            </span>
            <span aria-hidden="true">·</span>
            <span>{hud.score.toLocaleString()} pts</span>
            <span aria-hidden="true">·</span>
            <span>
              {hud.wildlifeBefriended}/{hud.wildlifeTotal} pals
            </span>
          </div>
        </div>

        {/* Top-Right: Combo readout + compact icon action buttons */}
        <div className="flex items-start gap-2.5">
          {hud.combo > 1 || hud.comboTimer > 0.05 ? (
            <div className="rounded-xl border border-[#f29f4b]/35 bg-[#16202e]/90 px-3.5 py-2 text-right shadow-[0_6px_24px_rgba(8,14,22,0.35)]">
              <div className="text-lg font-bold leading-none text-[#ffd07f] tabular-nums">
                {hud.combo}×
              </div>
              <div className="mt-1.5 h-1 w-16 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-[#f29f4b] origin-left"
                  style={{ transform: `scaleX(${hud.comboTimer})` }}
                />
              </div>
            </div>
          ) : null}

          <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#16202e]/88 p-1.5 shadow-[0_6px_24px_rgba(8,14,22,0.35)]">
            <button
              type="button"
              onClick={onOpenGarage}
              title="Garage & Upgrades (E)"
              className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#f29f4b] px-3 text-xs font-semibold text-[#16202e] transition-colors hover:bg-[#f6b169]"
            >
              <Wrench className="h-3.5 w-3.5" />
              Garage
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              title={muted ? 'Unmute (M)' : 'Mute (M)'}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#d8dfe8] transition-colors hover:bg-white/10 hover:text-[#f5f1e8]"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onRestart}
              aria-label="Reset snow"
              title="Fresh Snowfall"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#d8dfe8] transition-colors hover:bg-white/10 hover:text-[#f5f1e8]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="Pause"
              title="Pause (Esc)"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#d8dfe8] transition-colors hover:bg-white/10 hover:text-[#f5f1e8]"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock (zero viewport clutter) */}
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={onToggleDock}
          className="pointer-events-auto mb-1 inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-white/12 bg-[#16202e]/86 px-3 py-1 text-[11px] font-medium text-[#c9d2de] transition-colors hover:text-[#f5f1e8]"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="h-3 w-3" />
              Hide Bar
            </>
          ) : (
            <>
              <ChevronUp className="h-3 w-3" />
              Controls
            </>
          )}
        </button>

        <div
          className={`pointer-events-auto flex max-w-[94vw] flex-wrap items-center justify-center gap-3 rounded-xl border border-white/12 bg-[#16202e]/90 px-4 py-2 shadow-[0_10px_30px_rgba(8,14,22,0.4)] transition-all duration-200 ${
            dockOpen ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0 h-0 py-0 overflow-hidden border-0'
          }`}
        >
          {/* Turbo Boost Gauge */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-[#b9c4d2] whitespace-nowrap">Boost</span>
            <div className="h-2 w-20 overflow-hidden rounded-full bg-white/14">
              <div
                className="h-full bg-[#6ec5e9] origin-left"
                style={{ transform: `scaleX(${hud.boost})` }}
              />
            </div>
          </div>

          <span className="hidden h-4 w-px bg-white/14 sm:block" aria-hidden="true" />

          {/* Drifts & landmark sculptures counters */}
          <div className="flex items-center gap-2 text-xs text-[#c7d0dc] tabular-nums whitespace-nowrap">
            <span>Drifts {hud.driftsCleared}/{hud.driftsTotal}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#b8e8ff]">
              Sculptures {hud.landmarksCleared}/{hud.landmarksTotal}
            </span>
          </div>

          <span className="hidden h-4 w-px bg-white/14 sm:block" aria-hidden="true" />

          {/* Time of Day segmented selector */}
          <div className="flex items-center gap-0.5 rounded-lg bg-[#0f1722]/75 p-0.5">
            {TIME_OPTIONS.map(({ id, label, Icon }) => {
              const active = hud.timePreset === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSetTimePreset(id)}
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[#f29f4b] text-[#16202e] font-semibold'
                      : 'text-[#bcc6d4] hover:text-[#f5f1e8]'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span className="hidden md:inline">{label}</span>
                </button>
              );
            })}
          </div>

          <span className="hidden h-4 w-px bg-white/14 md:block" aria-hidden="true" />

          {/* Quick District Switcher */}
          <div className="hidden items-center gap-0.5 rounded-lg bg-[#0f1722]/75 p-0.5 md:flex">
            {DISTRICTS.map((d) => {
              const active = hud.districtId === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectDistrict(d.id)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-white/16 text-[#f5f1e8]'
                      : 'text-[#aab5c4] hover:text-[#f5f1e8]'
                  }`}
                >
                  {d.name.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
