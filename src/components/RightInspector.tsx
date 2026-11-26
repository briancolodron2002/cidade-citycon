import {
  ArrowUpCircle,
  CheckCircle2,
  Eye,
  Gavel,
  HandCoins,
  MapPin,
  Move,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { BUILDINGS } from '../data/buildings';
import { getBuildingThumbnail } from '../scene/buildingThumbnails';
import { PLANNED_DISTRICT_COST, useGameStore } from '../store/gameStore';

function fmt(v: number): string {
  return `R$ ${Math.round(v).toLocaleString('pt-BR')}`;
}

const ROUTINE_LABELS: Record<string, string> = {
  at_home: 'Em casa',
  commuting_work: 'Indo ao trabalho',
  working: 'Trabalhando',
  school: 'Na escola',
  shopping: 'No comércio',
  leisure: 'Área de lazer',
  protesting: 'Em manifestação cívica',
};

export function RightInspector() {
  const game = useGameStore((s) => s.game);
  const selectedTile = useGameStore((s) => s.selectedTile);
  const selectedCitizenId = useGameStore((s) => s.selectedCitizenId);
  const followCitizenId = useGameStore((s) => s.followCitizenId);
  const followVehicleId = useGameStore((s) => s.followVehicleId);
  const clearSelection = useGameStore((s) => s.clearSelection);
  const setFollowCitizen = useGameStore((s) => s.setFollowCitizen);
  const setFollowVehicle = useGameStore((s) => s.setFollowVehicle);
  const upgradeBuildingAt = useGameStore((s) => s.upgradeBuildingAt);
  const demolishAt = useGameStore((s) => s.demolishAt);
  const startMoveAt = useGameStore((s) => s.startMoveAt);
  const buyLand = useGameStore((s) => s.buyLand);
  const sellLand = useGameStore((s) => s.sellLand);
  const openAuction = useGameStore((s) => s.openAuction);
  const completeAuction = useGameStore((s) => s.completeAuction);
  const cancelAuction = useGameStore((s) => s.cancelAuction);
  const grantConcession = useGameStore((s) => s.grantConcession);
  const togglePlannedDistrict = useGameStore((s) => s.togglePlannedDistrict);
  const regularizeConflictTile = useGameStore((s) => s.regularizeConflictTile);

  const citizen = selectedCitizenId
    ? game.citizens.find((c) => c.id === selectedCitizenId) ?? null
    : null;
  const tile = selectedTile ? game.tiles[selectedTile.x]?.[selectedTile.z] ?? null : null;
  const vehicle = followVehicleId
    ? game.vehicles.find((v) => v.id === followVehicleId) ?? null
    : null;

  if (!citizen && !tile && !vehicle) return null;

  return (
    <aside className="pointer-events-auto w-80 max-w-[85vw] h-full bg-slate-950/94 border-l border-white/10 z-20 flex flex-col overflow-hidden shadow-2xl">
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between bg-slate-900/90">
        <span className="text-xs font-semibold text-white">
          {citizen
            ? 'Ficha do Cidadão'
            : vehicle
            ? 'Acompanhando Veículo'
            : `Quadra (${tile!.x}, ${tile!.z})`}
        </span>
        <button
          type="button"
          onClick={clearSelection}
          aria-label="Fechar painel"
          className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {vehicle && !citizen && !tile && (
          <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-3 text-xs">
            <div className="font-display text-base font-semibold text-white">
              {vehicle.kind === 'bus'
                ? 'Ônibus Municipal'
                : vehicle.kind === 'truck'
                ? 'Caminhão de Cargas'
                : 'Veículo Urbano'}
            </div>
            <div className="space-y-1 text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Quadra atual</span>
                <span className="font-mono-num">
                  ({vehicle.tileX}, {vehicle.tileZ})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Velocidade</span>
                <span className="font-mono-num">{(vehicle.speed * 7.5).toFixed(0)} km/h</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFollowVehicle(null)}
              className="w-full py-2 px-3 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer flex items-center justify-center gap-2"
            >
              <Eye className="w-4 h-4" />
              Sair do Modo Acompanhamento
            </button>
          </div>
        )}

        {citizen && (
          <>
            <div className="space-y-1">
              <div className="font-display text-lg font-semibold text-white">{citizen.name}</div>
              <div className="text-xs text-slate-400">
                {citizen.age} anos · {citizen.profession}
              </div>
              <div className="text-xs text-emerald-400 font-mono-num">
                Renda mensal: {fmt(citizen.income)}
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-1.5">
              <div className="text-[11px] text-slate-400">Manifestação local</div>
              <p className="text-xs text-slate-100 italic">"{citizen.thought}"</p>
              <div className="text-[11px] text-sky-300 pt-1">
                Rotina: {ROUTINE_LABELS[citizen.routine] ?? citizen.routine}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {(
                [
                  { label: 'Felicidade', value: citizen.happiness, color: 'bg-emerald-500' },
                  { label: 'Saúde', value: citizen.health, color: 'bg-rose-500' },
                  { label: 'Escolaridade', value: citizen.education, color: 'bg-sky-500' },
                  { label: 'Opinião s/ Prefeitura', value: citizen.opinion, color: 'bg-amber-500' },
                ] as const
              ).map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-300">{bar.label}</span>
                    <span className="font-mono-num text-slate-100">{bar.value}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${bar.color}`}
                      style={{ width: `${Math.max(4, Math.min(100, bar.value))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Situação Laboral</span>
                <span className={citizen.employed ? 'text-emerald-400' : 'text-rose-400'}>
                  {citizen.employed ? 'Empregado(a)' : 'Procurando vaga'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Residência</span>
                <span className="font-mono-num text-slate-200">
                  {citizen.homeTile
                    ? `Quadra (${citizen.homeTile.x}, ${citizen.homeTile.z})`
                    : 'Sem moradia fixa'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Local de Trabalho</span>
                <span className="font-mono-num text-slate-200">
                  {citizen.workTile
                    ? `Quadra (${citizen.workTile.x}, ${citizen.workTile.z})`
                    : '—'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setFollowCitizen(followCitizenId === citizen.id ? null : citizen.id)
              }
              className={`w-full py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                followCitizenId === citizen.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              <Eye className="w-4 h-4" />
              {followCitizenId === citizen.id
                ? 'Parar de Acompanhar'
                : 'Acompanhar Cidadão pela Cidade'}
            </button>
          </>
        )}

        {tile && (
          <>
            {/* Ownership & Value */}
            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Domínio</span>
                <span
                  className={`font-semibold ${
                    tile.ownership === 'municipal'
                      ? 'text-emerald-400'
                      : tile.ownership === 'occupied_conflict'
                      ? 'text-amber-400'
                      : 'text-sky-300'
                  }`}
                >
                  {tile.ownership === 'municipal'
                    ? 'Patrimônio Municipal'
                    : tile.ownership === 'private'
                    ? 'Propriedade Privada'
                    : tile.ownership === 'occupied_conflict'
                    ? 'Ocupação / Conflito'
                    : 'Terreno Disponível'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Titular</span>
                <span className="text-slate-100 truncate max-w-[160px]">{tile.ownerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Valor Imobiliário</span>
                <span className="font-mono-num font-semibold text-amber-400">
                  {fmt(tile.landValue)}
                </span>
              </div>
              <div className="pt-2 border-t border-white/10 grid grid-cols-3 gap-1 text-[11px] text-center">
                <div
                  className={`py-1 rounded ${
                    tile.roadAccess ? 'bg-emerald-950/60 text-emerald-300' : 'bg-slate-950 text-slate-500'
                  }`}
                >
                  Via: {tile.roadAccess ? 'Sim' : 'Não'}
                </div>
                <div
                  className={`py-1 rounded ${
                    tile.hasPower ? 'bg-amber-950/60 text-amber-300' : 'bg-slate-950 text-slate-500'
                  }`}
                >
                  Luz: {tile.hasPower ? 'Sim' : 'Não'}
                </div>
                <div
                  className={`py-1 rounded ${
                    tile.hasWater ? 'bg-sky-950/60 text-sky-300' : 'bg-slate-950 text-slate-500'
                  }`}
                >
                  Água: {tile.hasWater ? 'Sim' : 'Não'}
                </div>
              </div>
            </div>

            {/* Building Details */}
            {tile.building ? (
              (() => {
                const def = BUILDINGS[tile.building!.type];
                const upgCost = Math.round(def.cost * 0.75 * tile.building!.level);
                const thumb = getBuildingThumbnail(tile.building!.type);
                return (
                  <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-2.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      {thumb && (
                        <div className="w-12 h-12 rounded-lg bg-slate-950 border border-white/10 shrink-0 overflow-hidden">
                          <img
                            src={thumb}
                            alt={def.name}
                            className="w-full h-full object-contain"
                            draggable={false}
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-white text-sm truncate">{def.name}</div>
                        <div className="text-[11px] text-slate-400">
                          Nível {tile.building!.level}/3 ·{' '}
                          {tile.building!.isPrivate ? 'Setor Privado' : 'Serviço Público'}
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{def.description}</p>

                    <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-num pt-1 border-t border-white/10">
                      {def.housingCapacity > 0 && (
                        <div>Moradias: {Math.round(def.housingCapacity * (1 + (tile.building!.level - 1) * 0.4))}</div>
                      )}
                      {def.jobs > 0 && (
                        <div>Empregos: {Math.round(def.jobs * (1 + (tile.building!.level - 1) * 0.4))}</div>
                      )}
                      {def.taxRevenueBase > 0 && (
                        <div className="text-emerald-400">Tributos: +{fmt(def.taxRevenueBase)}/m</div>
                      )}
                      {def.maintenance > 0 && (
                        <div className="text-rose-400">Manutenção: -{fmt(def.maintenance)}/m</div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {def.canUpgrade && tile.building!.level < 3 && (
                        <button
                          type="button"
                          onClick={() => upgradeBuildingAt(tile.x, tile.z)}
                          className="py-1.5 px-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                          title={`Melhorar por ${fmt(upgCost)}`}
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          Evoluir
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startMoveAt(tile.x, tile.z)}
                        className="py-1.5 px-2 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Move className="w-3.5 h-3.5" />
                        Mover
                      </button>
                      {tile.building!.type !== 'city_hall' && (
                        <button
                          type="button"
                          onClick={() => demolishAt(tile.x, tile.z)}
                          className="py-1.5 px-2 rounded bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/30 text-rose-200 text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Demolir
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="p-3 rounded-lg bg-slate-900 border border-white/10 text-xs text-slate-400">
                Terreno sem edificação construída.
              </div>
            )}

            {/* Local Neighborhood Metrics */}
            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-1.5 text-xs">
              <div className="font-semibold text-white mb-1">Indicadores da Quadra</div>
              <div className="flex justify-between">
                <span className="text-slate-400">Segurança</span>
                <span className="font-mono-num text-emerald-400">{tile.safetyScore}/100</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Saúde Local</span>
                <span className="font-mono-num text-sky-400">{tile.healthScore}/100</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Educação</span>
                <span className="font-mono-num text-cyan-400">{tile.educationScore}/100</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Poluição</span>
                <span
                  className={`font-mono-num ${
                    tile.pollutionScore > 30 ? 'text-rose-400' : 'text-slate-200'
                  }`}
                >
                  {tile.pollutionScore}/100
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Cobertura Pública</span>
                <span className="font-mono-num text-slate-200">{tile.serviceCoverage}%</span>
              </div>
            </div>

            {/* Banco Imobiliário Actions */}
            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-2">
              <div className="text-xs font-semibold text-white">Ações Imobiliárias</div>
              {tile.ownership === 'occupied_conflict' && (
                <button
                  type="button"
                  onClick={() => regularizeConflictTile(tile.x, tile.z)}
                  className="w-full py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Regularizar Área (R$ 45 mil)
                </button>
              )}
              {tile.ownership !== 'municipal' &&
                !tile.building &&
                tile.ownership !== 'occupied_conflict' && (
                  <button
                    type="button"
                    onClick={() => buyLand(tile.x, tile.z)}
                    className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-medium text-slate-100 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                    Adquirir para Município ({fmt(tile.landValue)})
                  </button>
                )}

              {game.activeAuction &&
                game.activeAuction.tileX === tile.x &&
                game.activeAuction.tileZ === tile.z && (
                  <div className="p-2.5 rounded-lg bg-emerald-950/40 border border-emerald-500/40 space-y-2 text-xs">
                    <div className="font-semibold text-emerald-300">Leilão em Andamento</div>
                    <div className="text-[11px] text-slate-300 space-y-0.5">
                      <div>
                        Lance mínimo:{' '}
                        <span className="font-mono-num text-slate-100">
                          {fmt(game.activeAuction.minBid)}
                        </span>
                      </div>
                      <div>
                        Maior lance:{' '}
                        <span className="font-mono-num font-semibold text-amber-300">
                          {fmt(game.activeAuction.currentBid)}
                        </span>
                      </div>
                      <div>Proponente: {game.activeAuction.highestBidder}</div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => completeAuction()}
                        className="flex-1 py-1.5 px-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Concluir
                      </button>
                      <button
                        type="button"
                        onClick={() => cancelAuction()}
                        className="py-1.5 px-2.5 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-[11px] cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

              {tile.ownership === 'municipal' &&
                !tile.building &&
                !tile.concessionGranted &&
                !(
                  game.activeAuction &&
                  game.activeAuction.tileX === tile.x &&
                  game.activeAuction.tileZ === tile.z
                ) && (
                  <>
                    <button
                      type="button"
                      onClick={() => sellLand(tile.x, tile.z)}
                      className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-medium text-slate-100 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <HandCoins className="w-3.5 h-3.5 text-amber-400" />
                      Vender Lote (+{fmt(tile.landValue)})
                    </button>
                    {!game.activeAuction && (
                      <button
                        type="button"
                        onClick={() => openAuction(tile.x, tile.z)}
                        className="w-full py-2 px-3 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-xs font-medium text-emerald-300 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Gavel className="w-3.5 h-3.5" />
                        Leiloar Terreno Público
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => grantConcession(tile.x, tile.z)}
                      className="w-full py-2 px-3 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-xs font-medium text-sky-300 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Conceder p/ Empreendimento Privado
                    </button>
                  </>
                )}

              <button
                type="button"
                onClick={() => togglePlannedDistrict(tile.x, tile.z)}
                className={`w-full py-2 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-2 cursor-pointer ${
                  tile.plannedDistrictId
                    ? 'bg-emerald-950/60 hover:bg-emerald-900/60 border-emerald-500/50 text-emerald-200'
                    : 'bg-slate-800 hover:bg-slate-700 border-white/10 text-slate-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                {tile.plannedDistrictId
                  ? 'Desativar Bairro Planejado'
                  : `Criar Bairro Planejado (${fmt(PLANNED_DISTRICT_COST)})`}
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
