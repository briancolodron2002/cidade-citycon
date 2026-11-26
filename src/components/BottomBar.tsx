import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  EyeOff,
  Newspaper,
  Users,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';

export function BottomBar() {
  const game = useGameStore((s) => s.game);
  const hudCollapsed = useGameStore((s) => s.hudCollapsed);
  const toggleHudCollapsed = useGameStore((s) => s.toggleHudCollapsed);
  const focusCameraOnTile = useGameStore((s) => s.focusCameraOnTile);
  const selectCitizen = useGameStore((s) => s.selectCitizen);
  const [newsOpen, setNewsOpen] = useState(false);

  const latestNews = game.news[0];

  const demandText =
    game.indicators.housingDeficit > 20
      ? `Demanda urgente: déficit de ${game.indicators.housingDeficit} moradias`
      : game.indicators.unemploymentRate > 16
      ? `Demanda econômica: desemprego em ${game.indicators.unemploymentRate}%`
      : game.indicators.safety < 55
      ? 'População cobra investimentos em segurança e iluminação'
      : game.indicators.health < 58
      ? 'Moradores pedem ampliação da rede de saúde'
      : 'Cidade em equilíbrio administrativo';

  if (hudCollapsed) {
    return (
      <div className="pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 z-20">
        <button
          type="button"
          onClick={toggleHudCollapsed}
          className="px-4 py-2 rounded-lg bg-slate-950/92 border border-white/15 text-xs font-medium text-slate-100 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
        >
          <ChevronUp className="w-4 h-4 text-emerald-400" />
          Mostrar Interface [H]
        </button>
      </div>
    );
  }

  return (
    <footer className="pointer-events-auto w-full bg-slate-950/95 border-t border-white/10 z-20 relative">
      {/* Expandable Cidade News & Indicators Drawer */}
      {newsOpen && (
        <div className="absolute bottom-full left-4 right-4 mb-2 max-w-4xl mx-auto bg-slate-950/96 border border-white/15 rounded-xl p-4 shadow-2xl max-h-72 overflow-y-auto">
          <div className="flex items-center justify-between pb-2 mb-3 border-b border-white/10">
            <div>
              <h3 className="font-display font-bold text-base text-white">
                Cidade News — Edição Municipal
              </h3>
              <p className="text-[11px] text-slate-400">
                Cobertura independente dos acontecimentos de {game.cityName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNewsOpen(false)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer px-2 py-1"
            >
              Fechar
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {game.news.slice(0, 8).map((item) => (
              <article
                key={item.id}
                className="p-2.5 rounded-lg bg-slate-900 border border-white/10 space-y-1"
              >
                <div className="text-[11px] text-amber-400 font-mono-num">
                  {String(item.day).padStart(2, '0')}/{String(item.month).padStart(2, '0')}/{item.year} ·{' '}
                  {item.category.toUpperCase()}
                </div>
                <div className="text-xs font-semibold text-slate-100 leading-snug">
                  {item.headline}
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">{item.summary}</p>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Compact Bottom Strip */}
      <div className="px-3 py-1 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setNewsOpen((v) => !v)}
          className="flex items-center gap-2 text-left min-w-0 flex-1 hover:bg-white/5 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
        >
          <Newspaper className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="text-[11px] font-semibold text-amber-400 whitespace-nowrap shrink-0">
            Cidade News
          </span>
          <span className="text-[11px] text-slate-200 truncate">
            {latestNews ? latestNews.headline : 'Edição em atualização...'}
          </span>
          {newsOpen ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )}
        </button>

        <div className="hidden lg:flex items-center gap-3.5 text-[11px] text-slate-300 shrink-0 font-mono-num">
          <span>Seg: {game.indicators.safety}%</span>
          <span>Saúde: {game.indicators.health}%</span>
          <span>Educ: {game.indicators.education}%</span>
          <span>Poluição: {game.indicators.pollution}%</span>
          <span className="text-sky-300 font-sans">{demandText}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => focusCameraOnTile(10, 11)}
            title="Focar câmera no centro cívico"
            className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-white/10 text-[11px] text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-3 h-3 text-emerald-400" />
            Centro
          </button>
          <button
            type="button"
            onClick={() => {
              const firstCit = game.citizens[0];
              if (firstCit) selectCitizen(firstCit.id);
            }}
            title="Inspecionar um cidadão aleatório"
            className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-white/10 text-[11px] text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Users className="w-3 h-3 text-sky-400" />
            Cidadão
          </button>
          <button
            type="button"
            onClick={toggleHudCollapsed}
            title="Ocultar interface para admirar a cidade (Tecla H)"
            className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-white/10 text-[11px] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <EyeOff className="w-3 h-3" />
            HUD [H]
          </button>
        </div>
      </div>
    </footer>
  );
}
