import { create } from 'zustand';
import { BUILDINGS, LEVEL_ORDER } from '../data/buildings';
import { MUNICIPAL_POLICIES, PRIVATE_OWNERS } from '../data/eventsAndPolicies';
import {
  addNews,
  createInitialGameState,
  GRID_SIZE,
  hydrateFromSnapshot,
  nextId,
  recomputeCityFields,
  stepCitizensMotion,
  stepVehiclesMotion,
  syncVisibleAgents,
} from '../simulation/cityEngine';
import { stepSimulationDay } from '../simulation/tickEngine';
import {
  BudgetAllocations,
  BuildingTypeId,
  CameraMode,
  GameStateSnapshot,
  GraphicsQuality,
  InteractionTool,
  MapOverlayMode,
  TaxRates,
} from '../types/game';

export const STORAGE_KEY = 'city_tycoon_4d_save_v1';
export const GRAPHICS_STORAGE_KEY = 'city_tycoon_4d_graphics_v1';
export const PLANNED_DISTRICT_COST = 120000;

export type LeftMenuTab = 'build' | 'realestate' | 'economy' | 'politics';

interface UIMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface GameStoreState {
  game: GameStateSnapshot;
  tool: InteractionTool;
  selectedBuildingType: BuildingTypeId;
  buildRotation: 0 | 1 | 2 | 3;
  movingFromTile: { x: number; z: number } | null;
  selectedTile: { x: number; z: number } | null;
  selectedCitizenId: string | null;
  followCitizenId: string | null;
  followVehicleId: string | null;
  cameraMode: CameraMode;
  graphicsQuality: GraphicsQuality;
  leftDrawerOpen: boolean;
  mapOverlay: MapOverlayMode;
  activeLeftTab: LeftMenuTab;
  hudCollapsed: boolean;
  cameraFocusTarget: { x: number; z: number; nonce: number } | null;
  toast: UIMessage | null;
  sceneRevision: number;
  overlayRevision: number;

  // UI Actions
  setTool: (tool: InteractionTool) => void;
  setSelectedBuildingType: (type: BuildingTypeId) => void;
  rotateBuild: () => void;
  setMapOverlay: (mode: MapOverlayMode) => void;
  setActiveLeftTab: (tab: LeftMenuTab) => void;
  setLeftDrawerOpen: (open: boolean) => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  setCameraMode: (mode: CameraMode) => void;
  setFollowVehicle: (id: string | null) => void;
  toggleHudCollapsed: () => void;
  setSimSpeed: (speed: 0 | 1 | 2 | 4 | 8) => void;
  selectTile: (x: number, z: number) => void;
  selectCitizen: (id: string | null) => void;
  setFollowCitizen: (id: string | null) => void;
  clearSelection: () => void;
  focusCameraOnTile: (x: number, z: number) => void;
  showToast: (text: string, tone?: UIMessage['tone']) => void;

  // World & Building Actions
  handleTileClick: (x: number, z: number) => void;
  upgradeBuildingAt: (x: number, z: number) => void;
  demolishAt: (x: number, z: number) => void;
  startMoveAt: (x: number, z: number) => void;

  // Real Estate (Banco Imobiliário) Actions
  buyLand: (x: number, z: number) => boolean;
  sellLand: (x: number, z: number) => boolean;
  openAuction: (x: number, z: number, minBid?: number) => boolean;
  completeAuction: (buyerName?: string, bidAmount?: number) => boolean;
  cancelAuction: () => void;
  grantConcession: (x: number, z: number) => boolean;
  togglePlannedDistrict: (x: number, z: number, name?: string) => boolean;
  regularizeConflictTile: (x: number, z: number) => boolean;

  // Economy & Politics Actions
  setTaxRate: (key: keyof TaxRates, value: number) => void;
  setBudgetAllocation: (key: keyof BudgetAllocations, value: number) => void;
  proposePolicy: (policyId: string) => void;
  resolveActiveEvent: (choiceId: string) => void;
  negotiateCouncilSupport: () => void;
  runElectionCampaign: () => void;
  resolveElection: () => void;
  resignMandate: () => void;

  // Simulation Loop & Persistence
  advanceFrame: (dtSeconds: number) => void;
  saveGame: () => void;
  loadGame: () => void;
  hydrateFromRaw: (raw: unknown) => boolean;
  newCity: (cityName?: string) => void;
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function loadInitialSnapshot(): { snapshot: GameStateSnapshot; recoveredFromCorruption: boolean } {
  const storage = getSafeStorage();
  if (!storage) {
    return { snapshot: createInitialGameState('Nova Esperança'), recoveredFromCorruption: false };
  }
  try {
    const rawStr = storage.getItem(STORAGE_KEY);
    if (!rawStr) {
      return { snapshot: createInitialGameState('Nova Esperança'), recoveredFromCorruption: false };
    }
    const parsed = JSON.parse(rawStr);
    const result = hydrateFromSnapshot(parsed);
    if (result.ok) {
      return { snapshot: result.state, recoveredFromCorruption: false };
    }
    storage.removeItem(STORAGE_KEY);
    return { snapshot: createInitialGameState('Nova Esperança'), recoveredFromCorruption: true };
  } catch {
    try {
      storage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    return { snapshot: createInitialGameState('Nova Esperança'), recoveredFromCorruption: true };
  }
}

function detectInitialGraphicsQuality(): GraphicsQuality {
  const storage = getSafeStorage();
  try {
    const saved = storage?.getItem(GRAPHICS_STORAGE_KEY);
    if (saved === 'low' || saved === 'medium' || saved === 'high' || saved === 'ultra') {
      return saved;
    }
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined') {
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const cores = navigator.hardwareConcurrency ?? 8;
    if (isMobile || cores <= 2) return 'medium';
    if (cores >= 8) return 'high';
  }
  return 'high';
}

let dayAccumulator = 0;

const boot = loadInitialSnapshot();

export const useGameStore = create<GameStoreState>((set, get) => ({
  game: boot.snapshot,
  tool: 'select',
  selectedBuildingType: 'house_popular',
  buildRotation: 0,
  movingFromTile: null,
  selectedTile: null,
  selectedCitizenId: null,
  followCitizenId: null,
  followVehicleId: null,
  cameraMode: 'strategic',
  graphicsQuality: detectInitialGraphicsQuality(),
  leftDrawerOpen: false,
  mapOverlay: 'normal',
  activeLeftTab: 'realestate',
  hudCollapsed: false,
  cameraFocusTarget: null,
  toast: boot.recoveredFromCorruption
    ? {
        id: nextId('toast'),
        text: 'Salvamento anterior corrompido. Nova partida segura iniciada.',
        tone: 'warning',
      }
    : null,
  sceneRevision: 1,
  overlayRevision: 1,

  showToast: (text, tone = 'info') => {
    set({ toast: { id: nextId('toast'), text, tone } });
  },

  setTool: (tool) => set({ tool, movingFromTile: null }),
  setSelectedBuildingType: (type) =>
    set({ selectedBuildingType: type, tool: 'build', movingFromTile: null }),
  rotateBuild: () =>
    set((s) => ({ buildRotation: ((s.buildRotation + 1) % 4) as 0 | 1 | 2 | 3 })),
  setMapOverlay: (mapOverlay) => set((s) => ({ mapOverlay, overlayRevision: s.overlayRevision + 1 })),
  setActiveLeftTab: (activeLeftTab) => set({ activeLeftTab, leftDrawerOpen: true }),
  setLeftDrawerOpen: (leftDrawerOpen) => set({ leftDrawerOpen }),
  setGraphicsQuality: (graphicsQuality) => {
    const storage = getSafeStorage();
    try {
      storage?.setItem(GRAPHICS_STORAGE_KEY, graphicsQuality);
    } catch {
      // ignore
    }
    set({ graphicsQuality });
  },
  setCameraMode: (cameraMode) => {
    if (cameraMode === 'follow') {
      const s = get();
      if (!s.followCitizenId && !s.followVehicleId) {
        const firstCit = s.selectedCitizenId ?? s.game.citizens[0]?.id ?? null;
        if (firstCit) {
          set({ cameraMode: 'follow', followCitizenId: firstCit, selectedCitizenId: firstCit });
          return;
        }
      }
      set({ cameraMode: 'follow' });
    } else {
      set({ cameraMode, followCitizenId: null, followVehicleId: null });
    }
  },
  setFollowVehicle: (id) =>
    set((s) => ({
      followVehicleId: id,
      followCitizenId: null,
      cameraMode: id ? 'follow' : s.cameraMode === 'follow' ? 'strategic' : s.cameraMode,
    })),
  toggleHudCollapsed: () => set((s) => ({ hudCollapsed: !s.hudCollapsed })),

  setSimSpeed: (speed) =>
    set((s) => ({
      game: { ...s.game, simSpeed: speed },
    })),

  selectTile: (x, z) =>
    set({
      selectedTile: { x, z },
      selectedCitizenId: null,
    }),

  selectCitizen: (id) =>
    set({
      selectedCitizenId: id,
      selectedTile: null,
    }),

  setFollowCitizen: (id) =>
    set((s) => ({
      followCitizenId: id,
      followVehicleId: null,
      cameraMode: id ? 'follow' : s.cameraMode === 'follow' ? 'strategic' : s.cameraMode,
    })),

  clearSelection: () =>
    set((s) => ({
      selectedTile: null,
      selectedCitizenId: null,
      followCitizenId: null,
      followVehicleId: null,
      movingFromTile: null,
      cameraMode: s.cameraMode === 'follow' ? 'strategic' : s.cameraMode,
    })),

  focusCameraOnTile: (x, z) =>
    set({
      cameraFocusTarget: { x, z, nonce: Date.now() },
    }),

  handleTileClick: (x, z) => {
    const state = get();
    const { tool, selectedBuildingType, buildRotation, movingFromTile, game } = state;

    if (x < 0 || x >= GRID_SIZE || z < 0 || z >= GRID_SIZE) return;
    const tile = game.tiles[x][z];

    if (tool === 'select') {
      state.selectTile(x, z);
      return;
    }

    if (tool === 'demolish') {
      state.demolishAt(x, z);
      return;
    }

    if (tool === 'upgrade') {
      state.upgradeBuildingAt(x, z);
      return;
    }

    if (tool === 'move') {
      if (!movingFromTile) {
        if (!tile.building) {
          state.showToast('Selecione um terreno com construção para mover.', 'warning');
          return;
        }
        set({ movingFromTile: { x, z }, selectedTile: { x, z } });
        return;
      } else {
        if (movingFromTile.x === x && movingFromTile.z === z) {
          set({ movingFromTile: null });
          return;
        }
        if (tile.building) {
          state.showToast('O terreno de destino já está ocupado.', 'error');
          return;
        }
        if (tile.ownership === 'occupied_conflict') {
          state.showToast('Resolva a disputa fundiária deste terreno antes de construir.', 'error');
          return;
        }
        if (
          game.activeAuction &&
          game.activeAuction.tileX === x &&
          game.activeAuction.tileZ === z
        ) {
          state.showToast('Este terreno está em leilão ativo.', 'error');
          return;
        }
        const moveCost = 8000;
        if (game.treasury < moveCost) {
          state.showToast('Saldo insuficiente para realocação (R$ 8.000).', 'error');
          return;
        }
        const nextGame = structuredClone(game);
        const srcTile = nextGame.tiles[movingFromTile.x][movingFromTile.z];
        const dstTile = nextGame.tiles[x][z];
        dstTile.building = srcTile.building;
        dstTile.hasTrees = false;
        dstTile.ownership = srcTile.ownership;
        dstTile.ownerName = srcTile.ownerName;
        srcTile.building = null;
        nextGame.treasury -= moveCost;
        recomputeCityFields(nextGame);
        syncVisibleAgents(nextGame);
        set((s) => ({
          game: nextGame,
          movingFromTile: null,
          selectedTile: { x, z },
          sceneRevision: s.sceneRevision + 1,
          overlayRevision: s.overlayRevision + 1,
          toast: {
            id: nextId('t'),
            text: 'Construção realocada com sucesso (-R$ 8.000).',
            tone: 'success',
          },
        }));
        return;
      }
    }

    if (tool === 'build') {
      const def = BUILDINGS[selectedBuildingType];
      if (LEVEL_ORDER[game.cityLevel] < LEVEL_ORDER[def.unlockLevel]) {
        state.showToast(`Desbloqueado no nível ${def.unlockLevel.replace('_', ' ')}.`, 'warning');
        return;
      }
      if (tile.building) {
        state.showToast('Este terreno já possui uma construção.', 'error');
        return;
      }
      if (tile.ownership === 'occupied_conflict') {
        state.showToast('Terreno sob conflito fundiário! Regularize antes de construir.', 'error');
        return;
      }
      if (
        game.activeAuction &&
        game.activeAuction.tileX === x &&
        game.activeAuction.tileZ === z
      ) {
        state.showToast('Este terreno está em leilão ativo.', 'error');
        return;
      }
      if (def.id === 'city_hall') {
        let hasHall = false;
        for (let ix = 0; ix < GRID_SIZE; ix++) {
          for (let iz = 0; iz < GRID_SIZE; iz++) {
            if (game.tiles[ix][iz].building?.type === 'city_hall') hasHall = true;
          }
        }
        if (hasHall) {
          state.showToast(
            'Já existe uma Prefeitura Municipal na cidade. Use Mover para realocá-la.',
            'warning'
          );
          return;
        }
      }

      const landAcquisitionFee =
        tile.ownership === 'municipal' ? 0 : Math.round(tile.landValue * 0.35);
      const totalCost = def.cost + landAcquisitionFee;

      if (game.treasury < totalCost) {
        state.showToast(
          `Orçamento insuficiente. Necessário: R$ ${totalCost.toLocaleString('pt-BR')}.`,
          'error'
        );
        return;
      }

      const nextGame = structuredClone(game);
      const target = nextGame.tiles[x][z];
      target.hasTrees = false;
      target.building = {
        id: nextId('bld'),
        type: def.id,
        level: 1,
        rotation: buildRotation,
        builtDay: nextGame.totalDays,
        condition: 100,
        isPrivate: !def.isPublicService,
        ownerName: def.isPublicService
          ? 'Prefeitura Municipal'
          : PRIVATE_OWNERS[(x * 7 + z * 3) % PRIVATE_OWNERS.length],
        occupants: 0,
        jobsFilled: 0,
      };
      if (def.isPublicService) {
        target.ownership = 'municipal';
        target.ownerName = 'Prefeitura Municipal';
      } else if (target.ownership === 'for_sale') {
        target.ownership = 'private';
        target.ownerName = target.building.ownerName;
      }
      nextGame.treasury -= totalCost;

      if (def.category === 'services' || def.category === 'leisure') {
        addNews(
          nextGame,
          `Prefeitura inaugura ${def.name} na quadra (${x}, ${z})`,
          def.description,
          'cidade'
        );
      }

      recomputeCityFields(nextGame);
      syncVisibleAgents(nextGame);
      set((s) => ({
        game: nextGame,
        selectedTile: { x, z },
        sceneRevision: s.sceneRevision + 1,
        overlayRevision: s.overlayRevision + 1,
        toast: {
          id: nextId('t'),
          text: `${def.name} construído (-R$ ${totalCost.toLocaleString('pt-BR')}).`,
          tone: 'success',
        },
      }));
    }
  },

  upgradeBuildingAt: (x, z) => {
    const { game } = get();
    const tile = game.tiles[x]?.[z];
    if (!tile?.building) {
      get().showToast('Nenhuma construção neste terreno.', 'warning');
      return;
    }
    const def = BUILDINGS[tile.building.type];
    if (!def.canUpgrade) {
      get().showToast(`${def.name} não possui melhorias adicionais.`, 'info');
      return;
    }
    if (tile.building.level >= 3) {
      get().showToast(`${def.name} já está no nível máximo (Nível 3).`, 'info');
      return;
    }
    const cost = Math.round(def.cost * 0.75 * tile.building.level);
    if (game.treasury < cost) {
      get().showToast(
        `Saldo insuficiente para melhoria (R$ ${cost.toLocaleString('pt-BR')}).`,
        'error'
      );
      return;
    }
    const nextGame = structuredClone(game);
    const b = nextGame.tiles[x][z].building!;
    b.level = (b.level + 1) as 1 | 2 | 3;
    nextGame.treasury -= cost;
    recomputeCityFields(nextGame);
    syncVisibleAgents(nextGame);
    set((s) => ({
      game: nextGame,
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: {
        id: nextId('t'),
        text: `${def.name} evoluído para Nível ${b.level}!`,
        tone: 'success',
      },
    }));
  },

  demolishAt: (x, z) => {
    const { game } = get();
    const tile = game.tiles[x]?.[z];
    if (!tile?.building) {
      get().showToast('Terreno já está vazio.', 'info');
      return;
    }
    if (tile.building.type === 'city_hall') {
      get().showToast('A Prefeitura não pode ser demolida. Use a ferramenta Mover.', 'error');
      return;
    }
    const def = BUILDINGS[tile.building.type];
    const demoCost = Math.round(def.cost * 0.08);
    if (game.treasury < demoCost) {
      get().showToast('Saldo insuficiente para demolição.', 'error');
      return;
    }
    const nextGame = structuredClone(game);
    nextGame.tiles[x][z].building = null;
    nextGame.treasury -= demoCost;
    recomputeCityFields(nextGame);
    syncVisibleAgents(nextGame);
    set((s) => ({
      game: nextGame,
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: {
        id: nextId('t'),
        text: `${def.name} demolido (-R$ ${demoCost.toLocaleString('pt-BR')}).`,
        tone: 'info',
      },
    }));
  },

  startMoveAt: (x, z) => {
    const tile = get().game.tiles[x]?.[z];
    if (!tile?.building) return;
    set({ tool: 'move', movingFromTile: { x, z } });
    get().showToast('Clique em um terreno vazio para realocar esta construção.', 'info');
  },

  buyLand: (x, z) => {
    const { game } = get();
    if (x < 0 || x >= GRID_SIZE || z < 0 || z >= GRID_SIZE) return false;
    const tile = game.tiles[x][z];
    if (tile.ownership === 'municipal') {
      get().showToast('Este terreno já pertence ao patrimônio público municipal.', 'info');
      return false;
    }
    if (tile.ownership === 'occupied_conflict') {
      get().showToast('Terreno em conflito fundiário! Utilize a regularização antes de adquirir.', 'error');
      return false;
    }
    if (tile.building) {
      get().showToast('Não é possível comprar um terreno já ocupado por edificação.', 'error');
      return false;
    }
    const price = tile.landValue;
    if (game.treasury < price) {
      get().showToast(
        `Saldo insuficiente para aquisição (R$ ${price.toLocaleString('pt-BR')}).`,
        'error'
      );
      return false;
    }
    const nextGame = structuredClone(game);
    const t = nextGame.tiles[x][z];
    t.ownership = 'municipal';
    t.ownerName = 'Prefeitura Municipal';
    t.hasConflictMarker = false;
    nextGame.treasury -= price;
    recomputeCityFields(nextGame);
    set((s) => ({
      game: nextGame,
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: {
        id: nextId('t'),
        text: `Terreno adquirido para patrimônio municipal (-R$ ${price.toLocaleString('pt-BR')}).`,
        tone: 'success',
      },
    }));
    return true;
  },

  sellLand: (x, z) => {
    const { game } = get();
    if (x < 0 || x >= GRID_SIZE || z < 0 || z >= GRID_SIZE) return false;
    const tile = game.tiles[x][z];
    if (tile.ownership !== 'municipal') {
      get().showToast('Apenas terrenos municipais podem ser vendidos.', 'warning');
      return false;
    }
    if (tile.building) {
      get().showToast('Não é possível vender terreno ocupado por construção.', 'error');
      return false;
    }
    if (tile.concessionGranted) {
      get().showToast('Terreno vinculado a concessão ativa não pode ser vendido diretamente.', 'error');
      return false;
    }
    if (
      game.activeAuction &&
      game.activeAuction.tileX === x &&
      game.activeAuction.tileZ === z
    ) {
      get().showToast('Finalize ou cancele o leilão ativo antes de vender este lote.', 'error');
      return false;
    }
    const price = tile.landValue;
    const itbi = Math.round(price * (game.taxes.itbi / 100));
    const nextGame = structuredClone(game);
    const t = nextGame.tiles[x][z];
    t.ownership = 'private';
    t.ownerName = PRIVATE_OWNERS[(x + z) % PRIVATE_OWNERS.length];
    nextGame.treasury += price + itbi;
    nextGame.monthlyLedger.itbiCollected += itbi;
    nextGame.monthlyLedger.landSalesCollected += price;
    recomputeCityFields(nextGame);
    set((s) => ({
      game: nextGame,
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: {
        id: nextId('t'),
        text: `Lote vendido ao setor privado (+R$ ${(price + itbi).toLocaleString('pt-BR')} com ITBI).`,
        tone: 'success',
      },
    }));
    return true;
  },

  openAuction: (x, z, customMinBid) => {
    const { game } = get();
    if (x < 0 || x >= GRID_SIZE || z < 0 || z >= GRID_SIZE) return false;
    if (game.activeAuction) {
      get().showToast('Já existe um leilão municipal em andamento. Conclua-o primeiro.', 'warning');
      return false;
    }
    const tile = game.tiles[x][z];
    if (tile.ownership !== 'municipal') {
      get().showToast('Somente terrenos de domínio municipal podem ir a leilão.', 'error');
      return false;
    }
    if (tile.building) {
      get().showToast('Apenas terrenos municipais desocupados podem ser leiloados.', 'error');
      return false;
    }
    if (tile.concessionGranted) {
      get().showToast('Este lote já foi objeto de concessão.', 'error');
      return false;
    }

    const baseMin = Math.round(tile.landValue * 0.9);
    const minBid =
      customMinBid !== undefined && Number.isFinite(customMinBid) && customMinBid >= baseMin
        ? Math.round(customMinBid)
        : baseMin;

    const ecoFactor = 1.08 + (game.indicators.economicDevelopment / 100) * 0.35;
    const highestBid = Math.max(minBid, Math.round(tile.landValue * ecoFactor));
    const bidder1 = PRIVATE_OWNERS[(x * 3 + z * 5) % PRIVATE_OWNERS.length];
    const bidder2 = PRIVATE_OWNERS[(x * 5 + z * 2 + 1) % PRIVATE_OWNERS.length];

    const nextGame = structuredClone(game);
    nextGame.activeAuction = {
      id: nextId('auc'),
      tileX: x,
      tileZ: z,
      minBid,
      currentBid: highestBid,
      highestBidder: bidder1,
      bids: [
        { bidder: bidder2, amount: Math.max(minBid, Math.round(highestBid * 0.92)) },
        { bidder: bidder1, amount: highestBid },
      ],
      status: 'open',
    };

    set({
      game: nextGame,
      selectedTile: { x, z },
      toast: {
        id: nextId('t'),
        text: `Leilão aberto para quadra (${x}, ${z})! Lance atual: R$ ${highestBid.toLocaleString('pt-BR')}.`,
        tone: 'info',
      },
    });
    return true;
  },

  completeAuction: (buyerName, bidAmount) => {
    const { game } = get();
    const auction = game.activeAuction;
    if (!auction || auction.status !== 'open') {
      get().showToast('Não há leilão ativo para finalizar.', 'error');
      return false;
    }

    const tile = game.tiles[auction.tileX]?.[auction.tileZ];
    if (!tile || tile.ownership !== 'municipal' || tile.building || tile.concessionGranted) {
      get().showToast('O lote do leilão não está mais elegível para transferência.', 'error');
      return false;
    }

    const finalBuyer = (buyerName ?? auction.highestBidder).trim();
    const finalBid = Math.round(bidAmount ?? auction.currentBid);
    if (!finalBuyer) {
      get().showToast('Comprador inválido para conclusão do leilão.', 'error');
      return false;
    }
    if (!Number.isFinite(finalBid) || finalBid < auction.minBid) {
      get().showToast(
        `Lance abaixo do mínimo exigido (R$ ${auction.minBid.toLocaleString('pt-BR')}).`,
        'error'
      );
      return false;
    }

    const itbi = Math.round(finalBid * (game.taxes.itbi / 100));
    const nextGame = structuredClone(game);
    const t = nextGame.tiles[auction.tileX][auction.tileZ];
    t.ownership = 'private';
    t.ownerName = finalBuyer;
    nextGame.treasury += finalBid + itbi;
    nextGame.monthlyLedger.itbiCollected += itbi;
    nextGame.monthlyLedger.landSalesCollected += finalBid;
    nextGame.activeAuction = null;

    addNews(
      nextGame,
      `Leilão arrematado por ${finalBuyer} (R$ ${finalBid.toLocaleString('pt-BR')})`,
      `Lote na quadra (${auction.tileX}, ${auction.tileZ}) foi transferido com recolhimento de ITBI.`,
      'economia'
    );
    recomputeCityFields(nextGame);

    set((s) => ({
      game: nextGame,
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: {
        id: nextId('t'),
        text: `Leilão concluído! Receita de R$ ${(finalBid + itbi).toLocaleString('pt-BR')}.`,
        tone: 'success',
      },
    }));
    return true;
  },

  cancelAuction: () => {
    const { game } = get();
    if (!game.activeAuction) return;
    set({
      game: { ...game, activeAuction: null },
      toast: { id: nextId('t'), text: 'Leilão municipal cancelado.', tone: 'info' },
    });
  },

  grantConcession: (x, z) => {
    const { game } = get();
    if (x < 0 || x >= GRID_SIZE || z < 0 || z >= GRID_SIZE) return false;
    const tile = game.tiles[x][z];

    if (tile.ownership !== 'municipal') {
      get().showToast(
        'Concessão permitida apenas em terrenos públicos municipais (não privados ou em conflito).',
        'error'
      );
      return false;
    }
    if (tile.concessionGranted) {
      get().showToast('Este terreno já recebeu uma concessão.', 'warning');
      return false;
    }
    if (tile.building) {
      get().showToast('Terreno já possui construção instalada.', 'error');
      return false;
    }
    if (
      game.activeAuction &&
      game.activeAuction.tileX === x &&
      game.activeAuction.tileZ === z
    ) {
      get().showToast('Terreno em leilão ativo não pode ser concedido.', 'error');
      return false;
    }

    const grantTypes: BuildingTypeId[] =
      game.indicators.housingDeficit > 15
        ? ['house_medium', 'condo']
        : ['bakery', 'market', 'restaurant', 'small_factory'];
    const pickType = grantTypes[(x + z) % grantTypes.length];
    const def = BUILDINGS[pickType];

    const nextGame = structuredClone(game);
    const t = nextGame.tiles[x][z];
    t.hasTrees = false;
    t.concessionGranted = true;
    t.ownership = 'private';
    t.ownerName = PRIVATE_OWNERS[(x * 5 + z) % PRIVATE_OWNERS.length];
    t.building = {
      id: nextId('bld'),
      type: pickType,
      level: 1,
      rotation: 0,
      builtDay: nextGame.totalDays,
      condition: 100,
      isPrivate: true,
      ownerName: t.ownerName,
      occupants: 0,
      jobsFilled: 0,
    };
    const concessionFee = Math.round(tile.landValue * 0.25);
    nextGame.treasury += concessionFee;
    nextGame.monthlyLedger.concessionsCollected += concessionFee;

    addNews(
      nextGame,
      `Concessão municipal viabiliza ${def.name}`,
      `${t.ownerName} assume investimento na quadra (${x}, ${z}) mediante outorga de R$ ${concessionFee.toLocaleString('pt-BR')}.`,
      'economia'
    );
    recomputeCityFields(nextGame);
    syncVisibleAgents(nextGame);
    set((s) => ({
      game: nextGame,
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: {
        id: nextId('t'),
        text: `Concessão firmada! ${def.name} instalado (+R$ ${concessionFee.toLocaleString('pt-BR')}).`,
        tone: 'success',
      },
    }));
    return true;
  },

  togglePlannedDistrict: (x, z, name) => {
    const { game } = get();
    if (x < 0 || x >= GRID_SIZE || z < 0 || z >= GRID_SIZE) return false;
    const clickedTile = game.tiles[x][z];

    // Toggle OFF if already part of a planned district (never charges!)
    if (clickedTile.plannedDistrictId) {
      const targetDistrictId = clickedTile.plannedDistrictId;
      const nextGame = structuredClone(game);
      nextGame.plannedDistricts = nextGame.plannedDistricts.filter(
        (d) => d.id !== targetDistrictId
      );
      for (let ix = 0; ix < GRID_SIZE; ix++) {
        for (let iz = 0; iz < GRID_SIZE; iz++) {
          if (nextGame.tiles[ix][iz].plannedDistrictId === targetDistrictId) {
            nextGame.tiles[ix][iz].plannedDistrictId = null;
          }
        }
      }
      recomputeCityFields(nextGame);
      set((s) => ({
        game: nextGame,
        sceneRevision: s.sceneRevision + 1,
        overlayRevision: s.overlayRevision + 1,
        toast: {
          id: nextId('t'),
          text: 'Zoneamento de bairro planejado desativado na região.',
          tone: 'info',
        },
      }));
      return true;
    }

    // Prevent overlapping duplicate charge
    const radius = 1; // 3x3 neighborhood
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx >= 0 && nx < GRID_SIZE && nz >= 0 && nz < GRID_SIZE) {
          if (game.tiles[nx][nz].plannedDistrictId) {
            get().showToast(
              'Área sobrepõe um bairro planejado existente. Selecione o centro dele para desativar.',
              'warning'
            );
            return false;
          }
        }
      }
    }

    if (game.treasury < PLANNED_DISTRICT_COST) {
      get().showToast(
        `Saldo insuficiente para criar bairro planejado (R$ ${PLANNED_DISTRICT_COST.toLocaleString('pt-BR')}).`,
        'error'
      );
      return false;
    }

    const districtId = nextId('dist');
    const districtName = name?.trim() || `Bairro Planejado (${x}, ${z})`;
    const nextGame = structuredClone(game);
    nextGame.treasury -= PLANNED_DISTRICT_COST;
    nextGame.plannedDistricts.push({
      id: districtId,
      name: districtName,
      centerX: x,
      centerZ: z,
      radius,
      createdDay: nextGame.totalDays,
    });
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx >= 0 && nx < GRID_SIZE && nz >= 0 && nz < GRID_SIZE) {
          nextGame.tiles[nx][nz].plannedDistrictId = districtId;
        }
      }
    }
    addNews(
      nextGame,
      `${districtName} é instituído pela Prefeitura`,
      'Diretrizes urbanísticas valorizam lotes e elevam bem-estar na vizinhança.',
      'cidade'
    );
    recomputeCityFields(nextGame);
    set((s) => ({
      game: nextGame,
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: {
        id: nextId('t'),
        text: `${districtName} criado (-R$ ${PLANNED_DISTRICT_COST.toLocaleString('pt-BR')}).`,
        tone: 'success',
      },
    }));
    return true;
  },

  regularizeConflictTile: (x, z) => {
    const { game } = get();
    const tile = game.tiles[x]?.[z];
    if (!tile || tile.ownership !== 'occupied_conflict') return false;
    const cost = 45000;
    if (game.treasury < cost) {
      get().showToast(
        'Necessário R$ 45.000 para regularização fundiária e infraestrutura básica.',
        'error'
      );
      return false;
    }
    const nextGame = structuredClone(game);
    const t = nextGame.tiles[x][z];
    t.ownership = 'private';
    t.ownerName = 'Cooperativa Habitacional Regularizada';
    t.hasConflictMarker = false;
    t.hasTrees = false;
    t.building = {
      id: nextId('bld'),
      type: 'house_popular',
      level: 1,
      rotation: 0,
      builtDay: nextGame.totalDays,
      condition: 100,
      isPrivate: true,
      ownerName: t.ownerName,
      occupants: 0,
      jobsFilled: 0,
    };
    nextGame.treasury -= cost;
    nextGame.indicators.popularity = Math.min(99, nextGame.indicators.popularity + 4);
    addNews(
      nextGame,
      `Prefeitura conclui regularização fundiária na quadra (${x}, ${z})`,
      'Famílias recebem títulos de moradia e o lote é integrado à malha urbana.',
      'social'
    );
    recomputeCityFields(nextGame);
    syncVisibleAgents(nextGame);
    set((s) => ({
      game: nextGame,
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: {
        id: nextId('t'),
        text: 'Área regularizada com moradias populares (-R$ 45.000).',
        tone: 'success',
      },
    }));
    return true;
  },

  setTaxRate: (key, value) =>
    set((s) => {
      const nextGame = structuredClone(s.game);
      nextGame.taxes[key] = value;
      recomputeCityFields(nextGame);
      return { game: nextGame, overlayRevision: s.overlayRevision + 1 };
    }),

  setBudgetAllocation: (key, value) =>
    set((s) => {
      const nextGame = structuredClone(s.game);
      nextGame.budgets[key] = value;
      recomputeCityFields(nextGame);
      return { game: nextGame, overlayRevision: s.overlayRevision + 1 };
    }),

  proposePolicy: (policyId) => {
    const { game } = get();
    const pol = MUNICIPAL_POLICIES.find((p) => p.id === policyId);
    if (!pol) return;
    if (
      game.politics.activePolicies.includes(policyId) ||
      game.politics.pendingPolicies.some((p) => p.id === policyId)
    ) {
      get().showToast('Este projeto já está ativo ou em tramitação.', 'info');
      return;
    }
    if (game.politics.councilSupport < pol.minCouncilSupport) {
      get().showToast(
        `Apoio insuficiente na Câmara (necessário ${pol.minCouncilSupport}%, atual ${game.politics.councilSupport}%).`,
        'error'
      );
      return;
    }
    if (game.treasury < pol.cost) {
      get().showToast(`Orçamento insuficiente (R$ ${pol.cost.toLocaleString('pt-BR')}).`, 'error');
      return;
    }

    const nextGame = structuredClone(game);
    nextGame.treasury -= pol.cost;
    nextGame.politics.pendingPolicies.push({
      id: pol.id,
      daysRemaining: pol.implementationDays,
    });
    if (pol.id === 'regularizacao_fundiaria') {
      for (let x = 0; x < GRID_SIZE; x++) {
        for (let z = 0; z < GRID_SIZE; z++) {
          if (nextGame.tiles[x][z].ownership === 'occupied_conflict') {
            nextGame.tiles[x][z].ownership = 'municipal';
            nextGame.tiles[x][z].hasConflictMarker = false;
          }
        }
      }
    }
    addNews(
      nextGame,
      `Câmara aprova projeto "${pol.title}"`,
      `Implementação prevista em ${pol.implementationDays} dias com investimento inicial de R$ ${pol.cost.toLocaleString('pt-BR')}.`,
      'politica'
    );
    recomputeCityFields(nextGame);
    set((s) => ({
      game: nextGame,
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: { id: nextId('t'), text: `Projeto "${pol.title}" aprovado pela Câmara!`, tone: 'success' },
    }));
  },

  resolveActiveEvent: (choiceId) => {
    const { game } = get();
    if (!game.activeEvent) return;
    const choice = game.activeEvent.choices.find((c) => c.id === choiceId);
    if (!choice) return;
    if (choice.cost > 0 && game.treasury < choice.cost) {
      get().showToast('Tesouro insuficiente para esta escolha!', 'error');
      return;
    }

    const nextGame = structuredClone(game);
    if (choice.treasuryDelta) nextGame.treasury = Math.max(0, nextGame.treasury + choice.treasuryDelta);
    if (choice.popularityDelta) {
      nextGame.indicators.popularity = Math.max(
        5,
        Math.min(99, nextGame.indicators.popularity + choice.popularityDelta)
      );
    }
    if (choice.councilSupportDelta) {
      nextGame.politics.councilSupport = Math.max(
        8,
        Math.min(96, nextGame.politics.councilSupport + choice.councilSupportDelta)
      );
    }
    if (choice.scandalDelta) {
      nextGame.politics.scandalRisk = Math.max(
        0,
        Math.min(100, nextGame.politics.scandalRisk + choice.scandalDelta)
      );
    }
    if (choice.resolveConflicts) {
      for (let x = 0; x < GRID_SIZE; x++) {
        for (let z = 0; z < GRID_SIZE; z++) {
          if (nextGame.tiles[x][z].ownership === 'occupied_conflict') {
            nextGame.tiles[x][z].ownership = 'municipal';
            nextGame.tiles[x][z].hasConflictMarker = false;
          }
        }
      }
    }
    nextGame.politics.majorDecisions.unshift(`${nextGame.activeEvent!.title}: ${choice.label}`);
    addNews(nextGame, choice.newsHeadline, choice.description, 'cidade');
    nextGame.activeEvent = null;
    recomputeCityFields(nextGame);

    set((s) => ({
      game: nextGame,
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: { id: nextId('t'), text: 'Decisão administrativa registrada.', tone: 'info' },
    }));
  },

  negotiateCouncilSupport: () => {
    const { game } = get();
    const cost = 65000;
    if (game.treasury < cost) {
      get().showToast(
        'Orçamento insuficiente para articulação de emendas locais (R$ 65.000).',
        'error'
      );
      return;
    }
    const nextGame = structuredClone(game);
    nextGame.treasury -= cost;
    nextGame.politics.councilSupport = Math.min(95, nextGame.politics.councilSupport + 10);
    nextGame.politics.councilorsFavor = Math.max(
      1,
      Math.min(9, Math.round((nextGame.politics.councilSupport / 100) * 9))
    );
    addNews(
      nextGame,
      'Prefeitura amplia diálogo com vereadores por pautas de infraestrutura',
      'Acordo destina recursos para demandas prioritárias dos bairros.',
      'politica'
    );
    set({
      game: nextGame,
      toast: { id: nextId('t'), text: 'Apoio na Câmara ampliado (+10%).', tone: 'success' },
    });
  },

  runElectionCampaign: () => {
    const { game } = get();
    const cost = 90000;
    if (game.treasury < cost) {
      get().showToast('Saldo insuficiente para campanha institucional (R$ 90.000).', 'error');
      return;
    }
    const nextGame = structuredClone(game);
    nextGame.treasury -= cost;
    nextGame.indicators.popularity = Math.min(99, nextGame.indicators.popularity + 6);
    set({
      game: nextGame,
      toast: { id: nextId('t'), text: 'Prestação de contas realizada (+6% popularidade).', tone: 'success' },
    });
  },

  resolveElection: () => {
    const { game } = get();
    const nextGame = structuredClone(game);
    const voteShare = Math.round(
      nextGame.indicators.popularity * 0.72 +
        nextGame.indicators.qualityOfLife * 0.28 -
        nextGame.politics.scandalRisk * 0.25
    );
    if (voteShare >= 50) {
      nextGame.electionPending = false;
      nextGame.politics.mandateNumber += 1;
      nextGame.politics.mandateStartYear = nextGame.year + 1;
      nextGame.politics.mandateEndYear = nextGame.year + 4;
      nextGame.year += 1;
      nextGame.month = 1;
      nextGame.day = 1;
      const ach = nextGame.achievements.find((a) => a.id === 'reelection');
      if (ach && !ach.unlocked) {
        ach.unlocked = true;
        ach.unlockedDay = nextGame.totalDays;
      }
      addNews(
        nextGame,
        `Reeleição confirmada com ${Math.min(89, voteShare)}% dos votos válidos!`,
        `Novo mandato de 4 anos começa com foco em desenvolvimento contínuo de ${nextGame.cityName}.`,
        'politica'
      );
      set({
        game: nextGame,
        toast: {
          id: nextId('t'),
          text: `Você foi reeleito(a) com ${Math.min(89, voteShare)}% dos votos!`,
          tone: 'success',
        },
      });
    } else {
      nextGame.electionPending = false;
      nextGame.gameEndReason = 'election_lost';
      set({ game: nextGame });
    }
  },

  resignMandate: () =>
    set((s) => ({
      game: { ...s.game, gameEndReason: 'resignation' },
    })),

  advanceFrame: (dtSeconds) => {
    const { game } = get();
    // Halt citizens, vehicles, clock and simulation during pause, political events, auction or mandate end
    if (
      game.simSpeed === 0 ||
      game.gameEndReason !== null ||
      game.activeEvent !== null ||
      game.electionPending ||
      game.activeAuction !== null
    ) {
      return;
    }

    const speedMult = game.simSpeed;
    const simDt = Math.min(0.1, dtSeconds) * speedMult;

    stepCitizensMotion(game, simDt * 1.4);
    stepVehiclesMotion(game, simDt * 1.4);

    const dayLength = 8.0;
    dayAccumulator += simDt;
    const newTimeOfDay = (game.timeOfDay + (simDt / dayLength) * 24) % 24;

    if (dayAccumulator >= dayLength) {
      dayAccumulator -= dayLength;
      const nextGame = structuredClone(game);
      nextGame.timeOfDay = newTimeOfDay;
      stepSimulationDay(nextGame);
      if (nextGame.day === 1) {
        const storage = getSafeStorage();
        if (storage) {
          try {
            storage.setItem(STORAGE_KEY, JSON.stringify(nextGame));
          } catch {
            // ignore quota error
          }
        }
      }
      set((s) => ({
        game: nextGame,
        sceneRevision: nextGame.day === 1 ? s.sceneRevision + 1 : s.sceneRevision,
        overlayRevision: s.overlayRevision + 1,
      }));
    } else {
      game.timeOfDay = newTimeOfDay;
    }
  },

  saveGame: () => {
    const storage = getSafeStorage();
    if (!storage) {
      get().showToast('Armazenamento local indisponível.', 'error');
      return;
    }
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(get().game));
      get().showToast('Cidade salva no navegador com sucesso!', 'success');
    } catch {
      get().showToast('Não foi possível salvar no armazenamento local.', 'error');
    }
  },

  hydrateFromRaw: (raw) => {
    const res = hydrateFromSnapshot(raw);
    if (!res.ok) {
      const fallback = createInitialGameState('Nova Esperança');
      set((s) => ({
        game: fallback,
        selectedTile: null,
        selectedCitizenId: null,
        followCitizenId: null,
        movingFromTile: null,
        sceneRevision: s.sceneRevision + 1,
        overlayRevision: s.overlayRevision + 1,
        toast: {
          id: nextId('t'),
          text: `Salvamento inválido (${res.error}). Partida segura restaurada.`,
          tone: 'warning',
        },
      }));
      return false;
    }
    set((s) => ({
      game: res.state,
      selectedTile: null,
      selectedCitizenId: null,
      followCitizenId: null,
      movingFromTile: null,
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: { id: nextId('t'), text: 'Cidade carregada com sucesso!', tone: 'success' },
    }));
    return true;
  },

  loadGame: () => {
    const storage = getSafeStorage();
    if (!storage) {
      get().showToast('Armazenamento local indisponível.', 'error');
      return;
    }
    try {
      const rawStr = storage.getItem(STORAGE_KEY);
      if (!rawStr) {
        get().showToast('Nenhum salvamento local encontrado.', 'warning');
        return;
      }
      const parsed = JSON.parse(rawStr);
      get().hydrateFromRaw(parsed);
    } catch {
      storage.removeItem(STORAGE_KEY);
      get().hydrateFromRaw(null);
    }
  },

  newCity: (cityName = 'Nova Esperança') => {
    const fresh = createInitialGameState(cityName);
    dayAccumulator = 0;
    set((s) => ({
      game: fresh,
      selectedTile: null,
      selectedCitizenId: null,
      followCitizenId: null,
      movingFromTile: null,
      tool: 'select',
      sceneRevision: s.sceneRevision + 1,
      overlayRevision: s.overlayRevision + 1,
      toast: { id: nextId('t'), text: `Nova cidade "${cityName}" fundada!`, tone: 'success' },
    }));
  },
}));
