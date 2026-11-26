import { useEffect, useRef } from 'react';
import { Compass } from 'lucide-react';
import { BUILDINGS } from '../data/buildings';
import { GRID_SIZE } from '../simulation/cityEngine';
import { useGameStore } from '../store/gameStore';

export function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const game = useGameStore((s) => s.game);
  const selectedTile = useGameStore((s) => s.selectedTile);
  const sceneRevision = useGameStore((s) => s.sceneRevision);
  const overlayRevision = useGameStore((s) => s.overlayRevision);
  const focusCameraOnTile = useGameStore((s) => s.focusCameraOnTile);
  const selectTile = useGameStore((s) => s.selectTile);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const riverH = 12;
    const mapH = h - riverH;
    const cellW = w / GRID_SIZE;
    const cellH = mapH / GRID_SIZE;

    // Background natural grass
    ctx.fillStyle = '#36532b';
    ctx.fillRect(0, 0, w, h);

    // North river band
    ctx.fillStyle = '#0e5a78';
    ctx.fillRect(0, 0, w, riverH);
    ctx.fillStyle = '#9b8b6b';
    ctx.fillRect(0, riverH - 2, w, 2);

    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const tile = game.tiles[x][z];
        const px = x * cellW;
        const pz = riverH + z * cellH;

        if (tile.ownership === 'occupied_conflict') {
          ctx.fillStyle = '#d97706';
          ctx.fillRect(px, pz, cellW, cellH);
        } else if (tile.plannedDistrictId) {
          ctx.fillStyle = '#15803d';
          ctx.fillRect(px, pz, cellW, cellH);
        }

        if (tile.building) {
          const def = BUILDINGS[tile.building.type];
          if (def.isRoad) {
            ctx.fillStyle = tile.building.type === 'avenue' ? '#475569' : '#334155';
            ctx.fillRect(px, pz, cellW, cellH);
          } else {
            ctx.fillStyle =
              def.category === 'residential'
                ? '#f59e0b'
                : def.category === 'commercial'
                ? '#38bdf8'
                : def.category === 'industrial'
                ? '#a855f7'
                : def.category === 'services'
                ? '#e11d48'
                : def.category === 'leisure'
                ? '#22c55e'
                : '#eab308';
            ctx.fillRect(px + 0.6, pz + 0.6, Math.max(1.5, cellW - 1.2), Math.max(1.5, cellH - 1.2));
          }
        } else if (tile.hasTrees) {
          ctx.fillStyle = '#284522';
          ctx.fillRect(px + 1, pz + 1, Math.max(1, cellW - 2), Math.max(1, cellH - 2));
        }
      }
    }

    if (selectedTile) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        selectedTile.x * cellW - 0.5,
        riverH + selectedTile.z * cellH - 0.5,
        cellW + 1,
        cellH + 1
      );
    }
  }, [game.tiles, selectedTile, sceneRevision, overlayRevision]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = Math.max(0, (e.clientY - rect.top - 10) / (rect.height - 10));
    const tx = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(rx * GRID_SIZE)));
    const tz = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(ry * GRID_SIZE)));
    focusCameraOnTile(tx, tz);
    selectTile(tx, tz);
  };

  return (
    <div className="pointer-events-auto bg-slate-950/92 border border-white/15 rounded-xl p-2 shadow-xl flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[10px] font-medium text-slate-300 px-0.5">
        <span className="flex items-center gap-1">
          <Compass className="w-3 h-3 text-emerald-400" />
          Mapa Tático
        </span>
        <span className="font-mono-num text-slate-400">24×24</span>
      </div>
      <canvas
        ref={canvasRef}
        width={136}
        height={146}
        onClick={handleClick}
        title="Clique para centralizar câmera na quadra"
        className="w-[136px] h-[146px] rounded-lg border border-white/10 cursor-crosshair block"
      />
    </div>
  );
}
