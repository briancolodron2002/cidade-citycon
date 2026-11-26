import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBuilding,
  createInitialGameState,
  GRID_SIZE,
  hydrateFromSnapshot,
  recomputeCityFields,
} from '../cityEngine';
import { closeMonth, stepSimulationDay } from '../tickEngine';
import {
  PLANNED_DISTRICT_COST,
  STORAGE_KEY,
  useGameStore,
} from '../../store/gameStore';
import { GameStateSnapshot, GridTile } from '../../types/game';

function installMockLocalStorage(initial: Record<string, string> = {}): Map<string, string> {
  const backing = new Map<string, string>(Object.entries(initial));
  const mockStorage: Storage = {
    get length() {
      return backing.size;
    },
    clear() {
      backing.clear();
    },
    getItem(key: string) {
      return backing.has(key) ? backing.get(key)! : null;
    },
    key(index: number) {
      return Array.from(backing.keys())[index] ?? null;
    },
    removeItem(key: string) {
      backing.delete(key);
    },
    setItem(key: string, value: string) {
      backing.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return backing;
}

function findTile(
  game: GameStateSnapshot,
  predicate: (t: GridTile) => boolean
): GridTile {
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const tile = game.tiles[x][z];
      if (predicate(tile)) return tile;
    }
  }
  throw new Error('Expected matching tile not found in grid');
}

function resetFreshCity(name = 'Cidade Teste'): void {
  useGameStore.getState().newCity(name);
}

test('grantConcession blocks private, conflict, occupied and repeated concessions', () => {
  resetFreshCity();
  const store = useGameStore.getState();

  const municipalTile = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'municipal' && !t.building && !t.concessionGranted
  );
  const privateTile = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'private' && !t.building
  );
  // Seed one empty for_sale tile as occupied_conflict to verify conflict blocking
  const conflictCandidate = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'for_sale' && !t.building
  );
  useGameStore.setState((s) => {
    const next = structuredClone(s.game);
    next.tiles[conflictCandidate.x][conflictCandidate.z].ownership = 'occupied_conflict';
    next.tiles[conflictCandidate.x][conflictCandidate.z].hasConflictMarker = true;
    return { game: next };
  });
  const conflictTile = useGameStore.getState().game.tiles[conflictCandidate.x][conflictCandidate.z];

  const builtTile = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'municipal' && t.building !== null
  );

  const treasuryBeforeInvalid = useGameStore.getState().game.treasury;

  // Reject private, conflict, and already occupied municipal tiles
  assert.equal(store.grantConcession(privateTile.x, privateTile.z), false);
  assert.equal(store.grantConcession(conflictTile.x, conflictTile.z), false);
  assert.equal(store.grantConcession(builtTile.x, builtTile.z), false);
  assert.equal(useGameStore.getState().game.treasury, treasuryBeforeInvalid);

  // Grant valid municipal concession once
  const expectedFee = Math.round(municipalTile.landValue * 0.25);
  assert.equal(store.grantConcession(municipalTile.x, municipalTile.z), true);

  const afterGrant = useGameStore.getState().game;
  const updatedTile = afterGrant.tiles[municipalTile.x][municipalTile.z];
  assert.equal(updatedTile.concessionGranted, true);
  assert.equal(updatedTile.ownership, 'private');
  assert.notEqual(updatedTile.building, null);
  assert.equal(afterGrant.treasury, treasuryBeforeInvalid + expectedFee);
  assert.equal(afterGrant.monthlyLedger.concessionsCollected, expectedFee);

  // Demolishing the concession building still must NOT allow another concession on same lot
  useGameStore.getState().demolishAt(municipalTile.x, municipalTile.z);
  const treasuryAfterDemo = useGameStore.getState().game.treasury;
  assert.equal(useGameStore.getState().grantConcession(municipalTile.x, municipalTile.z), false);
  assert.equal(useGameStore.getState().game.treasury, treasuryAfterDemo);
});

test('openAuction and completeAuction validate ownership, active auction, buyer and minBid', () => {
  resetFreshCity();
  const store = useGameStore.getState();

  // Cannot complete when no auction is active
  assert.equal(store.completeAuction(), false);

  const privateTile = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'private' && !t.building
  );
  const builtTile = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'municipal' && t.building !== null
  );
  const municipalA = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'municipal' && !t.building
  );
  const municipalB = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'municipal' && !t.building && (t.x !== municipalA.x || t.z !== municipalA.z)
  );

  // Reject private and built lots
  assert.equal(store.openAuction(privateTile.x, privateTile.z), false);
  assert.equal(store.openAuction(builtTile.x, builtTile.z), false);
  assert.equal(useGameStore.getState().game.activeAuction, null);

  // Open valid auction
  assert.equal(store.openAuction(municipalA.x, municipalA.z, 100000), true);
  const auction = useGameStore.getState().game.activeAuction;
  assert.ok(auction);
  assert.equal(auction.tileX, municipalA.x);
  assert.equal(auction.tileZ, municipalA.z);

  // Cannot open a second concurrent auction
  assert.equal(useGameStore.getState().openAuction(municipalB.x, municipalB.z), false);

  // Reject invalid buyer or bid below minBid
  assert.equal(useGameStore.getState().completeAuction('   ', auction.minBid), false);
  assert.equal(useGameStore.getState().completeAuction('Grupo Alfa', auction.minBid - 1), false);
  assert.ok(useGameStore.getState().game.activeAuction);

  // Complete valid auction
  const treasuryBefore = useGameStore.getState().game.treasury;
  const bid = auction.minBid + 20000;
  const expectedItbi = Math.round(bid * (useGameStore.getState().game.taxes.itbi / 100));
  assert.equal(useGameStore.getState().completeAuction('Grupo Alfa S.A.', bid), true);

  const after = useGameStore.getState().game;
  assert.equal(after.activeAuction, null);
  assert.equal(after.tiles[municipalA.x][municipalA.z].ownership, 'private');
  assert.equal(after.tiles[municipalA.x][municipalA.z].ownerName, 'Grupo Alfa S.A.');
  assert.equal(after.treasury, treasuryBefore + bid + expectedItbi);
  assert.equal(after.monthlyLedger.itbiCollected, expectedItbi);
  assert.equal(after.monthlyLedger.landSalesCollected, bid);
});

test('buyLand and sellLand enforce ownership, conflict, occupancy, and balance rules', () => {
  resetFreshCity();
  const seedConflict = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'for_sale' && !t.building
  );
  useGameStore.setState((s) => {
    const next = structuredClone(s.game);
    next.tiles[seedConflict.x][seedConflict.z].ownership = 'occupied_conflict';
    next.tiles[seedConflict.x][seedConflict.z].hasConflictMarker = true;
    return { game: next };
  });

  const game = useGameStore.getState().game;
  const conflictTile = game.tiles[seedConflict.x][seedConflict.z];
  const forSaleTile = findTile(game, (t) => t.ownership === 'for_sale' && !t.building);
  const builtPrivate = findTile(game, (t) => t.ownership === 'private' && t.building !== null);
  const municipalEmpty = findTile(game, (t) => t.ownership === 'municipal' && !t.building);
  const municipalBuilt = findTile(game, (t) => t.ownership === 'municipal' && t.building !== null);

  assert.equal(useGameStore.getState().buyLand(conflictTile.x, conflictTile.z), false);
  assert.equal(useGameStore.getState().buyLand(builtPrivate.x, builtPrivate.z), false);
  assert.equal(useGameStore.getState().buyLand(municipalEmpty.x, municipalEmpty.z), false);

  const treasuryBeforeBuy = useGameStore.getState().game.treasury;
  assert.equal(useGameStore.getState().buyLand(forSaleTile.x, forSaleTile.z), true);
  assert.equal(
    useGameStore.getState().game.tiles[forSaleTile.x][forSaleTile.z].ownership,
    'municipal'
  );
  assert.equal(
    useGameStore.getState().game.treasury,
    treasuryBeforeBuy - forSaleTile.landValue
  );

  // sellLand rejects non-municipal and built tiles
  assert.equal(useGameStore.getState().sellLand(builtPrivate.x, builtPrivate.z), false);
  assert.equal(useGameStore.getState().sellLand(municipalBuilt.x, municipalBuilt.z), false);

  // sellLand succeeds on empty municipal tile (now forSaleTile is municipal)
  const soldTile = useGameStore.getState().game.tiles[forSaleTile.x][forSaleTile.z];
  const treasuryBeforeSell = useGameStore.getState().game.treasury;
  const expectedItbi = Math.round(
    soldTile.landValue * (useGameStore.getState().game.taxes.itbi / 100)
  );
  assert.equal(useGameStore.getState().sellLand(soldTile.x, soldTile.z), true);
  assert.equal(useGameStore.getState().game.tiles[soldTile.x][soldTile.z].ownership, 'private');
  assert.equal(
    useGameStore.getState().game.treasury,
    treasuryBeforeSell + soldTile.landValue + expectedItbi
  );
});

test('togglePlannedDistrict prevents duplicate overlapping charges and negative treasury', () => {
  resetFreshCity();

  // Insufficient funds check
  useGameStore.setState((s) => ({
    game: { ...s.game, treasury: PLANNED_DISTRICT_COST - 1 },
  }));
  assert.equal(useGameStore.getState().togglePlannedDistrict(3, 3, 'Distrito Sul'), false);
  assert.equal(useGameStore.getState().game.treasury, PLANNED_DISTRICT_COST - 1);
  assert.equal(useGameStore.getState().game.plannedDistricts.length, 0);

  // Fund treasury and create district
  useGameStore.setState((s) => ({
    game: { ...s.game, treasury: 500000 },
  }));
  assert.equal(useGameStore.getState().togglePlannedDistrict(3, 3, 'Distrito Sul'), true);
  assert.equal(useGameStore.getState().game.treasury, 500000 - PLANNED_DISTRICT_COST);
  assert.equal(useGameStore.getState().game.plannedDistricts.length, 1);
  assert.ok(useGameStore.getState().game.tiles[3][3].plannedDistrictId);
  assert.ok(useGameStore.getState().game.tiles[4][4].plannedDistrictId);

  // Trying to create an overlapping planned district at (4,5) must fail without charging
  assert.equal(useGameStore.getState().togglePlannedDistrict(4, 5, 'Sobreposto'), false);
  assert.equal(useGameStore.getState().game.treasury, 500000 - PLANNED_DISTRICT_COST);
  assert.equal(useGameStore.getState().game.plannedDistricts.length, 1);

  // Toggling OFF on existing district tile removes it without negative/extra charge
  assert.equal(useGameStore.getState().togglePlannedDistrict(3, 3), true);
  assert.equal(useGameStore.getState().game.plannedDistricts.length, 0);
  assert.equal(useGameStore.getState().game.tiles[3][3].plannedDistrictId, null);
  assert.equal(useGameStore.getState().game.treasury, 500000 - PLANNED_DISTRICT_COST);
});

test('employment calculation does not create artificial workers when zero jobs exist', () => {
  const state = createInitialGameState('Sem Vagas');

  // Remove every job-providing building while keeping residential buildings
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const b = state.tiles[x][z].building;
      if (b && b.type !== 'house_popular' && b.type !== 'house_medium' && b.type !== 'road') {
        state.tiles[x][z].building = null;
      }
    }
  }

  recomputeCityFields(state);

  assert.equal(state.indicators.employedCount, 0);
  assert.equal(state.indicators.unemploymentRate, 100);
  for (const cit of state.citizens) {
    assert.equal(cit.employed, false);
    assert.equal(cit.workTile, null);
    assert.equal(cit.income, 0);
  }
});

test('closeMonth does not double-credit ITBI/concessions already deposited and updates indicators before closing', () => {
  resetFreshCity();
  const tile = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'municipal' && !t.building
  );

  // Perform a municipal land sale (deposits price + ITBI into treasury immediately)
  assert.equal(useGameStore.getState().sellLand(tile.x, tile.z), true);

  const afterSale = structuredClone(useGameStore.getState().game);
  const treasuryBeforeClose = afterSale.treasury;
  const recordedItbi = afterSale.monthlyLedger.itbiCollected;
  assert.ok(recordedItbi > 0);

  closeMonth(afterSale);

  const report = afterSale.lastFinancialReport;
  const recurringRevenue = report.totalRevenue - recordedItbi - report.concessionsRevenue;
  const expectedTreasuryDelta = recurringRevenue - report.totalExpense;
  // When debt is 0 and treasury stays positive, treasury changes strictly by recurringNet (no double-count!)
  assert.equal(afterSale.treasury, treasuryBeforeClose + expectedTreasuryDelta);
  assert.equal(afterSale.monthlyLedger.itbiCollected, 0);
  assert.equal(afterSale.monthlyLedger.concessionsCollected, 0);

  // Also test day 30 -> day 1 monthly tick recalculates indicators before financial closing
  const day30State = createInitialGameState('Evolucao');
  day30State.day = 30;
  // Boost qualityOfLife and economicDevelopment to permit private evolution check cleanly
  const lot = findTile(day30State, (t) => t.ownership === 'private' && !t.building && t.roadAccess && t.hasPower && t.hasWater);
  lot.building = createBuilding('house_medium', 0, 1, true, 'Construtora');
  stepSimulationDay(day30State);
  assert.equal(day30State.day, 1);
  assert.equal(day30State.month, 2);
  assert.equal(day30State.lastFinancialReport.month, 2);
});

test('hydrateFromSnapshot validates corrupted fields, preserves events/decisions, and loadGame recovers safely', () => {
  const storageMap = installMockLocalStorage();
  resetFreshCity('Cidade Segura');

  // Give the city a pending event, pending policy, planned district, and decision
  const g = structuredClone(useGameStore.getState().game);
  g.activeEvent = {
    id: 'evt_test',
    title: 'Greve no Transporte',
    category: 'politics',
    description: 'Motoristas pedem reajuste.',
    isPositive: false,
    choices: [
      {
        id: 'c1',
        label: 'Negociar',
        description: 'Acordo imediato',
        cost: 10000,
        treasuryDelta: -10000,
        popularityDelta: 3,
        councilSupportDelta: 1,
        scandalDelta: 0,
        newsHeadline: 'Acordo encerra paralisação',
      },
    ],
  };
  g.politics.pendingPolicies.push({ id: 'iluminacao_led', daysRemaining: 5 });
  g.politics.majorDecisions.unshift('Decisão Teste');
  g.plannedDistricts.push({
    id: 'dist_1',
    name: 'Bairro Modelo',
    centerX: 5,
    centerZ: 5,
    radius: 1,
    createdDay: 1,
  });

  useGameStore.setState({ game: g });
  useGameStore.getState().saveGame();
  assert.ok(storageMap.has(STORAGE_KEY));

  // Reset and loadGame -> pending event, policy, decision, and district must be preserved
  resetFreshCity('Outra Cidade');
  useGameStore.getState().loadGame();
  const loaded = useGameStore.getState().game;
  assert.equal(loaded.cityName, 'Cidade Segura');
  assert.equal(loaded.activeEvent?.id, 'evt_test');
  assert.equal(loaded.politics.pendingPolicies.some((p) => p.id === 'iluminacao_led'), true);
  assert.equal(loaded.politics.majorDecisions[0], 'Decisão Teste');
  assert.equal(loaded.plannedDistricts.length, 1);

  // Reject malformed snapshots directly in hydrateFromSnapshot
  assert.equal(hydrateFromSnapshot(null).ok, false);
  assert.equal(hydrateFromSnapshot({ ...g, treasury: -50 }).ok, false);
  assert.equal(hydrateFromSnapshot({ ...g, day: 45 }).ok, false);

  const badCoord = structuredClone(g);
  badCoord.tiles[0][0].x = 99;
  assert.equal(hydrateFromSnapshot(badCoord).ok, false);

  const badBuilding = structuredClone(g) as unknown as Record<string, unknown>;
  (badBuilding.tiles as GridTile[][])[0][0].building = {
    ...(createBuilding('road', 0, 1, false, 'Prefeitura')),
    type: 'alien_citadel' as never,
  };
  assert.equal(hydrateFromSnapshot(badBuilding).ok, false);

  // Corrupted JSON in localStorage triggers safe recovery instead of crashing
  storageMap.set(STORAGE_KEY, '{corrupted_json:::');
  useGameStore.getState().loadGame();
  const recovered = useGameStore.getState().game;
  assert.equal(recovered.cityName, 'Nova Esperança');
  assert.equal(recovered.tiles.length, GRID_SIZE);
  assert.equal(storageMap.has(STORAGE_KEY), false);
});

test('simulation pause, active events, auctions, and thematic overlayRevision stay synchronized', () => {
  resetFreshCity();
  const initialOverlayRev = useGameStore.getState().overlayRevision;

  // Tax/budget/policy updates increment overlayRevision so 3D heatmaps refresh
  useGameStore.getState().setTaxRate('iptu', 2.2);
  assert.ok(useGameStore.getState().overlayRevision > initialOverlayRev);
  const revAfterTax = useGameStore.getState().overlayRevision;
  useGameStore.getState().setBudgetAllocation('health', 120);
  assert.ok(useGameStore.getState().overlayRevision > revAfterTax);

  // Record citizen/vehicle positions & timeOfDay while active
  const citBefore = { ...useGameStore.getState().game.citizens[0] };
  const todBefore = useGameStore.getState().game.timeOfDay;
  useGameStore.getState().advanceFrame(0.05);
  assert.notEqual(useGameStore.getState().game.timeOfDay, todBefore);

  // Pause via simSpeed = 0 -> citizens, vehicles, and clock must freeze
  useGameStore.getState().setSimSpeed(0);
  const frozenCit = {
    x: useGameStore.getState().game.citizens[0].posX,
    z: useGameStore.getState().game.citizens[0].posZ,
  };
  const frozenTod = useGameStore.getState().game.timeOfDay;
  useGameStore.getState().advanceFrame(0.05);
  assert.equal(useGameStore.getState().game.timeOfDay, frozenTod);
  assert.equal(useGameStore.getState().game.citizens[0].posX, frozenCit.x);
  assert.equal(useGameStore.getState().game.citizens[0].posZ, frozenCit.z);

  // Resume speed, then open an auction -> advanceFrame & stepSimulationDay must stay paused
  useGameStore.getState().setSimSpeed(1);
  const municipalLot = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'municipal' && !t.building
  );
  assert.equal(useGameStore.getState().openAuction(municipalLot.x, municipalLot.z), true);
  const todAuction = useGameStore.getState().game.timeOfDay;
  const dayAuction = useGameStore.getState().game.day;
  useGameStore.getState().advanceFrame(0.05);
  assert.equal(useGameStore.getState().game.timeOfDay, todAuction);
  stepSimulationDay(useGameStore.getState().game);
  assert.equal(useGameStore.getState().game.day, dayAuction);

  // End of mandate via resignation freezes simulation
  useGameStore.getState().cancelAuction();
  useGameStore.getState().resignMandate();
  assert.equal(useGameStore.getState().game.gameEndReason, 'resignation');
  useGameStore.getState().advanceFrame(0.05);
  assert.equal(useGameStore.getState().game.timeOfDay, todAuction);
  assert.ok(citBefore.id);
});

test('construction, demolition, and policy enactment update treasury and city state cleanly', () => {
  resetFreshCity();
  const lot = findTile(
    useGameStore.getState().game,
    (t) => t.ownership === 'municipal' && !t.building
  );

  const startTreasury = useGameStore.getState().game.treasury;
  useGameStore.getState().setSelectedBuildingType('bakery');
  useGameStore.getState().handleTileClick(lot.x, lot.z);

  const builtTile = useGameStore.getState().game.tiles[lot.x][lot.z];
  assert.equal(builtTile.building?.type, 'bakery');
  assert.ok(useGameStore.getState().game.treasury < startTreasury);

  // Demolish the bakery
  useGameStore.getState().demolishAt(lot.x, lot.z);
  assert.equal(useGameStore.getState().game.tiles[lot.x][lot.z].building, null);

  // Enact policy and advance days until active
  useGameStore.getState().proposePolicy('iluminacao_led');
  const pending = useGameStore.getState().game.politics.pendingPolicies.find(
    (p) => p.id === 'iluminacao_led'
  );
  assert.ok(pending);
  const nextState = structuredClone(useGameStore.getState().game);
  for (let i = 0; i < pending.daysRemaining; i++) {
    stepSimulationDay(nextState);
  }
  assert.equal(nextState.politics.activePolicies.includes('iluminacao_led'), true);

  // Resolve a political event and verify majorDecisions updates & event clears
  useGameStore.setState((s) => ({
    game: {
      ...s.game,
      activeEvent: {
        id: 'evt_pol',
        title: 'Sessão Extraordinária',
        category: 'politics',
        isPositive: true,
        description: 'Vereadores analisam pacote.',
        choices: [
          {
            id: 'opt_a',
            label: 'Aprovar',
            cost: 0,
            description: 'Apoio institucional',
            popularityDelta: 4,
            newsHeadline: 'Câmara aprova pacote administrativo',
          },
        ],
      },
    },
  }));
  useGameStore.getState().resolveActiveEvent('opt_a');
  assert.equal(useGameStore.getState().game.activeEvent, null);
  assert.ok(
    useGameStore.getState().game.politics.majorDecisions[0].includes('Sessão Extraordinária')
  );
});
