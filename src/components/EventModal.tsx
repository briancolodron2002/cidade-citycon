import { AlertTriangle, Sparkles } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

export function EventModal() {
  const activeEvent = useGameStore((s) => s.game.activeEvent);
  const treasury = useGameStore((s) => s.game.treasury);
  const resolveActiveEvent = useGameStore((s) => s.resolveActiveEvent);

  if (!activeEvent) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-lg rounded-xl bg-slate-900 border border-white/15 shadow-2xl overflow-hidden">
        <div
          className={`px-5 py-4 border-b border-white/10 flex items-center gap-3 ${
            activeEvent.isPositive ? 'bg-emerald-950/50' : 'bg-amber-950/50'
          }`}
        >
          {activeEvent.isPositive ? (
            <Sparkles className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          )}
          <div>
            <div className="text-[11px] font-medium text-slate-300">
              {activeEvent.isPositive ? 'Oportunidade Municipal' : 'Dilema Administrativo'}
            </div>
            <h2 className="font-display font-bold text-lg text-white leading-tight">
              {activeEvent.title}
            </h2>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-200 leading-relaxed">{activeEvent.description}</p>

          <div className="space-y-2.5">
            {activeEvent.choices.map((ch) => {
              const canAfford = ch.cost === 0 || treasury >= ch.cost;
              return (
                <button
                  key={ch.id}
                  type="button"
                  disabled={!canAfford}
                  onClick={() => resolveActiveEvent(ch.id)}
                  className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                    canAfford
                      ? 'bg-slate-950/80 border-white/15 hover:border-emerald-400 cursor-pointer'
                      : 'bg-slate-950/30 border-white/5 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{ch.label}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{ch.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
