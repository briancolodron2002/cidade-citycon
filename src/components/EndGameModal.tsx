import { Award, RotateCcw, Vote } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

function fmt(v: number): string {
  return `R$ ${Math.round(v).toLocaleString('pt-BR')}`;
}

export function EndGameModal() {
  const game = useGameStore((s) => s.game);
  const resolveElection = useGameStore((s) => s.resolveElection);
  const newCity = useGameStore((s) => s.newCity);

  if (!game.electionPending && !game.gameEndReason) return null;

  if (game.electionPending) {
    const projectedShare = Math.round(
      game.indicators.popularity * 0.72 +
        game.indicators.qualityOfLife * 0.28 -
        game.politics.scandalRisk * 0.25
    );
    return (
      <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
        <div className="w-full max-w-lg rounded-xl bg-slate-900 border border-white/15 p-6 space-y-5 shadow-2xl">
          <div className="flex items-center gap-3">
            <Vote className="w-6 h-6 text-emerald-400" />
            <div>
              <div className="text-xs text-slate-400">Fim do {game.politics.mandateNumber}º Mandato</div>
              <h2 className="font-display font-bold text-xl text-white">
                Eleições Municipais de {game.cityName}
              </h2>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            Os cidadãos foram às urnas avaliar seus quatro anos à frente da Prefeitura. Os votos serão
            apurados considerando popularidade, qualidade de vida e transparência administrativa.
          </p>

          <div className="grid grid-cols-3 gap-3 p-3 rounded-lg bg-slate-950 border border-white/10 text-xs">
            <div>
              <div className="text-slate-400">Popularidade</div>
              <div className="font-mono-num text-base font-semibold text-white">
                {game.indicators.popularity}%
              </div>
            </div>
            <div>
              <div className="text-slate-400">Qualidade de Vida</div>
              <div className="font-mono-num text-base font-semibold text-sky-400">
                {game.indicators.qualityOfLife}/100
              </div>
            </div>
            <div>
              <div className="text-slate-400">Projeção</div>
              <div
                className={`font-mono-num text-base font-semibold ${
                  projectedShare >= 50 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                ~{Math.max(12, Math.min(89, projectedShare))}%
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => resolveElection()}
            className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm cursor-pointer"
          >
            Apurar Resultado Oficial
          </button>
        </div>
      </div>
    );
  }

  const reasonLabels: Record<NonNullable<typeof game.gameEndReason>, { title: string; desc: string }> = {
    election_lost: {
      title: 'Derrota nas Urnas',
      desc: 'A oposição obteve a maioria dos votos populares e encerrou seu ciclo administrativo.',
    },
    impeachment: {
      title: 'Mandato Cassado por Impeachment',
      desc: 'Após comissão processante e defesa prévia, dois terços da Câmara Municipal votaram pelo afastamento.',
    },
    collapse: {
      title: 'Colapso Fiscal e Administrativo',
      desc: 'A dívida municipal crítica e a perda severa de confiança inviabilizaram a continuidade da gestão.',
    },
    resignation: {
      title: 'Renúncia Voluntária ao Cargo',
      desc: 'Você formalizou a entrega do mandato municipal perante a Câmara de Vereadores.',
    },
  };

  const info = reasonLabels[game.gameEndReason!];

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4">
      <div className="w-full max-w-xl rounded-xl bg-slate-900 border border-white/15 p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-3">
          <Award className="w-6 h-6 text-amber-400" />
          <div>
            <div className="text-xs text-amber-400">Relatório Final de Gestão</div>
            <h2 className="font-display font-bold text-xl text-white">{info.title}</h2>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">{info.desc}</p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-lg bg-slate-950 border border-white/10 text-xs">
          <div>
            <div className="text-slate-400">População Final</div>
            <div className="font-mono-num text-sm font-semibold text-white">
              {game.indicators.population.toLocaleString('pt-BR')} hab.
            </div>
          </div>
          <div>
            <div className="text-slate-400">Tesouro / Dívida</div>
            <div className="font-mono-num text-sm font-semibold text-emerald-400">
              {fmt(game.treasury)} / {fmt(game.debt)}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Qualidade de Vida</div>
            <div className="font-mono-num text-sm font-semibold text-sky-400">
              {game.indicators.qualityOfLife}/100
            </div>
          </div>
          <div>
            <div className="text-slate-400">Desenvolvimento Econ.</div>
            <div className="font-mono-num text-sm font-semibold text-amber-400">
              {game.indicators.economicDevelopment}/100
            </div>
          </div>
          <div>
            <div className="text-slate-400">Popularidade Final</div>
            <div className="font-mono-num text-sm font-semibold text-white">
              {game.indicators.popularity}%
            </div>
          </div>
          <div>
            <div className="text-slate-400">Conquistas</div>
            <div className="font-mono-num text-sm font-semibold text-emerald-400">
              {game.achievements.filter((a) => a.unlocked).length}/{game.achievements.length}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-white">Principais Decisões e Legado</div>
          <ul className="space-y-1 text-xs text-slate-300 list-disc pl-5">
            {game.politics.majorDecisions.slice(0, 6).map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={() => newCity('Nova Esperança')}
          className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Iniciar Nova Cidade
        </button>
      </div>
    </div>
  );
}
