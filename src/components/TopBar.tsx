import {
  Camera,
  FastForward,
  Layers,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sun,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { CITY_LEVELS } from '../data/buildings';
import { useGameStore } from '../store/gameStore';
import { CameraMode, GraphicsQuality, MapOverlayMode } from '../types/game';

const OVERLAY_OPTIONS: { id: MapOverlayMode; label: string }[] = [
  { id: 'normal', label: 'Mapa Normal' },
  { id: 'land_value', label: 'Valor Imobiliário' },
  { id: 'safety', label: 'Segurança' },
  { id: 'traffic', label: 'Trânsito' },
  { id: 'pollution', label: 'Poluição' },
  { id: 'health', label: 'Saúde' },
  { id: 'education', label: 'Educação' },
  { id: 'employment', label: 'Emprego' },
  { id: 'happiness', label: 'Felicidade' },
  { id: 'popularity', label: 'Popularidade Política' },
  { id: 'services', label: 'Cobertura Pública' },
];

const CAMERA_MODES: { id: CameraMode; label: string }[] = [
  { id: 'strategic', label: 'Estratégico' },
  { id: 'drone', label: 'Drone' },
  { id: 'follow', label: 'Seguir' },
];

const QUALITY_OPTIONS: { id: GraphicsQuality; label: string }[] = [
  { id: 'low', label: 'Gráficos: Baixo' },
  { id: 'medium', label: 'Gráficos: Médio' },
  { id: 'high', label: 'Gráficos: Alto' },
  { id: 'ultra', label: 'Gráficos: Ultra' },
];

function formatBRL(v: number): string {
  return `R$ ${Math.round(v).toLocaleString('pt-BR')}`;
}

function getDayPhaseLabel(tod: number): string {
  if (tod >= 5.5 && tod < 7.5) return 'Amanhecer';
  if (tod >= 7.5 && tod < 11.5) return 'Manhã';
  if (tod >= 11.5 && tod < 15.8) return 'Meio-dia';
  if (tod >= 15.8 && tod < 18.5) return 'Entardecer';
  if (tod >= 18.5 && tod < 20.2) return 'Anoitecer';
  return 'Madrugada';
}

export function TopBar() {
  const game = useGameStore((s) => s.game);
  const mapOverlay = useGameStore((s) => s.mapOverlay);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const graphicsQuality = useGameStore((s) => s.graphicsQuality);
  const setMapOverlay = useGameStore((s) => s.setMapOverlay);
  const setCameraMode = useGameStore((s) => s.setCameraMode);
  const setGraphicsQuality = useGameStore((s) => s.setGraphicsQuality);
  const setSimSpeed = useGameStore((s) => s.setSimSpeed);
  const saveGame = useGameStore((s) => s.saveGame);
  const newCity = useGameStore((s) => s.newCity);
  const focusCameraOnTile = useGameStore((s) => s.focusCameraOnTile);

  const levelInfo = CITY_LEVELS.find((l) => l.id === game.cityLevel);
  const net = game.lastFinancialReport.netBalance;
  const isNight = game.timeOfDay >= 18.5 || game.timeOfDay <= 5.8;
  const hh = String(Math.floor(game.timeOfDay)).padStart(2, '0');
  const mm = String(Math.floor((game.timeOfDay % 1) * 60)).padStart(2, '0');

  return (
    <header className="pointer-events-auto w-full bg-slate-950/92 border-b border-white/10 px-3 py-1.5 flex items-center justify-between gap-3 z-20">
      {/* Brand & City Title */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => focusCameraOnTile(10, 11)}
          className="text-left group cursor-pointer"
          title="Centralizar câmera na Prefeitura"
        >
          <div className="font-display font-bold text-sm tracking-tight text-white whitespace-nowrap group-hover:text-emerald-400 transition-colors">
            City Tycoon 4D
          </div>
          <div className="text-[11px] text-slate-400 whitespace-nowrap">
            {game.cityName} · {levelInfo?.name ?? 'Vila'}
          </div>
        </button>
      </div>

      {/* Core Municipal KPIs */}
      <div className="flex items-center gap-4 overflow-x-auto py-0.5">
        <div className="shrink-0">
          <div className="text-[10px] text-slate-400">Tesouro</div>
          <div className="font-mono-num text-xs font-semibold text-emerald-400 whitespace-nowrap">
            {formatBRL(game.treasury)}
          </div>
        </div>

        <div className="h-5 w-px bg-white/10 shrink-0" />

        <div className="shrink-0">
          <div className="text-[10px] text-slate-400">Saldo/Mês</div>
          <div
            className={`font-mono-num text-xs font-semibold flex items-center gap-1 whitespace-nowrap ${
              net >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {net >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            {net >= 0 ? '+' : ''}
            {formatBRL(net)}
          </div>
        </div>

        <div className="h-5 w-px bg-white/10 shrink-0" />

        <div className="shrink-0">
          <div className="text-[10px] text-slate-400">População</div>
          <div className="font-mono-num text-xs font-semibold text-slate-100 whitespace-nowrap">
            {game.indicators.population.toLocaleString('pt-BR')} hab.
          </div>
        </div>

        <div className="h-5 w-px bg-white/10 shrink-0" />

        <div className="shrink-0">
          <div className="text-[10px] text-slate-400">Popularidade</div>
          <div
            className={`font-mono-num text-xs font-semibold whitespace-nowrap ${
              game.indicators.popularity >= 60
                ? 'text-emerald-400'
                : game.indicators.popularity >= 40
                ? 'text-amber-400'
                : 'text-rose-400'
            }`}
          >
            {game.indicators.popularity}%
          </div>
        </div>

        <div className="h-5 w-px bg-white/10 shrink-0" />

        <div className="shrink-0">
          <div className="text-[10px] text-slate-400">Qualidade de Vida</div>
          <div className="font-mono-num text-xs font-semibold text-sky-400 whitespace-nowrap">
            {game.indicators.qualityOfLife}/100
          </div>
        </div>
      </div>

      {/* Camera, Quality, Thematic Overlay, 4D Clock & Speed + Save */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Camera Mode */}
        <label className="hidden md:flex items-center gap-1 bg-slate-900 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-slate-200">
          <Camera className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <select
            aria-label="Modo de câmera"
            value={cameraMode}
            onChange={(e) => setCameraMode(e.target.value as CameraMode)}
            className="bg-transparent text-[11px] text-slate-100 focus:outline-none cursor-pointer"
          >
            {CAMERA_MODES.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-slate-900 text-slate-100">
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Graphics Quality Preset */}
        <label className="hidden lg:flex items-center gap-1 bg-slate-900 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-slate-200">
          <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <select
            aria-label="Qualidade gráfica"
            value={graphicsQuality}
            onChange={(e) => setGraphicsQuality(e.target.value as GraphicsQuality)}
            className="bg-transparent text-[11px] text-slate-100 focus:outline-none cursor-pointer"
          >
            {QUALITY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-slate-900 text-slate-100">
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Thematic Map Selector */}
        <label className="flex items-center gap-1 bg-slate-900 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-slate-200">
          <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <select
            aria-label="Mapa temático"
            value={mapOverlay}
            onChange={(e) => setMapOverlay(e.target.value as MapOverlayMode)}
            className="bg-transparent text-[11px] text-slate-100 focus:outline-none cursor-pointer"
          >
            {OVERLAY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-slate-900 text-slate-100">
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Date & 6-Phase Day/Night */}
        <div
          className="flex items-center gap-1.5 bg-slate-900 border border-white/10 rounded-lg px-2 py-1"
          title={`Fase solar: ${getDayPhaseLabel(game.timeOfDay)}`}
        >
          {isNight ? (
            <Moon className="w-3.5 h-3.5 text-sky-300" />
          ) : (
            <Sun className="w-3.5 h-3.5 text-amber-300" />
          )}
          <span className="font-mono-num text-[11px] text-slate-100 whitespace-nowrap">
            {String(game.day).padStart(2, '0')}/{String(game.month).padStart(2, '0')}/{game.year} · {hh}:{mm}
          </span>
        </div>

        {/* Simulation Speed Controls */}
        <div className="flex items-center bg-slate-900 border border-white/10 rounded-lg p-0.5">
          {(
            [
              { s: 0, label: 'Pausa', icon: Pause },
              { s: 1, label: '1x', icon: Play },
              { s: 2, label: '2x', icon: null },
              { s: 4, label: '4x', icon: null },
              { s: 8, label: '8x', icon: FastForward },
            ] as const
          ).map(({ s, label, icon: Icon }) => (
            <button
              key={s}
              type="button"
              onClick={() => setSimSpeed(s)}
              className={`px-1.5 py-0.5 text-[11px] font-medium rounded-md transition-colors flex items-center gap-0.5 cursor-pointer whitespace-nowrap ${
                game.simSpeed === s
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {Icon && <Icon className="w-3 h-3" />}
              {s === 0 ? '' : label}
            </button>
          ))}
        </div>

        {/* Save & Reset */}
        <button
          type="button"
          onClick={saveGame}
          title="Salvar progresso localmente"
          className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <Save className="w-3.5 h-3.5 text-emerald-400" />
          Salvar
        </button>
        <button
          type="button"
          onClick={() => newCity('Nova Esperança')}
          title="Iniciar nova cidade"
          className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Nova
        </button>
      </div>
    </header>
  );
}
