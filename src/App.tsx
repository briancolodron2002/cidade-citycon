import { useEffect } from 'react';
import { BottomBar } from './components/BottomBar';
import { BottomBuildDock } from './components/BottomBuildDock';
import { EndGameModal } from './components/EndGameModal';
import { EventModal } from './components/EventModal';
import { LeftMenu } from './components/LeftMenu';
import { Minimap } from './components/Minimap';
import { RightInspector } from './components/RightInspector';
import { TopBar } from './components/TopBar';
import { CityViewport } from './scene/CityViewport';
import { useGameStore } from './store/gameStore';

export default function App() {
  const hudCollapsed = useGameStore((s) => s.hudCollapsed);
  const mapOverlay = useGameStore((s) => s.mapOverlay);
  const tool = useGameStore((s) => s.tool);
  const movingFromTile = useGameStore((s) => s.movingFromTile);
  const toast = useGameStore((s) => s.toast);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => {
      useGameStore.setState((s) => (s.toast?.id === toast.id ? { toast: null } : {}));
    }, 3400);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* 3D Interactive World Canvas */}
      <div className="absolute inset-0 z-0">
        <CityViewport />
      </div>

      {/* Strategy HUD Overlay */}
      <div className="relative z-10 w-full h-full flex flex-col justify-between pointer-events-none">
        {!hudCollapsed && <TopBar />}

        {/* Middle Row: Collapsible Strategy Drawer + Open 3D Center + Right Inspector */}
        <div className="flex-1 min-h-0 flex justify-between relative">
          {!hudCollapsed && <LeftMenu />}

          {/* Center Floating Context Hints & Tactical Minimap */}
          <div className="flex-1 relative pointer-events-none">
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
              {toast && (
                <div
                  className={`px-4 py-2 rounded-lg border text-xs font-medium shadow-lg ${
                    toast.tone === 'error'
                      ? 'bg-rose-950/95 border-rose-500/50 text-rose-100'
                      : toast.tone === 'success'
                      ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100'
                      : toast.tone === 'warning'
                      ? 'bg-amber-950/95 border-amber-500/50 text-amber-100'
                      : 'bg-slate-900/95 border-white/15 text-slate-100'
                  }`}
                >
                  {toast.text}
                </div>
              )}

              {tool === 'move' && (
                <div className="px-3.5 py-1.5 rounded-lg bg-slate-950/90 border border-sky-500/40 text-xs text-sky-200">
                  {movingFromTile
                    ? `Movendo de (${movingFromTile.x}, ${movingFromTile.z}) — clique no terreno de destino`
                    : 'Modo Mover: clique em uma construção para realocar'}
                </div>
              )}

              {mapOverlay !== 'normal' && (
                <div className="px-3.5 py-1.5 rounded-lg bg-slate-950/90 border border-amber-500/30 text-[11px] text-slate-200 flex items-center gap-3">
                  <span className="font-semibold text-amber-400">Mapa Temático</span>
                  <span className="text-rose-400">Crítico / Baixo</span>
                  <span className="text-amber-300">Médio</span>
                  <span className="text-emerald-400">Ótimo / Alto</span>
                </div>
              )}
            </div>

            {/* Tactical Minimap tucked bottom-left of open center */}
            {!hudCollapsed && (
              <div className="hidden md:block absolute bottom-3 left-3">
                <Minimap />
              </div>
            )}

            {/* Subtle Controls Hint Bottom-Center */}
            {!hudCollapsed && (
              <div className="hidden xl:block absolute bottom-3 left-1/2 -translate-x-1/2 text-[11px] text-slate-200/85 bg-slate-950/75 px-3 py-1 rounded border border-white/10 whitespace-nowrap">
                Arraste para girar 360° · Scroll para zoom · WASD para mover · R para rotacionar · Clique em cidadãos ou veículos
              </div>
            )}
          </div>

          {!hudCollapsed && <RightInspector />}
        </div>

        {/* Bottom Build Dock + News Strip */}
        <div className="flex flex-col">
          {!hudCollapsed && <BottomBuildDock />}
          <BottomBar />
        </div>
      </div>

      {/* Modals */}
      <EventModal />
      <EndGameModal />
    </div>
  );
}
