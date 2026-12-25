import { useState } from 'react';
import { Coins, Check, Lock, X, Paintbrush, Wrench } from 'lucide-react';
import {
  BLADE_STYLES,
  PAINTS,
  TOPPERS,
  TRAILS,
  UPGRADES,
  upgradeCost,
  type BladeStyleId,
  type PaintId,
  type SaveState,
  type TopperId,
  type TrailId,
  type UpgradeKey,
} from '../game/types';

interface GarageModalProps {
  save: SaveState;
  liveCoins: number;
  onClose: () => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onSelectPaint: (id: PaintId) => void;
  onSelectBlade: (id: BladeStyleId) => void;
  onSelectTopper: (id: TopperId) => void;
  onSelectTrail: (id: TrailId) => void;
}

export function GarageModal({
  save,
  liveCoins,
  onClose,
  onBuyUpgrade,
  onSelectPaint,
  onSelectBlade,
  onSelectTopper,
  onSelectTrail,
}: GarageModalProps) {
  const [tab, setTab] = useState<'upgrades' | 'customize'>('upgrades');

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex items-end justify-center p-4 md:items-center md:p-6">
      <div className="panel-enter pointer-events-auto w-full max-w-xl rounded-2xl border border-white/14 bg-[#16202e]/95 shadow-[0_24px_64px_rgba(6,12,20,0.6)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-lg font-semibold text-[#f5f1e8]">
              Snowplow Garage
            </h2>
            <div className="flex items-center gap-1 rounded-lg bg-[#0f1722] p-0.5">
              <button
                type="button"
                onClick={() => setTab('upgrades')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  tab === 'upgrades'
                    ? 'bg-[#f29f4b] text-[#16202e] font-semibold'
                    : 'text-[#b9c4d2] hover:text-[#f5f1e8]'
                }`}
              >
                <Wrench className="h-3.5 w-3.5" />
                Upgrades
              </button>
              <button
                type="button"
                onClick={() => setTab('customize')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  tab === 'customize'
                    ? 'bg-[#f29f4b] text-[#16202e] font-semibold'
                    : 'text-[#b9c4d2] hover:text-[#f5f1e8]'
                }`}
              >
                <Paintbrush className="h-3.5 w-3.5" />
                Customize
              </button>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#ffd07f] tabular-nums">
              <Coins className="h-4 w-4" />
              {liveCoins.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close garage"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#b9c4d2] transition-colors hover:bg-white/10 hover:text-[#f5f1e8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="max-h-[62vh] overflow-y-auto px-5 py-4">
          {tab === 'upgrades' ? (
            <div className="divide-y divide-white/8">
              {UPGRADES.map((def) => {
                const lv = save.upgrades[def.key];
                const maxed = lv >= def.maxLevel;
                const cost = upgradeCost(def, lv);
                const canAfford = liveCoins >= cost && !maxed;
                return (
                  <div
                    key={def.key}
                    className="flex items-center justify-between gap-4 py-3 first:pt-1 last:pb-1"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#f5f1e8]">
                          {def.label}
                        </span>
                        <span className="text-xs text-[#f29f4b] tabular-nums">
                          {def.statLabel(lv)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#a9b4c4]">{def.desc}</p>
                      <div className="mt-2 flex items-center gap-1">
                        {Array.from({ length: def.maxLevel }).map((_, i) => (
                          <div
                            key={i}
                            className={`h-1.5 w-6 rounded-full ${
                              i < lv ? 'bg-[#f29f4b]' : 'bg-white/12'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyUpgrade(def.key)}
                      className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold tabular-nums transition-colors ${
                        maxed
                          ? 'bg-white/8 text-[#96a4b8] cursor-default'
                          : canAfford
                            ? 'bg-[#f29f4b] text-[#16202e] hover:bg-[#f6b169]'
                            : 'bg-white/8 text-[#7f8ca0] cursor-not-allowed'
                      }`}
                    >
                      {maxed ? 'Maxed' : `${cost} coins`}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Paint Finish */}
              <section>
                <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-[#b9c4d2]">
                  Cab Paint
                </h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {PAINTS.map((p) => {
                    const unlocked = save.unlockedPaints.includes(p.id);
                    const active = save.customization.paint === p.id;
                    const canBuy = liveCoins >= p.cost;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSelectPaint(p.id)}
                        disabled={!unlocked && !canBuy}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-[#f29f4b] bg-[#f29f4b]/14'
                            : 'border-white/10 bg-[#101823]/75 hover:border-white/25 disabled:opacity-55'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-5 w-5 shrink-0 rounded-full border border-white/25"
                            style={{ backgroundColor: p.hex }}
                          />
                          <span className="truncate text-xs font-medium text-[#f5f1e8]">
                            {p.label}
                          </span>
                        </div>
                        {active ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#f29f4b]" />
                        ) : !unlocked ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] text-[#ffd07f] tabular-nums">
                            <Lock className="h-3 w-3" />
                            {p.cost}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Blade Style */}
              <section>
                <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-[#b9c4d2]">
                  Plow Blade
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {BLADE_STYLES.map((b) => {
                    const unlocked = save.unlockedBlades.includes(b.id);
                    const active = save.customization.bladeStyle === b.id;
                    const canBuy = liveCoins >= b.cost;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onSelectBlade(b.id)}
                        disabled={!unlocked && !canBuy}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#f29f4b] bg-[#f29f4b]/14'
                            : 'border-white/10 bg-[#101823]/75 hover:border-white/25 disabled:opacity-55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#f5f1e8]">{b.label}</span>
                          {active ? (
                            <Check className="h-3.5 w-3.5 text-[#f29f4b]" />
                          ) : !unlocked ? (
                            <span className="text-[11px] text-[#ffd07f] tabular-nums">{b.cost}</span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[11px] text-[#a2afbf]">{b.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Roof Topper */}
              <section>
                <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-[#b9c4d2]">
                  Roof Topper
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {TOPPERS.map((t) => {
                    const unlocked = save.unlockedToppers.includes(t.id);
                    const active = save.customization.topper === t.id;
                    const canBuy = liveCoins >= t.cost;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectTopper(t.id)}
                        disabled={!unlocked && !canBuy}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#f29f4b] bg-[#f29f4b]/14'
                            : 'border-white/10 bg-[#101823]/75 hover:border-white/25 disabled:opacity-55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#f5f1e8]">{t.label}</span>
                          {active ? (
                            <Check className="h-3.5 w-3.5 text-[#f29f4b]" />
                          ) : !unlocked ? (
                            <span className="text-[11px] text-[#ffd07f] tabular-nums">{t.cost}</span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[11px] text-[#a2afbf]">{t.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Snow Spray Trail */}
              <section>
                <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-[#b9c4d2]">
                  Snow Spray Sparkle
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {TRAILS.map((tr) => {
                    const unlocked = save.unlockedTrails.includes(tr.id);
                    const active = save.customization.trail === tr.id;
                    const canBuy = liveCoins >= tr.cost;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => onSelectTrail(tr.id)}
                        disabled={!unlocked && !canBuy}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-[#f29f4b] bg-[#f29f4b]/14'
                            : 'border-white/10 bg-[#101823]/75 hover:border-white/25 disabled:opacity-55'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-white/25"
                            style={{ backgroundColor: tr.color }}
                          />
                          <span className="text-xs font-medium text-[#f5f1e8]">{tr.label}</span>
                        </div>
                        {active ? (
                          <Check className="h-3.5 w-3.5 text-[#f29f4b]" />
                        ) : !unlocked ? (
                          <span className="text-[11px] text-[#ffd07f] tabular-nums">{tr.cost}</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
