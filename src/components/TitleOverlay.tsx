import { Play, Volume2, VolumeX } from 'lucide-react';
import { DISTRICTS, type DistrictId } from '../game/types';

interface TitleOverlayProps {
  districtId: DistrictId;
  highScore: number;
  coins: number;
  muted: boolean;
  onStart: () => void;
  onSelectDistrict: (id: DistrictId) => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  districtId,
  highScore,
  coins,
  muted,
  onStart,
  onSelectDistrict,
  onToggleMute,
}: TitleOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10">
      {/* Top quiet bar */}
      <div className="flex items-center justify-between">
        <div className="pointer-events-auto flex items-center gap-3 text-xs font-medium tracking-wide text-[#f5f1e8]/85 drop-shadow-[0_1px_6px_rgba(10,16,26,0.75)]">
          <span className="tabular-nums">{coins} coins</span>
          {highScore > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Best {highScore.toLocaleString()}</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#182230]/88 text-[#f5f1e8] transition-colors hover:bg-[#233145]"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Centered cozy title lockup over the circling live village */}
      <div className="flex flex-col items-center text-center">
        <div className="panel-enter rounded-2xl border border-white/14 bg-[#16202e]/84 px-8 py-7 shadow-[0_18px_48px_rgba(8,14,22,0.5)] md:px-12 md:py-8">
          {/* Bespoke inline SVG Title Lockup */}
          <svg
            viewBox="0 0 360 76"
            className="mx-auto mb-2 h-14 w-auto md:h-16"
            role="img"
            aria-label="Hearthplow"
          >
            {/* Minimal warm emblem: pine peak & curved plow scoop */}
            <g transform="translate(18, 12)">
              <polygon points="22,6 38,34 6,34" fill="#3a6b54" />
              <polygon points="22,6 30,20 14,20" fill="#eef4fa" />
              <path
                d="M4 39 Q22 47 40 36 L43 41 Q23 53 2 45 Z"
                fill="#f29f4b"
              />
            </g>
            <text
              x="76"
              y="50"
              fill="#f5f1e8"
              fontFamily="Fraunces, Georgia, serif"
              fontWeight="700"
              fontSize="44"
              letterSpacing="-0.02em"
            >
              Hearthplow
            </text>
          </svg>

          <p className="mx-auto mb-6 max-w-sm text-sm text-[#d6dce4]">
            Carve fresh snow across cozy alpine lanes, befriend winter wildlife, and unwind to warm lofi chimes.
          </p>

          {/* District picker segmented buttons */}
          <div className="pointer-events-auto mb-6 inline-flex flex-wrap items-center justify-center gap-1 rounded-xl border border-white/10 bg-[#101823]/80 p-1">
            {DISTRICTS.map((d) => {
              const active = d.id === districtId;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectDistrict(d.id)}
                  className={`whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#f29f4b] text-[#16202e] font-semibold'
                      : 'text-[#cfd6e0] hover:text-[#f5f1e8]'
                  }`}
                >
                  {d.name}
                </button>
              );
            })}
          </div>

          {/* Primary Play Action */}
          <div className="pointer-events-auto flex justify-center">
            <button
              type="button"
              onClick={onStart}
              className="inline-flex items-center gap-2.5 rounded-xl bg-[#f29f4b] px-8 py-3 text-sm font-semibold text-[#16202e] shadow-[0_8px_24px_rgba(242,159,75,0.28)] transition-transform hover:scale-[1.02] hover:bg-[#f6b169] active:scale-[0.98]"
            >
              <Play className="h-4 w-4 fill-current" />
              Start Plowing
            </button>
          </div>
        </div>
      </div>

      {/* Single flat control-hint line */}
      <div className="text-center text-xs tracking-wide text-[#f5f1e8]/80 drop-shadow-[0_1px_5px_rgba(8,14,22,0.85)]">
        WASD / Arrows Drive · Space Boost · E Garage · Esc Pause
      </div>
    </div>
  );
}
