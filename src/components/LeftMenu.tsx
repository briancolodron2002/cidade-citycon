import { useState } from 'react';
import { Building2, Coins, Landmark, X } from 'lucide-react';
import { MUNICIPAL_POLICIES } from '../data/eventsAndPolicies';
import { GRID_SIZE } from '../simulation/cityEngine';
import { LeftMenuTab, useGameStore } from '../store/gameStore';

function fmt(n: number): string {
  return `R$ ${Math.round(n).toLocaleString('pt-BR')}`;
}

export function LeftMenu() {
  const game = useGameStore((s) => s.game);
  const leftDrawerOpen = useGameStore((s) => s.leftDrawerOpen);
  const activeLeftTab = useGameStore((s) => s.activeLeftTab);
  const setActiveLeftTab = useGameStore((s) => s.setActiveLeftTab);
  const setLeftDrawerOpen = useGameStore((s) => s.setLeftDrawerOpen);
  const setTaxRate = useGameStore((s) => s.setTaxRate);
  const setBudgetAllocation = useGameStore((s) => s.setBudgetAllocation);
  const proposePolicy = useGameStore((s) => s.proposePolicy);
  const negotiateCouncilSupport = useGameStore((s) => s.negotiateCouncilSupport);
  const runElectionCampaign = useGameStore((s) => s.runElectionCampaign);
  const resignMandate = useGameStore((s) => s.resignMandate);
  const focusCameraOnTile = useGameStore((s) => s.focusCameraOnTile);
  const selectTile = useGameStore((s) => s.selectTile);
  const completeAuction = useGameStore((s) => s.completeAuction);
  const cancelAuction = useGameStore((s) => s.cancelAuction);

  const [confirmResign, setConfirmResign] = useState(false);

  if (!leftDrawerOpen) return null;

  const currentTab: LeftMenuTab = activeLeftTab === 'build' ? 'realestate' : activeLeftTab;

  const tabs: { id: 'realestate' | 'economy' | 'politics'; label: string; icon: typeof Building2 }[] = [
    { id: 'realestate', label: 'Imobiliário', icon: Building2 },
    { id: 'economy', label: 'Economia', icon: Coins },
    { id: 'politics', label: 'Política', icon: Landmark },
  ];

  // Real Estate stats
  let municipalCount = 0;
  let privateCount = 0;
  let forSaleCount = 0;
  const conflictCoords: { x: number; z: number }[] = [];
  let sumLandVal = 0;
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = game.tiles[x][z];
      sumLandVal += t.landValue;
      if (t.ownership === 'municipal') municipalCount++;
      else if (t.ownership === 'private') privateCount++;
      else if (t.ownership === 'for_sale') forSaleCount++;
      else if (t.ownership === 'occupied_conflict') conflictCoords.push({ x, z });
    }
  }
  const avgLandValue = Math.round(sumLandVal / (GRID_SIZE * GRID_SIZE));

  return (
    <aside className="pointer-events-auto w-80 max-w-[85vw] h-full flex flex-col bg-slate-950/94 border-r border-white/10 z-20 overflow-hidden shadow-2xl">
      {/* Main Tab Bar + Close */}
      <div className="flex items-center border-b border-white/10 bg-slate-900/90 shrink-0">
        <nav className="grid grid-cols-3 flex-1">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveLeftTab(id)}
              className={`py-2.5 px-1 flex flex-col items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                currentTab === id
                  ? 'text-emerald-400 bg-slate-950 border-b-2 border-emerald-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="whitespace-nowrap">{label}</span>
            </button>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => setLeftDrawerOpen(false)}
          aria-label="Fechar painel de gestão"
          className="p-2.5 text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {currentTab === 'realestate' && (
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-2">
              <div className="text-xs font-semibold text-white">Mercado Imobiliário Municipal</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Clique em qualquer terreno no mapa 3D para comprar lotes para o patrimônio público,
                vender ou leiloar terrenos municipais, instituir bairros planejados ou conceder áreas ao setor privado.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
                <div>
                  <div className="text-[11px] text-slate-400">Valor Médio do Lote</div>
                  <div className="font-mono-num font-semibold text-amber-400">{fmt(avgLandValue)}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Alíquota ITBI</div>
                  <div className="font-mono-num font-semibold text-sky-400">{game.taxes.itbi.toFixed(1)}%</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Lotes Públicos</div>
                  <div className="font-mono-num font-semibold text-emerald-400">{municipalCount}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Lotes Privados / Livres</div>
                  <div className="font-mono-num font-semibold text-slate-200">
                    {privateCount} / {forSaleCount}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Bairros Planejados</div>
                  <div className="font-mono-num font-semibold text-emerald-300">
                    {game.plannedDistricts.length}
                  </div>
                </div>
              </div>
            </div>

            {game.activeAuction && (
              <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/40 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-emerald-300">
                    Leilão Ativo · Quadra ({game.activeAuction.tileX}, {game.activeAuction.tileZ})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      selectTile(game.activeAuction!.tileX, game.activeAuction!.tileZ);
                      focusCameraOnTile(game.activeAuction!.tileX, game.activeAuction!.tileZ);
                    }}
                    className="text-[11px] text-sky-300 underline cursor-pointer"
                  >
                    Focar
                  </button>
                </div>
                <div className="text-[11px] text-slate-300">
                  Maior lance:{' '}
                  <strong className="text-amber-300 font-mono-num">
                    {fmt(game.activeAuction.currentBid)}
                  </strong>{' '}
                  ({game.activeAuction.highestBidder})
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => completeAuction()}
                    className="flex-1 py-1.5 px-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Concluir Leilão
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

            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Conflitos Fundiários</span>
                <span className="font-mono-num text-xs text-amber-400">
                  {conflictCoords.length} ativo(s)
                </span>
              </div>
              {conflictCoords.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Nenhuma ocupação ou disputa de propriedade registrada no momento.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {conflictCoords.map((c) => (
                    <button
                      key={`${c.x}_${c.z}`}
                      type="button"
                      onClick={() => {
                        selectTile(c.x, c.z);
                        focusCameraOnTile(c.x, c.z);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded bg-amber-950/40 border border-amber-500/30 hover:border-amber-400 text-xs text-amber-200 cursor-pointer flex items-center justify-between"
                    >
                      <span>Ocupação na quadra ({c.x}, {c.z})</span>
                      <span className="text-[11px] underline">Ir até local</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-2 text-xs">
              <div className="font-semibold text-white">Indicadores de Habitação</div>
              <div className="flex justify-between">
                <span className="text-slate-400">Capacidade Habitacional</span>
                <span className="font-mono-num text-slate-100">
                  {game.indicators.housingCapacity} moradias
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Déficit Habitacional</span>
                <span
                  className={`font-mono-num ${
                    game.indicators.housingDeficit > 20 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {game.indicators.housingDeficit} pessoas
                </span>
              </div>
            </div>
          </div>
        )}

        {currentTab === 'economy' && (
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-3">
              <div className="text-xs font-semibold text-white">Alíquotas Tributárias</div>
              {(
                [
                  { key: 'iptu', label: 'IPTU (Imóveis)', min: 0.5, max: 3.5, step: 0.1 },
                  { key: 'iss', label: 'ISS (Serviços e Ind.)', min: 1.0, max: 6.0, step: 0.2 },
                  { key: 'itbi', label: 'ITBI (Transações)', min: 1.0, max: 5.0, step: 0.2 },
                ] as const
              ).map((tax) => (
                <div key={tax.key} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">{tax.label}</span>
                    <span className="font-mono-num font-semibold text-amber-400">
                      {game.taxes[tax.key].toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={tax.min}
                    max={tax.max}
                    step={tax.step}
                    value={game.taxes[tax.key]}
                    onChange={(e) => setTaxRate(tax.key, parseFloat(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>
              ))}
            </div>

            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-3">
              <div className="text-xs font-semibold text-white">Orçamento por Pasta</div>
              {(
                [
                  { key: 'health', label: 'Saúde Pública' },
                  { key: 'education', label: 'Educação' },
                  { key: 'security', label: 'Segurança Municipal' },
                  { key: 'transport', label: 'Transporte Urbano' },
                  { key: 'infrastructure', label: 'Infraestrutura' },
                  { key: 'socialPrograms', label: 'Programas Sociais' },
                ] as const
              ).map((b) => (
                <div key={b.key} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">{b.label}</span>
                    <span className="font-mono-num font-semibold text-sky-400">
                      {game.budgets[b.key]}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={b.key === 'socialPrograms' ? 0 : 50}
                    max={150}
                    step={5}
                    value={game.budgets[b.key]}
                    onChange={(e) => setBudgetAllocation(b.key, parseInt(e.target.value, 10))}
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                </div>
              ))}
            </div>

            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-1.5 text-xs">
              <div className="font-semibold text-white mb-1">
                Fechamento Mensal ({String(game.lastFinancialReport.month).padStart(2, '0')}/
                {game.lastFinancialReport.year})
              </div>
              <div className="flex justify-between text-slate-300">
                <span>IPTU + ISS + ITBI</span>
                <span className="font-mono-num text-emerald-400">
                  +{fmt(
                    game.lastFinancialReport.iptuRevenue +
                      game.lastFinancialReport.issRevenue +
                      game.lastFinancialReport.itbiRevenue
                  )}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Repasses + Tarifas + Concessões</span>
                <span className="font-mono-num text-emerald-400">
                  +{fmt(
                    game.lastFinancialReport.transfersRevenue +
                      game.lastFinancialReport.serviceFeesRevenue +
                      game.lastFinancialReport.concessionsRevenue
                  )}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Folha + Pastas + Manutenção</span>
                <span className="font-mono-num text-rose-400">
                  -{fmt(game.lastFinancialReport.totalExpense)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-white/10 font-semibold">
                <span>Resultado Líquido</span>
                <span
                  className={`font-mono-num ${
                    game.lastFinancialReport.netBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {fmt(game.lastFinancialReport.netBalance)}
                </span>
              </div>
              <div className="flex justify-between text-slate-400 pt-1">
                <span>Dívida Municipal</span>
                <span className="font-mono-num text-amber-400">{fmt(game.debt)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Desemprego</span>
                <span className="font-mono-num text-slate-200">{game.indicators.unemploymentRate}%</span>
              </div>
            </div>
          </div>
        )}

        {currentTab === 'politics' && (
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-2 text-xs">
              <div className="font-semibold text-white">
                {game.politics.mandateNumber}º Mandato ({game.politics.mandateStartYear}–
                {game.politics.mandateEndYear})
              </div>
              <div className="text-[11px] text-slate-400">
                {game.politics.mayorName} · {game.politics.viceMayorName}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
                <div>
                  <div className="text-[11px] text-slate-400">Apoio na Câmara</div>
                  <div className="font-mono-num font-semibold text-emerald-400">
                    {game.politics.councilorsFavor}/9 vereadores ({game.politics.councilSupport}%)
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Risco Político</div>
                  <div
                    className={`font-mono-num font-semibold ${
                      game.politics.scandalRisk > 45 ? 'text-rose-400' : 'text-slate-200'
                    }`}
                  >
                    {game.politics.scandalRisk}%
                  </div>
                </div>
              </div>

              {game.politics.impeachmentStage !== 'none' && (
                <div className="p-2 rounded bg-rose-950/60 border border-rose-500/40 text-rose-200 text-[11px]">
                  Processo de Impeachment em curso: fase{' '}
                  <strong className="uppercase">{game.politics.impeachmentStage}</strong> (
                  {game.politics.impeachmentDaysLeft} dias).
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={negotiateCouncilSupport}
                  className="flex-1 py-1.5 px-2 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-medium text-slate-100 cursor-pointer"
                >
                  Articular Base (R$ 65 mil)
                </button>
                <button
                  type="button"
                  onClick={runElectionCampaign}
                  className="flex-1 py-1.5 px-2 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-medium text-slate-100 cursor-pointer"
                >
                  Divulgar Ações (R$ 90 mil)
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-white">Projetos de Lei e Políticas</div>
              {MUNICIPAL_POLICIES.map((pol) => {
                const isActive = game.politics.activePolicies.includes(pol.id);
                const pending = game.politics.pendingPolicies.find((p) => p.id === pol.id);
                return (
                  <div
                    key={pol.id}
                    className="p-2.5 rounded-lg bg-slate-900 border border-white/10 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">{pol.title}</span>
                      <span className="font-mono-num text-[11px] text-emerald-400 whitespace-nowrap">
                        {fmt(pol.cost)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">{pol.description}</p>
                    <div className="text-[11px] text-sky-300">{pol.effectsSummary}</div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-400 font-mono-num">
                        Mín. Câmara: {pol.minCouncilSupport}% · +{fmt(pol.monthlyCost)}/m
                      </span>
                      {isActive ? (
                        <span className="text-[11px] font-semibold text-emerald-400">Em vigor</span>
                      ) : pending ? (
                        <span className="text-[11px] font-semibold text-amber-400">
                          {pending.daysRemaining}d restantes
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => proposePolicy(pol.id)}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-medium text-white cursor-pointer"
                        >
                          Propor
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-2">
              <div className="text-xs font-semibold text-white">
                Conquistas ({game.achievements.filter((a) => a.unlocked).length}/
                {game.achievements.length})
              </div>
              <div className="space-y-1.5">
                {game.achievements.map((a) => (
                  <div
                    key={a.id}
                    className={`text-[11px] p-1.5 rounded border ${
                      a.unlocked
                        ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
                        : 'bg-slate-950/40 border-white/5 text-slate-500'
                    }`}
                  >
                    <div className="font-semibold">{a.title}</div>
                    <div>{a.description}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-1">
              {!confirmResign ? (
                <button
                  type="button"
                  onClick={() => setConfirmResign(true)}
                  className="w-full py-2 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-950/40 text-xs font-medium cursor-pointer"
                >
                  Renunciar ao Mandato
                </button>
              ) : (
                <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/40 space-y-2 text-xs">
                  <div className="text-rose-200">Confirmar renúncia e encerrar administração?</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={resignMandate}
                      className="flex-1 py-1 rounded bg-rose-600 text-white font-medium cursor-pointer"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResign(false)}
                      className="flex-1 py-1 rounded bg-slate-800 text-slate-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
