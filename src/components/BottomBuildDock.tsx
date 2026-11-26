import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Building2,
  ChevronDown,
  ChevronUp,
  Coins,
  Hammer,
  Landmark,
  Lock,
  MousePointer,
  Move,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { BUILDING_LIST, CATEGORY_LABELS, CITY_LEVELS, LEVEL_ORDER } from '../data/buildings';
import { generateAllBuildingThumbnails, getBuildingThumbnail } from '../scene/buildingThumbnails';
import { useGameStore } from '../store/gameStore';
import { BuildingCategory, BuildingTypeId } from '../types/game';

const CATEGORIES: BuildingCategory[] = [
  'infrastructure',
  'residential',
  'commercial',
  'industrial',
  'services',
  'leisure',
];

function fmtShort(v: number): string {
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `R$ ${Math.round(v / 1_000)} mil`;
  return `R$ ${Math.round(v)}`;
}

export function BottomBuildDock() {
  const game = useGameStore((s) => s.game);
  const tool = useGameStore((s) => s.tool);
  const selectedBuildingType = useGameStore((s) => s.selectedBuildingType);
  const buildRotation = useGameStore((s) => s.buildRotation);
  const leftDrawerOpen = useGameStore((s) => s.leftDrawerOpen);
  const activeLeftTab = useGameStore((s) => s.activeLeftTab);
  const setTool = useGameStore((s) => s.setTool);
  const setSelectedBuildingType = useGameStore((s) => s.setSelectedBuildingType);
  const rotateBuild = useGameStore((s) => s.rotateBuild);
  const setActiveLeftTab = useGameStore((s) => s.setActiveLeftTab);
  const setLeftDrawerOpen = useGameStore((s) => s.setLeftDrawerOpen);

  const [activeCategory, setActiveCategory] = useState<BuildingCategory>('infrastructure');
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [thumbsReady, setThumbsReady] = useState(false);

  useEffect(() => {
    generateAllBuildingThumbnails();
    setThumbsReady(true);
  }, []);

  const toggleDrawer = (tab: 'realestate' | 'economy' | 'politics') => {
    if (leftDrawerOpen && activeLeftTab === tab) {
      setLeftDrawerOpen(false);
    } else {
      setActiveLeftTab(tab);
      setLeftDrawerOpen(true);
    }
  };

  const items = BUILDING_LIST.filter((b) => b.category === activeCategory);

  return (
    <section className="pointer-events-auto w-full bg-slate-950/92 border-t border-white/10 z-20">
      {/* Top Action & Category Strip */}
      <div className="px-3 py-1.5 flex items-center justify-between gap-2 border-b border-white/10 overflow-x-auto">
        {/* Terrain & Strategy Drawer Shortcuts */}
        <div className="flex items-center gap-1 shrink-0">
          {(
            [
              { id: 'select', label: 'Info', icon: MousePointer },
              { id: 'move', label: 'Mover', icon: Move },
              { id: 'upgrade', label: 'Evoluir', icon: ArrowUpCircle },
              { id: 'demolish', label: 'Demolir', icon: Trash2 },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                tool === id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 border border-white/10 text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={rotateBuild}
            title="Rotacionar construção (Tecla R)"
            className="px-2 py-1 rounded-md bg-slate-900 border border-white/10 text-[11px] font-medium text-amber-300 hover:bg-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span className="font-mono-num">{buildRotation * 90}°</span>
          </button>

          <div className="h-5 w-px bg-white/10 mx-1" />

          {(
            [
              { id: 'realestate', label: 'Imobiliário', icon: Building2 },
              { id: 'economy', label: 'Economia', icon: Coins },
              { id: 'politics', label: 'Política', icon: Landmark },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = leftDrawerOpen && activeLeftTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => toggleDrawer(id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-900 border border-white/10 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Category Tabs + Palette Toggle */}
        <div className="flex items-center gap-1 shrink-0">
          {CATEGORIES.map((cat) => {
            const isActive = paletteOpen && activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setActiveCategory(cat);
                  setPaletteOpen(true);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border border-white/10'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setPaletteOpen((v) => !v)}
            title={paletteOpen ? 'Recolher catálogo de obras' : 'Expandir catálogo de obras'}
            className="ml-1 px-2 py-1 rounded-md bg-slate-900 border border-white/10 text-slate-300 hover:text-white cursor-pointer flex items-center gap-1 text-[11px]"
          >
            <Hammer className="w-3.5 h-3.5 text-emerald-400" />
            {paletteOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Horizontal 3D Thumbnail Building Dock */}
      {paletteOpen && (
        <div className="px-3 py-2 flex items-stretch gap-2 overflow-x-auto">
          {items.map((b) => {
            const locked = LEVEL_ORDER[game.cityLevel] < LEVEL_ORDER[b.unlockLevel];
            const selected = tool === 'build' && selectedBuildingType === b.id;
            const unlockName =
              CITY_LEVELS.find((l) => l.id === b.unlockLevel)?.name ?? b.unlockLevel;
            const thumb = thumbsReady ? getBuildingThumbnail(b.id as BuildingTypeId) : null;

            const statSummary =
              b.housingCapacity > 0
                ? `+${b.housingCapacity} moradias`
                : b.jobs > 0
                ? `+${b.jobs} vagas`
                : b.isUtility === 'power'
                ? 'Energia 7q'
                : b.isUtility === 'water'
                ? 'Água/Saneam.'
                : b.happinessBonus > 0
                ? `+${b.happinessBonus} lazer`
                : 'Via urbana';

            return (
              <button
                key={b.id}
                type="button"
                disabled={locked}
                onClick={() => setSelectedBuildingType(b.id)}
                title={b.description}
                className={`shrink-0 w-44 rounded-lg border p-1.5 flex items-center gap-2 text-left transition-colors ${
                  locked
                    ? 'bg-slate-900/50 border-white/5 opacity-55 cursor-not-allowed'
                    : selected
                    ? 'bg-emerald-950/80 border-emerald-400 cursor-pointer'
                    : 'bg-slate-900/90 border-white/10 hover:border-white/30 cursor-pointer'
                }`}
              >
                <div className="w-12 h-12 rounded-md bg-slate-950 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={b.name}
                      className="w-full h-full object-contain"
                      draggable={false}
                    />
                  ) : (
                    <Building2 className="w-5 h-5 text-slate-500" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-[11px] font-semibold text-slate-100 truncate">
                    {b.name}
                  </div>
                  {locked ? (
                    <div className="text-[10px] text-amber-400 flex items-center gap-1 truncate">
                      <Lock className="w-2.5 h-2.5 shrink-0" />
                      {unlockName}
                    </div>
                  ) : (
                    <div className="font-mono-num text-[11px] font-semibold text-emerald-400">
                      {fmtShort(b.cost)}
                    </div>
                  )}
                  <div className="text-[10px] text-slate-400 truncate font-mono-num">
                    {statSummary}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
