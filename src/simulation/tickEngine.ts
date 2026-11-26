import { BUILDINGS } from '../data/buildings';
import {
  EVENT_TEMPLATES,
  MUNICIPAL_POLICIES,
  PRIVATE_OWNERS,
} from '../data/eventsAndPolicies';
import { BuildingTypeId, GameStateSnapshot, GridTile, MonthlyFinancialReport } from '../types/game';
import {
  addNews,
  clamp,
  createBuilding,
  GRID_SIZE,
  nextId,
  randItem,
  recomputeCityFields,
  syncVisibleAgents,
} from './cityEngine';

export function processPrivateUrbanEvolution(state: GameStateSnapshot): boolean {
  const tiles = state.tiles;
  let changed = false;

  // 1. Private upgrade of existing thriving private buildings
  if (state.indicators.qualityOfLife > 62 && Math.random() < 0.55) {
    const upgradables: GridTile[] = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const t = tiles[x][z];
        if (
          t.building &&
          t.building.isPrivate &&
          BUILDINGS[t.building.type].canUpgrade &&
          t.building.level < 3 &&
          t.hasPower &&
          t.hasWater
        ) {
          upgradables.push(t);
        }
      }
    }
    if (upgradables.length > 0) {
      const target = randItem(upgradables);
      target.building!.level = (target.building!.level + 1) as 1 | 2 | 3;
      addNews(
        state,
        `Imóvel privado evolui para padrão Nível ${target.building!.level}`,
        `Valorização urbana estimula reforma e ampliação de ${BUILDINGS[target.building!.type].name} na quadra (${target.x}, ${target.z}).`,
        'cidade'
      );
      changed = true;
    }
  }

  // 2. Organic private development on serviced private lots when demand exists
  if (
    state.indicators.economicDevelopment >= 35 &&
    (state.indicators.housingDeficit > 10 || state.indicators.unemploymentRate > 12) &&
    Math.random() < 0.4
  ) {
    const servicedPrivateLots: GridTile[] = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const t = tiles[x][z];
        if (
          !t.building &&
          t.ownership === 'private' &&
          t.roadAccess &&
          t.hasPower &&
          t.hasWater
        ) {
          servicedPrivateLots.push(t);
        }
      }
    }
    if (servicedPrivateLots.length > 0) {
      const lot = randItem(servicedPrivateLots);
      const chosenType: BuildingTypeId =
        state.indicators.housingDeficit > 10 ? 'house_medium' : 'bakery';
      lot.hasTrees = false;
      lot.building = createBuilding(
        chosenType,
        0,
        state.totalDays,
        true,
        lot.ownerName || randItem(PRIVATE_OWNERS)
      );
      addNews(
        state,
        `Iniciativa privada constrói ${BUILDINGS[chosenType].name} na quadra (${lot.x}, ${lot.z})`,
        'Infraestrutura disponível atraiu novo empreendimento privado para o bairro.',
        'economia'
      );
      changed = true;
    }
  }

  return changed;
}

export function closeMonth(state: GameStateSnapshot): void {
  const tiles = state.tiles;
  let iptuBase = 0;
  let issBase = 0;
  let buildingMaintenance = 0;
  let publicJobs = 0;
  let privateBuildingsCount = 0;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const b = tiles[x][z].building;
      if (!b) continue;
      const def = BUILDINGS[b.type];
      const lvlMult = 1 + (b.level - 1) * 0.45;
      if (def.isPublicService) {
        buildingMaintenance += def.maintenance * (1 + (b.level - 1) * 0.25);
        publicJobs += def.jobs;
      } else {
        privateBuildingsCount += 1;
      }

      if (def.category === 'residential' && def.taxRevenueBase > 0) {
        iptuBase += def.taxRevenueBase * lvlMult * (tiles[x][z].landValue / 55000);
      } else if (
        (def.category === 'commercial' || def.category === 'industrial') &&
        def.taxRevenueBase > 0
      ) {
        issBase += def.taxRevenueBase * lvlMult * (0.7 + state.indicators.economicDevelopment / 150);
      }
    }
  }

  const active = new Set(state.politics.activePolicies);
  const issPolicyBonus = active.has('incentivo_industrial') ? 1.12 : 1.0;

  const iptuRevenue = Math.round(iptuBase * (state.taxes.iptu / 1.5));
  const issRevenue = Math.round(issBase * (state.taxes.iss / 3.0) * issPolicyBonus);

  // Organic secondary private market ITBI (never duplicates monthlyLedger.itbiCollected)
  const privateResaleItbi = Math.round(
    privateBuildingsCount * 140 * (state.taxes.itbi / 2.0)
  );
  const ledgerItbi = state.monthlyLedger?.itbiCollected ?? 0;
  const ledgerConcessions = state.monthlyLedger?.concessionsCollected ?? 0;

  const itbiRevenue = ledgerItbi + privateResaleItbi;
  const concessionsRevenue = ledgerConcessions;
  const transfersRevenue = Math.round(18000 + state.indicators.population * 120);
  const serviceFeesRevenue = Math.round(state.indicators.population * 32);

  // Recurring treasury inflow excludes ledgerItbi & ledgerConcessions already deposited at transaction time
  const recurringInflow =
    iptuRevenue +
    issRevenue +
    privateResaleItbi +
    transfersRevenue +
    serviceFeesRevenue;

  const totalRevenue = recurringInflow + ledgerItbi + ledgerConcessions;

  const payrollExpense = Math.round(publicJobs * 260);
  const healthExpense = Math.round(
    (8000 + state.indicators.population * 26) * (state.budgets.health / 100)
  );
  const educationExpense = Math.round(
    (9000 + state.indicators.population * 28) * (state.budgets.education / 100)
  );
  const securityExpense = Math.round(
    (6500 + state.indicators.population * 18) * (state.budgets.security / 100)
  );
  const transportExpense = Math.round(
    (4500 + state.indicators.population * 14) * (state.budgets.transport / 100)
  );
  const infrastructureExpense = Math.round(
    (5000 + state.indicators.population * 12) * (state.budgets.infrastructure / 100)
  );
  const policyMonthlyCost = state.politics.activePolicies.reduce((acc, pid) => {
    const p = MUNICIPAL_POLICIES.find((x) => x.id === pid);
    return acc + (p ? p.monthlyCost : 0);
  }, 0);
  const socialExpense = Math.round(
    state.indicators.population * 16 * (state.budgets.socialPrograms / 100) + policyMonthlyCost
  );
  const maintenanceExpense = Math.round(
    buildingMaintenance * (state.budgets.infrastructure / 100)
  );
  const debtInterestExpense = state.debt > 0 ? Math.round(state.debt * 0.025) : 0;

  const totalExpense =
    payrollExpense +
    healthExpense +
    educationExpense +
    securityExpense +
    transportExpense +
    infrastructureExpense +
    maintenanceExpense +
    socialExpense +
    debtInterestExpense;

  const recurringNet = recurringInflow - totalExpense;
  state.treasury += recurringNet;

  if (state.treasury < 0) {
    state.debt += Math.abs(state.treasury);
    state.treasury = 0;
  } else if (state.debt > 0 && recurringNet > 0) {
    const paydown = Math.min(state.debt, Math.round(recurringNet * 0.5));
    state.debt -= paydown;
    state.treasury -= paydown;
  }

  const report: MonthlyFinancialReport = {
    month: state.month,
    year: state.year,
    iptuRevenue,
    issRevenue,
    itbiRevenue,
    transfersRevenue,
    serviceFeesRevenue,
    concessionsRevenue,
    totalRevenue,
    payrollExpense,
    healthExpense,
    educationExpense,
    securityExpense,
    transportExpense,
    infrastructureExpense,
    maintenanceExpense,
    socialExpense,
    debtInterestExpense,
    totalExpense,
    netBalance: totalRevenue - totalExpense,
  };
  state.lastFinancialReport = report;
  state.monthlyLedger = {
    itbiCollected: 0,
    concessionsCollected: 0,
    landSalesCollected: 0,
  };

  // Monthly population migration based on updated indicators
  const attractivity =
    (state.indicators.qualityOfLife - 48) * 0.35 +
    (15 - state.indicators.unemploymentRate) * 0.3 +
    (state.indicators.housingCapacity - state.indicators.population) * 0.08;
  const popDelta = clamp(Math.round(attractivity), -14, 28);
  state.indicators.population = Math.max(40, state.indicators.population + popDelta);

  recomputeCityFields(state);
  syncVisibleAgents(state);

  if (report.netBalance < -35000) {
    addNews(
      state,
      'Déficit mensal acende alerta fiscal na Câmara Municipal',
      `As contas do mês fecharam com saldo negativo de R$ ${Math.abs(report.netBalance).toLocaleString('pt-BR')}.`,
      'economia'
    );
  } else if (report.netBalance > 45000) {
    addNews(
      state,
      'Superávit fortalece capacidade de investimento da Prefeitura',
      `Arrecadação superou despesas em R$ ${report.netBalance.toLocaleString('pt-BR')} neste mês.`,
      'economia'
    );
  }
}

export function stepSimulationDay(state: GameStateSnapshot): void {
  if (
    state.gameEndReason ||
    state.activeEvent ||
    state.electionPending ||
    state.activeAuction
  ) {
    return;
  }

  state.day += 1;
  state.totalDays += 1;

  if (state.day > 30) {
    state.day = 1;
    state.month += 1;
    if (state.month > 12) {
      state.month = 1;
      state.year += 1;
    }

    // 1. Private constructions and private building upgrades
    processPrivateUrbanEvolution(state);

    // 2. Recalculate urban indicators BEFORE monthly financial closing
    recomputeCityFields(state);
    syncVisibleAgents(state);

    // 3. Monthly financial closing
    closeMonth(state);
  }

  // Advance pending policies
  const stillPending: { id: string; daysRemaining: number }[] = [];
  for (const pp of state.politics.pendingPolicies) {
    const left = pp.daysRemaining - 1;
    if (left <= 0) {
      if (!state.politics.activePolicies.includes(pp.id)) {
        state.politics.activePolicies.push(pp.id);
        const pol = MUNICIPAL_POLICIES.find((p) => p.id === pp.id);
        if (pol) {
          addNews(
            state,
            `Programa "${pol.title}" entra em vigor na cidade`,
            pol.effectsSummary,
            'politica'
          );
          state.politics.majorDecisions.unshift(`Implementou: ${pol.title}`);
        }
      }
    } else {
      stillPending.push({ id: pp.id, daysRemaining: left });
    }
  }
  state.politics.pendingPolicies = stillPending;

  recomputeCityFields(state);

  const fiscalBonus =
    state.debt > 500000 ? -8 : state.lastFinancialReport.netBalance > 0 ? 3 : -2;
  const targetPop = clamp(
    Math.round(
      state.indicators.qualityOfLife * 0.65 + state.indicators.happiness * 0.35 + fiscalBonus
    ),
    8,
    98
  );
  if (state.indicators.popularity < targetPop) {
    state.indicators.popularity = Math.min(targetPop, state.indicators.popularity + 1);
  } else if (state.indicators.popularity > targetPop) {
    state.indicators.popularity = Math.max(targetPop, state.indicators.popularity - 1);
  }

  const targetSupport = clamp(
    Math.round(
      state.indicators.popularity * 0.72 +
        (state.debt === 0 ? 14 : -8) -
        state.politics.scandalRisk * 0.3
    ),
    10,
    95
  );
  if (state.politics.councilSupport < targetSupport) state.politics.councilSupport += 1;
  else if (state.politics.councilSupport > targetSupport) state.politics.councilSupport -= 1;
  state.politics.councilorsFavor = clamp(
    Math.round((state.politics.councilSupport / 100) * 9),
    1,
    9
  );
  state.politics.oppositionStrength = 100 - state.politics.councilSupport;

  if (
    state.indicators.housingDeficit > 40 &&
    Math.random() < 0.04 &&
    state.indicators.activeLandConflicts < 3
  ) {
    for (let attempt = 0; attempt < 15; attempt++) {
      const rx = 2 + Math.floor(Math.random() * (GRID_SIZE - 4));
      const rz = 2 + Math.floor(Math.random() * (GRID_SIZE - 4));
      const t = state.tiles[rx][rz];
      if (!t.building && (t.ownership === 'for_sale' || t.ownership === 'private')) {
        t.ownership = 'occupied_conflict';
        t.hasConflictMarker = true;
        addNews(
          state,
          `Ocupação por moradia registrada na quadra (${rx}, ${rz})`,
          'Famílias sem moradia acessível pedem mediação e programa habitacional à Prefeitura.',
          'social'
        );
        break;
      }
    }
  }

  const hasLegalGrounds =
    state.politics.scandalRisk >= 55 ||
    (state.debt > 1800000 && state.politics.councilSupport < 32);

  if (state.politics.impeachmentStage === 'none' && hasLegalGrounds && Math.random() < 0.06) {
    state.politics.impeachmentStage = 'investigation';
    state.politics.impeachmentDaysLeft = 18;
    addNews(
      state,
      'Câmara abre Comissão Processante para investigar gestão municipal',
      'Com base em denúncias administrativas e crise fiscal, vereadores analisam admissibilidade.',
      'politica'
    );
  } else if (state.politics.impeachmentStage !== 'none') {
    state.politics.impeachmentDaysLeft -= 1;
    if (state.politics.impeachmentDaysLeft <= 0) {
      if (state.politics.impeachmentStage === 'investigation') {
        if (state.politics.councilSupport >= 52 && state.politics.scandalRisk < 45) {
          state.politics.impeachmentStage = 'none';
          addNews(
            state,
            'Comissão arquiva pedido de investigação contra a Prefeitura',
            'Maioria dos vereadores considerou os esclarecimentos técnicos suficientes.',
            'politica'
          );
        } else {
          state.politics.impeachmentStage = 'defense';
          state.politics.impeachmentDaysLeft = 15;
          addNews(
            state,
            'Processo avança para fase de defesa prévia do(a) Prefeito(a)',
            'Gestão tem 15 dias para apresentar documentos e recuperar apoio político.',
            'politica'
          );
        }
      } else if (state.politics.impeachmentStage === 'defense') {
        state.politics.impeachmentStage = 'council_vote';
        state.politics.impeachmentDaysLeft = 10;
        addNews(
          state,
          'Plenário da Câmara marca votação decisiva de impeachment',
          'Sessão extraordinária definirá o futuro do mandato em 10 dias.',
          'politica'
        );
      } else if (state.politics.impeachmentStage === 'council_vote') {
        if (state.politics.councilorsFavor <= 3) {
          state.gameEndReason = 'impeachment';
          return;
        } else {
          state.politics.impeachmentStage = 'none';
          state.politics.scandalRisk = Math.max(10, state.politics.scandalRisk - 30);
          addNews(
            state,
            'Câmara rejeita impeachment e mantém mandato do Executivo',
            'Base governista garantiu votos necessários para barrar o afastamento.',
            'politica'
          );
        }
      }
    }
  }

  if (state.debt > 4500000 && state.indicators.popularity < 15) {
    state.gameEndReason = 'collapse';
    return;
  }

  if (state.year >= state.politics.mandateEndYear && state.month === 12 && state.day >= 28) {
    state.electionPending = true;
    return;
  }

  if (state.totalDays > 12 && state.totalDays % 24 === 0 && Math.random() < 0.72) {
    const tpl = randItem(EVENT_TEMPLATES);
    state.activeEvent = {
      ...tpl,
      id: nextId('evt'),
    };
  }

  checkAchievements(state);
}

function checkAchievements(state: GameStateSnapshot): void {
  const unlock = (id: string) => {
    const ach = state.achievements.find((a) => a.id === id);
    if (ach && !ach.unlocked) {
      ach.unlocked = true;
      ach.unlockedDay = state.totalDays;
      addNews(state, `Conquista alcançada: ${ach.title}`, ach.description, 'cidade');
    }
  };

  if (state.treasury >= 6000000) unlock('first_million_profit');
  if (state.indicators.pollution < 20 && state.indicators.population >= 250) {
    unlock('sustainable_city');
  }
  if (state.indicators.education >= 75) unlock('education_excellence');
  if (state.indicators.qualityOfLife >= 78) unlock('high_qol');
  if (
    state.lastFinancialReport.netBalance > 0 &&
    state.debt === 0 &&
    state.totalDays > 30
  ) {
    unlock('fiscal_balance');
  }

  let indCount = 0;
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const b = state.tiles[x][z].building;
      if (b && BUILDINGS[b.type].category === 'industrial') indCount += 1;
    }
  }
  if (indCount >= 4) unlock('industrial_pole');
}
