import { BUILDINGS, CITY_LEVELS, LEVEL_ORDER } from '../data/buildings';
import {
  FIRST_NAMES,
  INITIAL_ACHIEVEMENTS,
  LAST_NAMES,
  PRIVATE_OWNERS,
  PROFESSIONS,
} from '../data/eventsAndPolicies';
import {
  ActiveAuction,
  ActiveGameEvent,
  BuildingInstance,
  BuildingTypeId,
  CitizenAgent,
  CitizenRoutine,
  CityLevelId,
  GameStateSnapshot,
  GridTile,
  NewsArticle,
  PlannedDistrict,
  VehicleAgent,
} from '../types/game';

export const GRID_SIZE = 24;
export const TILE_SIZE = 4;

let uidCounter = 1;
export function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function randItem<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function tileToWorld(x: number, z: number): { wx: number; wz: number } {
  const half = (GRID_SIZE * TILE_SIZE) / 2;
  return {
    wx: x * TILE_SIZE - half + TILE_SIZE / 2,
    wz: z * TILE_SIZE - half + TILE_SIZE / 2,
  };
}

export function worldToTile(wx: number, wz: number): { x: number; z: number } | null {
  const half = (GRID_SIZE * TILE_SIZE) / 2;
  const x = Math.floor((wx + half) / TILE_SIZE);
  const z = Math.floor((wz + half) / TILE_SIZE);
  if (x < 0 || x >= GRID_SIZE || z < 0 || z >= GRID_SIZE) return null;
  return { x, z };
}

export function createBuilding(
  type: BuildingTypeId,
  rotation: 0 | 1 | 2 | 3 = 0,
  builtDay = 1,
  isPrivate?: boolean,
  ownerName?: string
): BuildingInstance {
  const def = BUILDINGS[type];
  const priv = isPrivate ?? !def.isPublicService;
  return {
    id: nextId('bld'),
    type,
    level: 1,
    rotation,
    builtDay,
    condition: 100,
    isPrivate: priv,
    ownerName: ownerName ?? (priv ? randItem(PRIVATE_OWNERS) : 'Prefeitura Municipal'),
    occupants: 0,
    jobsFilled: 0,
  };
}

function createCitizen(
  index: number,
  homeCoords: { x: number; z: number } | null,
  workCoords: { x: number; z: number } | null,
  employed: boolean
): CitizenAgent {
  const prof = randItem(PROFESSIONS);
  const startTile = homeCoords ?? { x: 11, z: 11 };
  const world = tileToWorld(startTile.x, startTile.z);
  const colors = ['#38bdf8', '#f472b6', '#fbbf24', '#34d399', '#a78bfa', '#f87171', '#fb923c'];

  return {
    id: nextId('cit'),
    name: `${randItem(FIRST_NAMES)} ${randItem(LAST_NAMES)}`,
    age: 18 + ((index * 7) % 52),
    profession: employed ? prof.title : 'Em busca de emprego',
    income: employed ? prof.baseIncome + Math.round((Math.random() - 0.3) * 600) : 0,
    employed,
    education: 45 + Math.round(Math.random() * 40),
    health: 65 + Math.round(Math.random() * 30),
    happiness: 68 + Math.round(Math.random() * 20),
    housingNeed: homeCoords ? 15 : 85,
    opinion: 70,
    thought: employed ? 'Estou satisfeito com a administração.' : 'Preciso encontrar um emprego.',
    routine: 'at_home',
    homeTile: homeCoords,
    workTile: employed ? workCoords : null,
    posX: world.wx + (Math.random() - 0.5) * 1.4,
    posZ: world.wz + (Math.random() - 0.5) * 1.4,
    targetX: world.wx,
    targetZ: world.wz,
    speed: 2.2 + Math.random() * 1.1,
    shirtColor: colors[index % colors.length],
    waitTimer: Math.random() * 2,
  };
}

function createVehicle(tiles: GridTile[][], index: number): VehicleAgent {
  const roadTiles: { x: number; z: number }[] = [];
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      if (tiles[x][z].building && BUILDINGS[tiles[x][z].building!.type].isRoad) {
        roadTiles.push({ x, z });
      }
    }
  }
  const tile = roadTiles.length > 0 ? roadTiles[index % roadTiles.length] : { x: 11, z: 12 };
  const world = tileToWorld(tile.x, tile.z);
  const kinds: ('sedan' | 'bus' | 'truck')[] = ['sedan', 'sedan', 'sedan', 'bus', 'truck'];
  const kind = kinds[index % kinds.length];
  const colors = ['#e2e8f0', '#ef4444', '#3b82f6', '#f59e0b', '#10b981', '#64748b'];
  return {
    id: nextId('veh'),
    kind,
    color: kind === 'bus' ? '#0284c7' : kind === 'truck' ? '#f59e0b' : colors[index % colors.length],
    posX: world.wx,
    posZ: world.wz,
    dirX: 1,
    dirZ: 0,
    speed: kind === 'bus' ? 5.2 : kind === 'truck' ? 4.6 : 6.8,
    tileX: tile.x,
    tileZ: tile.z,
    progress: 0,
  };
}

export function createInitialGameState(cityName = 'Nova Esperança'): GameStateSnapshot {
  const tiles: GridTile[][] = [];
  for (let x = 0; x < GRID_SIZE; x++) {
    const col: GridTile[] = [];
    for (let z = 0; z < GRID_SIZE; z++) {
      const distCenter = Math.hypot(x - 11.5, z - 11.5);
      const isCentral = distCenter < 5.5;
      const isPrivateRing = !isCentral && distCenter < 9.5 && (x + z) % 3 === 0;
      const hasTrees = distCenter > 6.5 && Math.random() < 0.28;
      col.push({
        x,
        z,
        ownership: isCentral ? 'municipal' : isPrivateRing ? 'private' : 'for_sale',
        ownerName: isCentral
          ? 'Prefeitura Municipal'
          : isPrivateRing
          ? randItem(PRIVATE_OWNERS)
          : 'Domínio Disponível',
        landValue: Math.round(35000 - distCenter * 1500),
        hasPower: false,
        hasWater: false,
        roadAccess: false,
        safetyScore: 68,
        healthScore: 64,
        educationScore: 60,
        pollutionScore: 6,
        trafficScore: 20,
        happinessScore: 70,
        serviceCoverage: 50,
        crimeRisk: 18,
        building: null,
        hasTrees,
        concessionGranted: false,
        plannedDistrictId: null,
      });
    }
    tiles.push(col);
  }

  for (let x = 8; x <= 15; x++) {
    tiles[x][12].building = createBuilding('road', 0, 1, false, 'Prefeitura Municipal');
    tiles[x][12].ownership = 'municipal';
    tiles[x][12].hasTrees = false;
  }
  for (let z = 9; z <= 15; z++) {
    if (!tiles[11][z].building) {
      tiles[11][z].building = createBuilding('road', 1, 1, false, 'Prefeitura Municipal');
      tiles[11][z].ownership = 'municipal';
      tiles[11][z].hasTrees = false;
    }
  }

  const placeStarter = (
    x: number,
    z: number,
    type: BuildingTypeId,
    rot: 0 | 1 | 2 | 3 = 0,
    isPrivate?: boolean
  ) => {
    tiles[x][z].hasTrees = false;
    tiles[x][z].ownership = isPrivate ? 'private' : 'municipal';
    tiles[x][z].building = createBuilding(type, rot, 1, isPrivate);
    tiles[x][z].ownerName = tiles[x][z].building!.ownerName;
  };

  placeStarter(10, 11, 'city_hall', 0, false);
  placeStarter(12, 11, 'plaza', 0, false);
  placeStarter(13, 11, 'school', 0, false);
  placeStarter(9, 11, 'health_post', 0, false);
  placeStarter(9, 13, 'power_grid', 0, false);
  placeStarter(10, 13, 'sanitation', 0, false);

  placeStarter(12, 13, 'house_popular', 2, true);
  placeStarter(13, 13, 'house_popular', 2, true);
  placeStarter(14, 13, 'house_medium', 2, true);
  placeStarter(12, 14, 'house_popular', 1, true);
  placeStarter(12, 15, 'house_medium', 1, true);
  placeStarter(10, 14, 'house_popular', 3, true);
  placeStarter(10, 15, 'house_popular', 3, true);
  placeStarter(8, 11, 'house_medium', 0, true);

  placeStarter(14, 11, 'bakery', 0, true);
  placeStarter(15, 11, 'market', 0, true);
  placeStarter(15, 13, 'small_factory', 2, true);

  const initialState: GameStateSnapshot = {
    cityName,
    gridSize: GRID_SIZE,
    tiles,
    treasury: 5000000,
    debt: 0,
    day: 1,
    month: 1,
    year: 2026,
    totalDays: 1,
    timeOfDay: 9.5,
    simSpeed: 1,
    cityLevel: 'vila',
    taxes: {
      iptu: 1.5,
      iss: 3.0,
      itbi: 2.0,
    },
    budgets: {
      health: 100,
      education: 100,
      security: 100,
      transport: 100,
      infrastructure: 100,
      socialPrograms: 80,
    },
    lastFinancialReport: {
      month: 1,
      year: 2026,
      iptuRevenue: 24500,
      issRevenue: 18400,
      itbiRevenue: 4200,
      transfersRevenue: 32000,
      serviceFeesRevenue: 7500,
      concessionsRevenue: 0,
      totalRevenue: 86600,
      payrollExpense: 24000,
      healthExpense: 12000,
      educationExpense: 14000,
      securityExpense: 8000,
      transportExpense: 6500,
      infrastructureExpense: 7200,
      maintenanceExpense: 11200,
      socialExpense: 5000,
      debtInterestExpense: 0,
      totalExpense: 87900,
      netBalance: -1300,
    },
    monthlyLedger: {
      itbiCollected: 0,
      concessionsCollected: 0,
      landSalesCollected: 0,
    },
    indicators: {
      population: 150,
      employedCount: 0,
      unemploymentRate: 0,
      housingCapacity: 0,
      housingDeficit: 0,
      safety: 72,
      health: 70,
      education: 66,
      mobility: 74,
      qualityOfLife: 71,
      pollution: 8,
      economicDevelopment: 32,
      socialInequality: 28,
      happiness: 72,
      popularity: 70,
      crimeEventsMonth: 0,
      activeLandConflicts: 0,
    },
    politics: {
      mayorName: 'Prefeito(a) Silva',
      viceMayorName: 'Vice-Prefeito(a) Andrade',
      mandateNumber: 1,
      mandateStartYear: 2026,
      mandateEndYear: 2029,
      councilSupport: 64,
      councilorsFavor: 6,
      oppositionStrength: 36,
      scandalRisk: 8,
      impeachmentStage: 'none',
      impeachmentDaysLeft: 0,
      activePolicies: [],
      pendingPolicies: [],
      majorDecisions: ['Posse oficial no comando do Município de Nova Esperança.'],
    },
    citizens: [],
    vehicles: [],
    news: [
      {
        id: nextId('news'),
        day: 1,
        month: 1,
        year: 2026,
        headline: 'Nova gestão assume Prefeitura com R$ 5 milhões em caixa e foco em expansão.',
        summary:
          'Moradores acompanham com otimismo os primeiros projetos para infraestrutura, moradia e geração de empregos.',
        category: 'politica',
      },
      {
        id: nextId('news'),
        day: 1,
        month: 1,
        year: 2026,
        headline: 'Comércio local registra movimento estável na região central.',
        summary:
          'Padaria e Mercado Municipal concentram as primeiras vagas de trabalho da cidade.',
        category: 'economia',
      },
    ],
    achievements: INITIAL_ACHIEVEMENTS.map((a) => ({ ...a })),
    plannedDistricts: [],
    activeAuction: null,
    activeEvent: null,
    electionPending: false,
    gameEndReason: null,
  };

  recomputeCityFields(initialState);
  syncVisibleAgents(initialState);
  return initialState;
}

export function recomputeCityFields(state: GameStateSnapshot): void {
  const tiles = state.tiles;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = tiles[x][z];
      t.hasPower = false;
      t.hasWater = false;
      t.roadAccess = false;
      t.safetyScore = 46 + (state.budgets.security - 100) * 0.14;
      t.healthScore = 44 + (state.budgets.health - 100) * 0.14;
      t.educationScore = 40 + (state.budgets.education - 100) * 0.14;
      t.pollutionScore = 4;
      t.trafficScore = 10;
      t.happinessScore = 52;
      t.serviceCoverage = 20;
    }
  }

  const active = new Set(state.politics.activePolicies);
  const policySafety =
    (active.has('iluminacao_led') ? 10 : 0) +
    (active.has('guarda_comunitaria') ? 14 : 0) +
    (active.has('recuperacao_espacos') ? 9 : 0);
  const policyHealth = active.has('prevencao_saude_mental') ? 10 : 0;
  const policyHappiness =
    (active.has('iluminacao_led') ? 4 : 0) +
    (active.has('transporte_integrado') ? 8 : 0) +
    (active.has('recuperacao_espacos') ? 8 : 0);

  const buildingsList: { x: number; z: number; b: BuildingInstance }[] = [];
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const b = tiles[x][z].building;
      if (b) {
        buildingsList.push({ x, z, b });
      }
      let hasRoad = false;
      for (let dx = -2; dx <= 2 && !hasRoad; dx++) {
        for (let dz = -2; dz <= 2 && !hasRoad; dz++) {
          const nx = x + dx;
          const nz = z + dz;
          if (nx >= 0 && nx < GRID_SIZE && nz >= 0 && nz < GRID_SIZE) {
            const nb = tiles[nx][nz].building;
            if (nb && BUILDINGS[nb.type].isRoad) {
              hasRoad = true;
            }
          }
        }
      }
      tiles[x][z].roadAccess = hasRoad;
    }
  }

  for (const { x, z, b } of buildingsList) {
    const def = BUILDINGS[b.type];
    const lvlMult = 1 + (b.level - 1) * 0.35;
    const rad = def.serviceRadius + (b.level - 1);

    for (let dx = -rad; dx <= rad; dx++) {
      for (let dz = -rad; dz <= rad; dz++) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nx >= GRID_SIZE || nz < 0 || nz >= GRID_SIZE) continue;
        const dist = Math.hypot(dx, dz);
        if (dist > rad) continue;
        const falloff = 1 - dist / (rad + 0.8);
        const t = tiles[nx][nz];

        if (def.isUtility === 'power') t.hasPower = true;
        if (def.isUtility === 'water') t.hasWater = true;

        t.safetyScore += def.safetyBonus * falloff * lvlMult;
        t.healthScore += def.healthBonus * falloff * lvlMult;
        t.educationScore += def.educationBonus * falloff * lvlMult;
        t.pollutionScore += def.pollution * falloff * lvlMult;
        t.happinessScore += def.happinessBonus * falloff * lvlMult;
        if (def.isPublicService && !def.isRoad) {
          t.serviceCoverage += 28 * falloff * lvlMult;
        }
        if (def.category === 'commercial' || def.category === 'industrial') {
          t.trafficScore += 18 * falloff * lvlMult;
        }
      }
    }
  }

  let sumSafety = 0;
  let sumHealth = 0;
  let sumEdu = 0;
  let sumPoll = 0;
  let sumTraffic = 0;
  let sumHappy = 0;
  let urbanTiles = 0;
  let conflicts = 0;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = tiles[x][z];
      const inPlannedDistrict = Boolean(t.plannedDistrictId);
      t.safetyScore = clamp(
        Math.round(t.safetyScore + policySafety + (inPlannedDistrict ? 6 : 0)),
        5,
        100
      );
      t.healthScore = clamp(Math.round(t.healthScore + policyHealth), 5, 100);
      t.educationScore = clamp(Math.round(t.educationScore), 5, 100);
      t.pollutionScore = clamp(Math.round(t.pollutionScore), 0, 100);
      t.trafficScore = clamp(
        Math.round(t.trafficScore * (100 / Math.max(60, state.budgets.transport))),
        0,
        100
      );
      t.serviceCoverage = clamp(Math.round(t.serviceCoverage), 0, 100);
      t.happinessScore = clamp(
        Math.round(
          t.happinessScore +
            policyHappiness +
            (inPlannedDistrict ? 8 : 0) +
            (t.hasPower ? 5 : -8) +
            (t.hasWater ? 5 : -8) +
            (t.roadAccess ? 4 : -6) -
            t.pollutionScore * 0.45
        ),
        5,
        100
      );
      t.crimeRisk = clamp(
        Math.round(90 - t.safetyScore * 0.78 - t.educationScore * 0.15 + (t.hasPower ? 0 : 10)),
        4,
        95
      );

      if (t.ownership === 'occupied_conflict') {
        conflicts += 1;
      }

      const distCenter = Math.hypot(x - 11.5, z - 11.5);
      const locScore = Math.max(0, 26000 - distCenter * 1300);
      const infraBonus =
        (t.roadAccess ? 14000 : 0) +
        (t.hasPower ? 9000 : 0) +
        (t.hasWater ? 9000 : 0) +
        (inPlannedDistrict ? 12000 : 0);
      const qualityBonus =
        t.safetyScore * 280 +
        t.serviceCoverage * 240 +
        t.happinessScore * 220 -
        t.pollutionScore * 450;
      const bVal = t.building
        ? BUILDINGS[t.building.type].cost * (0.75 + (t.building.level - 1) * 0.45)
        : 0;
      t.landValue = Math.max(12000, Math.round(locScore + infraBonus + qualityBonus + bVal * 0.4));

      if (t.building || t.roadAccess) {
        urbanTiles += 1;
        sumSafety += t.safetyScore;
        sumHealth += t.healthScore;
        sumEdu += t.educationScore;
        sumPoll += t.pollutionScore;
        sumTraffic += t.trafficScore;
        sumHappy += t.happinessScore;
      }
    }
  }

  let housingCap = 0;
  let totalJobs = 0;
  let economicScore = 0;
  const buildingJobCaps: { b: BuildingInstance; cap: number }[] = [];
  const buildingHousingCaps: { b: BuildingInstance; cap: number }[] = [];

  for (const { x, z, b } of buildingsList) {
    const def = BUILDINGS[b.type];
    const t = tiles[x][z];
    const lvlMult = 1 + (b.level - 1) * 0.4;
    const utilMult = t.hasPower && t.hasWater ? 1 : 0.65;
    const hCap = Math.round(def.housingCapacity * lvlMult);
    const jCap = Math.round(def.jobs * lvlMult * utilMult);
    housingCap += hCap;
    totalJobs += jCap;
    if (hCap > 0) buildingHousingCaps.push({ b, cap: hCap });
    if (jCap > 0) buildingJobCaps.push({ b, cap: jCap });
    if (def.category === 'commercial' || def.category === 'industrial') {
      economicScore += (def.taxRevenueBase / 1000) * lvlMult;
    }
  }

  const extraPolicyHousing = active.has('moradia_popular') ? 45 : 0;
  housingCap += extraPolicyHousing;

  const divisor = Math.max(1, urbanTiles);
  const safety = clamp(Math.round(sumSafety / divisor), 10, 100);
  const health = clamp(Math.round(sumHealth / divisor), 10, 100);
  const education = clamp(Math.round(sumEdu / divisor), 10, 100);
  const pollution = clamp(Math.round(sumPoll / divisor), 0, 100);
  const avgTraffic = Math.round(sumTraffic / divisor);
  const mobilityBonus = active.has('transporte_integrado') ? 16 : 0;
  const mobility = clamp(
    Math.round(92 - avgTraffic * 0.55 + (state.budgets.transport - 100) * 0.18 + mobilityBonus),
    15,
    100
  );

  const pop = state.indicators.population;
  const workforce = Math.max(0, Math.round(pop * 0.62));
  // Strict real employment: never exceeds either workforce or real totalJobs
  const employedCount = Math.min(workforce, totalJobs);
  const unemploymentRate =
    workforce === 0
      ? 0
      : Number(clamp(((workforce - employedCount) / workforce) * 100, 0, 100).toFixed(1));
  const housingDeficit = Math.max(0, pop - housingCap);

  // Fill building jobsFilled & occupants strictly within real capacity
  const jobFillRatio = totalJobs > 0 ? Math.min(1, employedCount / totalJobs) : 0;
  for (const item of buildingJobCaps) {
    item.b.jobsFilled = Math.min(item.cap, Math.round(item.cap * jobFillRatio));
  }
  const houseFillRatio = housingCap > 0 ? Math.min(1, pop / housingCap) : 0;
  for (const item of buildingHousingCaps) {
    item.b.occupants = Math.min(item.cap, Math.round(item.cap * houseFillRatio));
  }

  const taxPenalty = Math.max(0, (state.taxes.iptu - 2.0) * 6 + (state.taxes.iss - 4.0) * 4);
  const housingPenalty = Math.min(25, housingDeficit * 0.25);
  const unempPenalty = Math.max(0, (unemploymentRate - 10) * 0.65);

  const happiness = clamp(
    Math.round(
      sumHappy / divisor -
        taxPenalty -
        housingPenalty -
        unempPenalty +
        (state.budgets.socialPrograms - 80) * 0.1
    ),
    8,
    99
  );
  const qualityOfLife = clamp(
    Math.round(
      safety * 0.22 +
        health * 0.24 +
        education * 0.22 +
        mobility * 0.16 +
        happiness * 0.16 -
        pollution * 0.25
    ),
    10,
    99
  );
  const economicDevelopment = clamp(
    Math.round(
      16 +
        economicScore * 0.55 +
        (100 - unemploymentRate) * 0.25 +
        (active.has('incentivo_industrial') ? 12 : 0)
    ),
    10,
    100
  );
  const socialInequality = clamp(
    Math.round(
      48 -
        education * 0.22 -
        state.budgets.socialPrograms * 0.12 +
        housingDeficit * 0.15 +
        (active.has('moradia_popular') ? -8 : 0)
    ),
    8,
    92
  );

  let newLevel: CityLevelId = 'vila';
  for (const lvl of CITY_LEVELS) {
    if (pop >= lvl.minPopulation && economicDevelopment >= lvl.minDevelopment) {
      if (LEVEL_ORDER[lvl.id] >= LEVEL_ORDER[newLevel]) {
        newLevel = lvl.id;
      }
    }
  }
  state.cityLevel = newLevel;

  state.indicators = {
    ...state.indicators,
    employedCount,
    unemploymentRate,
    housingCapacity: housingCap,
    housingDeficit,
    safety,
    health,
    education,
    mobility,
    qualityOfLife,
    pollution,
    economicDevelopment,
    socialInequality,
    happiness,
    activeLandConflicts: conflicts,
  };

  // Enforce authentic employment state across citizen agents (no artificial workers)
  const targetEmployedAgents =
    workforce > 0 ? Math.round((employedCount / workforce) * state.citizens.length) : 0;
  const availableWorkTiles: { x: number; z: number }[] = [];
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const b = tiles[x][z].building;
      if (b && BUILDINGS[b.type].jobs > 0) availableWorkTiles.push({ x, z });
    }
  }

  for (let i = 0; i < state.citizens.length; i++) {
    const cit = state.citizens[i];
    const shouldBeEmployed = i < targetEmployedAgents && availableWorkTiles.length > 0;
    cit.employed = shouldBeEmployed;
    if (!shouldBeEmployed) {
      cit.workTile = null;
      cit.profession = 'Em busca de emprego';
      cit.income = 0;
    } else {
      if (!cit.workTile || !tiles[cit.workTile.x]?.[cit.workTile.z]?.building) {
        cit.workTile = availableWorkTiles[i % availableWorkTiles.length];
      }
      if (cit.profession === 'Em busca de emprego' || cit.income <= 0) {
        const prof = PROFESSIONS[i % PROFESSIONS.length];
        cit.profession = prof.title;
        cit.income = prof.baseIncome;
      }
    }
    cit.happiness = clamp(
      Math.round(happiness + (cit.employed ? 6 : -14) - (cit.housingNeed > 50 ? 12 : 0)),
      5,
      100
    );
    cit.health = clamp(Math.round(health + ((i * 5) % 9) - 4), 10, 100);
    cit.education = clamp(Math.round(education + ((i * 7) % 11) - 5), 10, 100);
    cit.opinion = clamp(
      Math.round(cit.happiness * 0.55 + state.indicators.popularity * 0.45),
      5,
      100
    );
    cit.thought = generateCitizenThought(cit, state);
  }
}

function generateCitizenThought(cit: CitizenAgent, state: GameStateSnapshot): string {
  if (!cit.employed) return 'Preciso encontrar um emprego.';
  if (state.indicators.housingDeficit > 25) return 'Os aluguéis estão muito caros.';
  if (state.indicators.education < 50) return 'A escola do meu bairro precisa de investimentos.';
  if (state.indicators.safety < 52) return 'Precisamos de mais iluminação e segurança à noite.';
  if (state.indicators.health < 52) return 'Os postos de saúde estão com fila grande.';
  if (state.taxes.iptu > 2.4) return 'Os impostos municipais estão pesando no bolso.';
  if (state.indicators.mobility > 72 && state.politics.activePolicies.includes('transporte_integrado')) {
    return 'O transporte público melhorou bastante!';
  }
  if (cit.happiness > 72) return 'Estou satisfeito com a administração.';
  return 'A cidade segue em transformação constante.';
}

export function stepCitizensMotion(state: GameStateSnapshot, dt: number): void {
  const tiles = state.tiles;
  const isWorkHours = state.timeOfDay >= 7 && state.timeOfDay <= 18;
  const isProtestingMood =
    state.indicators.popularity < 42 || state.indicators.activeLandConflicts > 0;

  for (const cit of state.citizens) {
    const dx = cit.targetX - cit.posX;
    const dz = cit.targetZ - cit.posZ;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.25) {
      const step = Math.min(dist, cit.speed * dt);
      cit.posX += (dx / dist) * step;
      cit.posZ += (dz / dist) * step;
    } else {
      cit.waitTimer -= dt;
      if (cit.waitTimer <= 0) {
        cit.waitTimer = 2.5 + Math.random() * 4.5;
        let destTile = cit.homeTile;
        let nextRoutine: CitizenRoutine = 'at_home';

        if (isProtestingMood && Math.random() < 0.14) {
          nextRoutine = 'protesting';
          destTile = { x: 10, z: 11 };
        } else if (isWorkHours && cit.employed && cit.workTile && Math.random() < 0.72) {
          nextRoutine = cit.routine === 'commuting_work' ? 'working' : 'commuting_work';
          destTile = cit.workTile;
        } else if (Math.random() < 0.35) {
          const spots: { x: number; z: number; cat: string }[] = [];
          for (let x = 0; x < GRID_SIZE; x++) {
            for (let z = 0; z < GRID_SIZE; z++) {
              const b = tiles[x][z].building;
              if (
                b &&
                (BUILDINGS[b.type].category === 'commercial' ||
                  BUILDINGS[b.type].category === 'leisure')
              ) {
                spots.push({ x, z, cat: BUILDINGS[b.type].category });
              }
            }
          }
          if (spots.length > 0) {
            const pick = randItem(spots);
            destTile = { x: pick.x, z: pick.z };
            nextRoutine = pick.cat === 'leisure' ? 'leisure' : 'shopping';
          }
        }

        if (destTile) {
          const w = tileToWorld(destTile.x, destTile.z);
          cit.targetX = w.wx + (Math.random() - 0.5) * 1.8;
          cit.targetZ = w.wz + (Math.random() - 0.5) * 1.8;
          cit.routine = nextRoutine;
        }
      }
    }
  }
}

export function stepVehiclesMotion(state: GameStateSnapshot, dt: number): void {
  const tiles = state.tiles;
  const isRoad = (x: number, z: number) =>
    x >= 0 &&
    x < GRID_SIZE &&
    z >= 0 &&
    z < GRID_SIZE &&
    tiles[x][z].building !== null &&
    Boolean(BUILDINGS[tiles[x][z].building!.type].isRoad);

  for (const veh of state.vehicles) {
    veh.progress += (veh.speed * dt) / TILE_SIZE;
    if (veh.progress >= 1) {
      veh.progress = 0;
      const nextX = veh.tileX + veh.dirX;
      const nextZ = veh.tileZ + veh.dirZ;
      if (isRoad(nextX, nextZ)) {
        veh.tileX = nextX;
        veh.tileZ = nextZ;
      }

      const dirs = [
        { dx: 1, dz: 0 },
        { dx: -1, dz: 0 },
        { dx: 0, dz: 1 },
        { dx: 0, dz: -1 },
      ];
      const valid = dirs.filter((d) => isRoad(veh.tileX + d.dx, veh.tileZ + d.dz));
      if (valid.length > 0) {
        const forwardOrTurn = valid.filter((d) => !(d.dx === -veh.dirX && d.dz === -veh.dirZ));
        const chosen = forwardOrTurn.length > 0 ? randItem(forwardOrTurn) : valid[0];
        veh.dirX = chosen.dx;
        veh.dirZ = chosen.dz;
      } else {
        for (let x = 0; x < GRID_SIZE; x++) {
          for (let z = 0; z < GRID_SIZE; z++) {
            if (isRoad(x, z)) {
              veh.tileX = x;
              veh.tileZ = z;
              break;
            }
          }
        }
      }
    }

    const base = tileToWorld(veh.tileX, veh.tileZ);
    const laneOffset = 0.65;
    const offsetX = veh.dirZ !== 0 ? -veh.dirZ * laneOffset : 0;
    const offsetZ = veh.dirX !== 0 ? veh.dirX * laneOffset : 0;
    veh.posX = base.wx + veh.dirX * veh.progress * TILE_SIZE + offsetX;
    veh.posZ = base.wz + veh.dirZ * veh.progress * TILE_SIZE + offsetZ;
  }
}

export function syncVisibleAgents(state: GameStateSnapshot): void {
  const desiredCitizens = clamp(Math.round(state.indicators.population / 4.5), 24, 64);
  const homeTiles: { x: number; z: number }[] = [];
  const workTiles: { x: number; z: number }[] = [];
  let roadCount = 0;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const b = state.tiles[x][z].building;
      if (!b) continue;
      const def = BUILDINGS[b.type];
      if (def.housingCapacity > 0) homeTiles.push({ x, z });
      if (def.jobs > 0) workTiles.push({ x, z });
      if (def.isRoad) roadCount += 1;
    }
  }

  const workforce = Math.max(1, Math.round(state.indicators.population * 0.62));
  const empRatio = clamp(state.indicators.employedCount / workforce, 0, 1);

  while (state.citizens.length < desiredCitizens) {
    const idx = state.citizens.length;
    const shouldBeEmployed =
      workTiles.length > 0 && idx < Math.round(desiredCitizens * empRatio);
    state.citizens.push(
      createCitizen(
        idx,
        homeTiles.length > 0 ? randItem(homeTiles) : null,
        shouldBeEmployed ? workTiles[idx % workTiles.length] : null,
        shouldBeEmployed
      )
    );
  }
  if (state.citizens.length > desiredCitizens) {
    state.citizens.length = desiredCitizens;
  }

  // Re-sync employment flags cleanly
  const targetEmployed =
    workTiles.length > 0 ? Math.round(state.citizens.length * empRatio) : 0;
  for (let i = 0; i < state.citizens.length; i++) {
    const cit = state.citizens[i];
    const isEmp = i < targetEmployed && workTiles.length > 0;
    cit.employed = isEmp;
    if (!isEmp) {
      cit.workTile = null;
      cit.profession = 'Em busca de emprego';
      cit.income = 0;
    } else if (!cit.workTile) {
      cit.workTile = workTiles[i % workTiles.length];
    }
  }

  const desiredVehicles = clamp(Math.round(roadCount * 0.75), 6, 28);
  while (state.vehicles.length < desiredVehicles && roadCount > 0) {
    state.vehicles.push(createVehicle(state.tiles, state.vehicles.length));
  }
  if (state.vehicles.length > desiredVehicles) {
    state.vehicles.length = desiredVehicles;
  }
}

export function addNews(
  state: GameStateSnapshot,
  headline: string,
  summary: string,
  category: NewsArticle['category']
): void {
  state.news.unshift({
    id: nextId('news'),
    day: state.day,
    month: state.month,
    year: state.year,
    headline,
    summary,
    category,
  });
  if (state.news.length > 30) {
    state.news.length = 30;
  }
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isPlainObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function hydrateFromSnapshot(
  raw: unknown
): { ok: true; state: GameStateSnapshot } | { ok: false; error: string } {
  if (!isPlainObj(raw)) {
    return { ok: false, error: 'Snapshot raiz inválido.' };
  }

  if (typeof raw.cityName !== 'string' || raw.cityName.trim().length === 0) {
    return { ok: false, error: 'Nome da cidade inválido.' };
  }
  if (raw.gridSize !== GRID_SIZE || !Array.isArray(raw.tiles) || raw.tiles.length !== GRID_SIZE) {
    return { ok: false, error: 'Grade de terrenos inválida.' };
  }
  if (!isFiniteNum(raw.treasury) || raw.treasury < 0 || !isFiniteNum(raw.debt) || raw.debt < 0) {
    return { ok: false, error: 'Valores financeiros inválidos.' };
  }
  if (
    !isFiniteNum(raw.day) ||
    raw.day < 1 ||
    raw.day > 30 ||
    !isFiniteNum(raw.month) ||
    raw.month < 1 ||
    raw.month > 12 ||
    !isFiniteNum(raw.year) ||
    raw.year < 2020 ||
    !isFiniteNum(raw.totalDays) ||
    raw.totalDays < 1 ||
    !isFiniteNum(raw.timeOfDay) ||
    raw.timeOfDay < 0 ||
    raw.timeOfDay >= 24
  ) {
    return { ok: false, error: 'Dados temporais inválidos.' };
  }
  if (![0, 1, 2, 4, 8].includes(raw.simSpeed as number)) {
    return { ok: false, error: 'Velocidade de simulação inválida.' };
  }

  const validOwnerships = new Set(['municipal', 'private', 'for_sale', 'occupied_conflict']);
  const sanitizedTiles: GridTile[][] = [];

  for (let x = 0; x < GRID_SIZE; x++) {
    const colRaw = raw.tiles[x];
    if (!Array.isArray(colRaw) || colRaw.length !== GRID_SIZE) {
      return { ok: false, error: `Coluna ${x} da grade inválida.` };
    }
    const col: GridTile[] = [];
    for (let z = 0; z < GRID_SIZE; z++) {
      const tRaw = colRaw[z];
      if (!isPlainObj(tRaw)) return { ok: false, error: `Terreno (${x},${z}) inválido.` };
      if (tRaw.x !== x || tRaw.z !== z) {
        return { ok: false, error: `Coordenadas inconsistentes em (${x},${z}).` };
      }
      if (typeof tRaw.ownership !== 'string' || !validOwnerships.has(tRaw.ownership)) {
        return { ok: false, error: `Propriedade inválida em (${x},${z}).` };
      }
      if (!isFiniteNum(tRaw.landValue) || tRaw.landValue < 0) {
        return { ok: false, error: `Valor imobiliário inválido em (${x},${z}).` };
      }

      let building: BuildingInstance | null = null;
      if (tRaw.building !== null) {
        if (!isPlainObj(tRaw.building)) {
          return { ok: false, error: `Construção inválida em (${x},${z}).` };
        }
        const bRaw = tRaw.building;
        if (typeof bRaw.type !== 'string' || !(bRaw.type in BUILDINGS)) {
          return { ok: false, error: `Tipo de construção desconhecido em (${x},${z}).` };
        }
        if (![1, 2, 3].includes(bRaw.level as number) || ![0, 1, 2, 3].includes(bRaw.rotation as number)) {
          return { ok: false, error: `Nível ou rotação inválidos em (${x},${z}).` };
        }
        building = {
          id: typeof bRaw.id === 'string' && bRaw.id ? bRaw.id : nextId('bld'),
          type: bRaw.type as BuildingTypeId,
          level: bRaw.level as 1 | 2 | 3,
          rotation: bRaw.rotation as 0 | 1 | 2 | 3,
          builtDay: isFiniteNum(bRaw.builtDay) ? bRaw.builtDay : 1,
          condition: isFiniteNum(bRaw.condition) ? clamp(bRaw.condition, 0, 100) : 100,
          isPrivate: Boolean(bRaw.isPrivate),
          ownerName: typeof bRaw.ownerName === 'string' ? bRaw.ownerName : 'Proprietário Local',
          occupants: isFiniteNum(bRaw.occupants) ? Math.max(0, bRaw.occupants) : 0,
          jobsFilled: isFiniteNum(bRaw.jobsFilled) ? Math.max(0, bRaw.jobsFilled) : 0,
        };
      }

      col.push({
        x,
        z,
        ownership: tRaw.ownership as GridTile['ownership'],
        ownerName: typeof tRaw.ownerName === 'string' ? tRaw.ownerName : 'Domínio Local',
        landValue: tRaw.landValue,
        hasPower: Boolean(tRaw.hasPower),
        hasWater: Boolean(tRaw.hasWater),
        roadAccess: Boolean(tRaw.roadAccess),
        safetyScore: isFiniteNum(tRaw.safetyScore) ? clamp(tRaw.safetyScore, 0, 100) : 50,
        healthScore: isFiniteNum(tRaw.healthScore) ? clamp(tRaw.healthScore, 0, 100) : 50,
        educationScore: isFiniteNum(tRaw.educationScore) ? clamp(tRaw.educationScore, 0, 100) : 50,
        pollutionScore: isFiniteNum(tRaw.pollutionScore) ? clamp(tRaw.pollutionScore, 0, 100) : 0,
        trafficScore: isFiniteNum(tRaw.trafficScore) ? clamp(tRaw.trafficScore, 0, 100) : 0,
        happinessScore: isFiniteNum(tRaw.happinessScore) ? clamp(tRaw.happinessScore, 0, 100) : 50,
        serviceCoverage: isFiniteNum(tRaw.serviceCoverage) ? clamp(tRaw.serviceCoverage, 0, 100) : 0,
        crimeRisk: isFiniteNum(tRaw.crimeRisk) ? clamp(tRaw.crimeRisk, 0, 100) : 15,
        building,
        hasTrees: Boolean(tRaw.hasTrees) && building === null,
        hasConflictMarker: Boolean(tRaw.hasConflictMarker),
        concessionGranted: Boolean(tRaw.concessionGranted),
        plannedDistrictId: typeof tRaw.plannedDistrictId === 'string' ? tRaw.plannedDistrictId : null,
      });
    }
    sanitizedTiles.push(col);
  }

  if (!isPlainObj(raw.taxes) || !isPlainObj(raw.budgets) || !isPlainObj(raw.indicators) || !isPlainObj(raw.politics)) {
    return { ok: false, error: 'Estruturas econômicas ou políticas ausentes.' };
  }
  const tRaw = raw.taxes;
  const bRaw = raw.budgets;
  const iRaw = raw.indicators;
  const pRaw = raw.politics;

  if (
    !isFiniteNum(tRaw.iptu) ||
    !isFiniteNum(tRaw.iss) ||
    !isFiniteNum(tRaw.itbi) ||
    !isFiniteNum(bRaw.health) ||
    !isFiniteNum(bRaw.education) ||
    !isFiniteNum(bRaw.security) ||
    !isFiniteNum(bRaw.transport) ||
    !isFiniteNum(bRaw.infrastructure) ||
    !isFiniteNum(bRaw.socialPrograms)
  ) {
    return { ok: false, error: 'Parâmetros tributários ou orçamentários inválidos.' };
  }

  if (!isFiniteNum(iRaw.population) || iRaw.population < 0 || !isFiniteNum(iRaw.popularity)) {
    return { ok: false, error: 'Indicadores populacionais inválidos.' };
  }

  const validStages = new Set(['none', 'investigation', 'defense', 'council_vote']);
  if (typeof pRaw.impeachmentStage !== 'string' || !validStages.has(pRaw.impeachmentStage)) {
    return { ok: false, error: 'Estado político de impeachment inválido.' };
  }

  // Validate activeEvent if present
  let activeEvent: ActiveGameEvent | null = null;
  if (raw.activeEvent !== null && raw.activeEvent !== undefined) {
    if (
      !isPlainObj(raw.activeEvent) ||
      typeof raw.activeEvent.title !== 'string' ||
      !Array.isArray(raw.activeEvent.choices) ||
      raw.activeEvent.choices.length === 0 ||
      !raw.activeEvent.choices.every(
        (c) =>
          isPlainObj(c) &&
          typeof c.id === 'string' &&
          typeof c.label === 'string' &&
          isFiniteNum(c.cost)
      )
    ) {
      return { ok: false, error: 'Evento pendente corrompido.' };
    }
    activeEvent = raw.activeEvent as unknown as ActiveGameEvent;
  }

  // Validate activeAuction if present
  let activeAuction: ActiveAuction | null = null;
  if (raw.activeAuction !== null && raw.activeAuction !== undefined) {
    if (
      !isPlainObj(raw.activeAuction) ||
      raw.activeAuction.status !== 'open' ||
      !isFiniteNum(raw.activeAuction.tileX) ||
      !isFiniteNum(raw.activeAuction.tileZ) ||
      !Number.isInteger(raw.activeAuction.tileX) ||
      !Number.isInteger(raw.activeAuction.tileZ) ||
      raw.activeAuction.tileX < 0 ||
      raw.activeAuction.tileX >= GRID_SIZE ||
      raw.activeAuction.tileZ < 0 ||
      raw.activeAuction.tileZ >= GRID_SIZE ||
      !isFiniteNum(raw.activeAuction.minBid) ||
      raw.activeAuction.minBid <= 0 ||
      !isFiniteNum(raw.activeAuction.currentBid) ||
      raw.activeAuction.currentBid < raw.activeAuction.minBid ||
      typeof raw.activeAuction.highestBidder !== 'string' ||
      raw.activeAuction.highestBidder.trim().length === 0
    ) {
      return { ok: false, error: 'Leilão ativo corrompido.' };
    }
    activeAuction = raw.activeAuction as unknown as ActiveAuction;
  }

  const plannedDistricts: PlannedDistrict[] = Array.isArray(raw.plannedDistricts)
    ? (raw.plannedDistricts.filter(
        (d) =>
          isPlainObj(d) &&
          typeof d.id === 'string' &&
          typeof d.name === 'string' &&
          isFiniteNum(d.centerX) &&
          isFiniteNum(d.centerZ) &&
          isFiniteNum(d.radius)
      ) as unknown as PlannedDistrict[])
    : [];

  const ledgerRaw = isPlainObj(raw.monthlyLedger) ? raw.monthlyLedger : {};
  const monthlyLedger = {
    itbiCollected: isFiniteNum(ledgerRaw.itbiCollected) ? Math.max(0, ledgerRaw.itbiCollected) : 0,
    concessionsCollected: isFiniteNum(ledgerRaw.concessionsCollected)
      ? Math.max(0, ledgerRaw.concessionsCollected)
      : 0,
    landSalesCollected: isFiniteNum(ledgerRaw.landSalesCollected)
      ? Math.max(0, ledgerRaw.landSalesCollected)
      : 0,
  };

  const base = createInitialGameState(raw.cityName.trim());

  const snapshot: GameStateSnapshot = {
    ...base,
    cityName: raw.cityName.trim(),
    treasury: raw.treasury,
    debt: raw.debt,
    day: raw.day,
    month: raw.month,
    year: raw.year,
    totalDays: raw.totalDays,
    timeOfDay: raw.timeOfDay,
    simSpeed: raw.simSpeed as 0 | 1 | 2 | 4 | 8,
    tiles: sanitizedTiles,
    taxes: {
      iptu: clamp(tRaw.iptu, 0.5, 3.5),
      iss: clamp(tRaw.iss, 1.0, 6.0),
      itbi: clamp(tRaw.itbi, 1.0, 5.0),
    },
    budgets: {
      health: clamp(bRaw.health, 50, 150),
      education: clamp(bRaw.education, 50, 150),
      security: clamp(bRaw.security, 50, 150),
      transport: clamp(bRaw.transport, 50, 150),
      infrastructure: clamp(bRaw.infrastructure, 50, 150),
      socialPrograms: clamp(bRaw.socialPrograms, 0, 150),
    },
    lastFinancialReport: isPlainObj(raw.lastFinancialReport)
      ? { ...base.lastFinancialReport, ...(raw.lastFinancialReport as unknown as GameStateSnapshot['lastFinancialReport']) }
      : base.lastFinancialReport,
    monthlyLedger,
    indicators: {
      ...base.indicators,
      population: Math.max(0, Math.round(iRaw.population)),
      popularity: clamp(Math.round(iRaw.popularity), 0, 100),
      crimeEventsMonth: isFiniteNum(iRaw.crimeEventsMonth) ? Math.max(0, iRaw.crimeEventsMonth) : 0,
    },
    politics: {
      mayorName: typeof pRaw.mayorName === 'string' ? pRaw.mayorName : base.politics.mayorName,
      viceMayorName: typeof pRaw.viceMayorName === 'string' ? pRaw.viceMayorName : base.politics.viceMayorName,
      mandateNumber: isFiniteNum(pRaw.mandateNumber) ? Math.max(1, pRaw.mandateNumber) : 1,
      mandateStartYear: isFiniteNum(pRaw.mandateStartYear) ? pRaw.mandateStartYear : 2026,
      mandateEndYear: isFiniteNum(pRaw.mandateEndYear) ? pRaw.mandateEndYear : 2029,
      councilSupport: isFiniteNum(pRaw.councilSupport) ? clamp(pRaw.councilSupport, 0, 100) : 60,
      councilorsFavor: isFiniteNum(pRaw.councilorsFavor) ? clamp(pRaw.councilorsFavor, 0, 9) : 5,
      oppositionStrength: isFiniteNum(pRaw.oppositionStrength) ? clamp(pRaw.oppositionStrength, 0, 100) : 40,
      scandalRisk: isFiniteNum(pRaw.scandalRisk) ? clamp(pRaw.scandalRisk, 0, 100) : 0,
      impeachmentStage: pRaw.impeachmentStage as GameStateSnapshot['politics']['impeachmentStage'],
      impeachmentDaysLeft: isFiniteNum(pRaw.impeachmentDaysLeft) ? Math.max(0, pRaw.impeachmentDaysLeft) : 0,
      activePolicies: Array.isArray(pRaw.activePolicies)
        ? pRaw.activePolicies.filter((x): x is string => typeof x === 'string')
        : [],
      pendingPolicies: Array.isArray(pRaw.pendingPolicies)
        ? pRaw.pendingPolicies.filter(
            (p): p is { id: string; daysRemaining: number } =>
              isPlainObj(p) && typeof p.id === 'string' && isFiniteNum(p.daysRemaining)
          )
        : [],
      majorDecisions: Array.isArray(pRaw.majorDecisions)
        ? pRaw.majorDecisions.filter((x): x is string => typeof x === 'string')
        : base.politics.majorDecisions,
    },
    citizens: Array.isArray(raw.citizens)
      ? (raw.citizens.filter(
          (c) => isPlainObj(c) && typeof c.id === 'string' && typeof c.name === 'string' && isFiniteNum(c.posX) && isFiniteNum(c.posZ)
        ) as unknown as CitizenAgent[])
      : [],
    vehicles: Array.isArray(raw.vehicles)
      ? (raw.vehicles.filter(
          (v) => isPlainObj(v) && typeof v.id === 'string' && isFiniteNum(v.posX) && isFiniteNum(v.posZ)
        ) as unknown as VehicleAgent[])
      : [],
    news: Array.isArray(raw.news)
      ? (raw.news.filter(
          (n) => isPlainObj(n) && typeof n.headline === 'string'
        ) as unknown as NewsArticle[])
      : base.news,
    achievements: Array.isArray(raw.achievements)
      ? base.achievements.map((defAch) => {
          const match = (raw.achievements as unknown[]).find(
            (a) => isPlainObj(a) && a.id === defAch.id
          ) as Record<string, unknown> | undefined;
          return match
            ? {
                ...defAch,
                unlocked: Boolean(match.unlocked),
                unlockedDay: isFiniteNum(match.unlockedDay) ? match.unlockedDay : undefined,
              }
            : defAch;
        })
      : base.achievements,
    plannedDistricts,
    activeAuction,
    activeEvent,
    electionPending: Boolean(raw.electionPending),
    gameEndReason:
      raw.gameEndReason === 'election_lost' ||
      raw.gameEndReason === 'impeachment' ||
      raw.gameEndReason === 'collapse' ||
      raw.gameEndReason === 'resignation'
        ? raw.gameEndReason
        : null,
  };

  recomputeCityFields(snapshot);
  syncVisibleAgents(snapshot);
  return { ok: true, state: snapshot };
}
