export type BuildingCategory =
  | 'infrastructure'
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'services'
  | 'leisure';

export type BuildingTypeId =
  // Infraestrutura
  | 'road'
  | 'avenue'
  | 'power_grid'
  | 'sanitation'
  // Residencial
  | 'house_popular'
  | 'house_medium'
  | 'condo'
  | 'residential_tower'
  // Comercial
  | 'bakery'
  | 'market'
  | 'restaurant'
  | 'shop'
  | 'shopping_mall'
  // Industrial
  | 'small_factory'
  | 'warehouse'
  | 'logistics_center'
  | 'heavy_industry'
  // Serviços públicos
  | 'city_hall'
  | 'school'
  | 'health_post'
  | 'hospital'
  | 'police_station'
  | 'fire_station'
  | 'vocational_center'
  // Lazer e urbanismo
  | 'plaza'
  | 'park'
  | 'sports_center'
  | 'stadium';

export type CityLevelId =
  | 'vila'
  | 'municipio'
  | 'cidade_pequena'
  | 'cidade_media'
  | 'metropole'
  | 'capital_economica';

export type MapOverlayMode =
  | 'normal'
  | 'safety'
  | 'traffic'
  | 'pollution'
  | 'land_value'
  | 'education'
  | 'health'
  | 'employment'
  | 'happiness'
  | 'popularity'
  | 'services';

export type InteractionTool =
  | 'select'
  | 'build'
  | 'move'
  | 'upgrade'
  | 'demolish';

export type TileOwnership =
  | 'municipal'
  | 'private'
  | 'for_sale'
  | 'occupied_conflict';

export interface BuildingDefinition {
  id: BuildingTypeId;
  name: string;
  category: BuildingCategory;
  cost: number;
  maintenance: number; // monthly municipal cost (or upkeep)
  taxRevenueBase: number; // monthly economic tax contribution
  jobs: number;
  housingCapacity: number;
  pollution: number; // positive = pollutes, negative = cleans
  safetyBonus: number;
  healthBonus: number;
  educationBonus: number;
  happinessBonus: number;
  serviceRadius: number;
  unlockLevel: CityLevelId;
  isPublicService: boolean;
  isRoad?: boolean;
  isUtility?: 'power' | 'water';
  canUpgrade: boolean;
  description: string;
  accentColor: string;
}

export interface BuildingInstance {
  id: string;
  type: BuildingTypeId;
  level: 1 | 2 | 3;
  rotation: 0 | 1 | 2 | 3; // 0, 90, 180, 270 deg
  builtDay: number;
  condition: number; // 0-100
  isPrivate: boolean;
  ownerName: string;
  occupants: number;
  jobsFilled: number;
}

export interface GridTile {
  x: number;
  z: number;
  ownership: TileOwnership;
  ownerName: string;
  landValue: number; // R$ value of the lot
  hasPower: boolean;
  hasWater: boolean;
  roadAccess: boolean;
  safetyScore: number; // 0-100
  healthScore: number; // 0-100
  educationScore: number; // 0-100
  pollutionScore: number; // 0-100
  trafficScore: number; // 0-100
  happinessScore: number; // 0-100
  serviceCoverage: number; // 0-100
  crimeRisk: number; // 0-100
  building: BuildingInstance | null;
  hasTrees: boolean;
  hasConflictMarker?: boolean;
  concessionGranted?: boolean;
  plannedDistrictId?: string | null;
}

export type CitizenRoutine =
  | 'at_home'
  | 'commuting_work'
  | 'working'
  | 'school'
  | 'shopping'
  | 'leisure'
  | 'protesting';

export interface CitizenAgent {
  id: string;
  name: string;
  age: number;
  profession: string;
  income: number;
  employed: boolean;
  education: number; // 0-100
  health: number; // 0-100
  happiness: number; // 0-100
  housingNeed: number; // 0-100
  opinion: number; // 0-100
  thought: string;
  routine: CitizenRoutine;
  homeTile: { x: number; z: number } | null;
  workTile: { x: number; z: number } | null;
  // Spatial coordinates in world units
  posX: number;
  posZ: number;
  targetX: number;
  targetZ: number;
  speed: number;
  shirtColor: string;
  waitTimer: number;
}

export interface VehicleAgent {
  id: string;
  kind: 'sedan' | 'bus' | 'truck';
  color: string;
  posX: number;
  posZ: number;
  dirX: number;
  dirZ: number;
  speed: number;
  tileX: number;
  tileZ: number;
  progress: number;
}

export interface TaxRates {
  iptu: number; // 0.5 - 3.5 %
  iss: number; // 1.0 - 6.0 %
  itbi: number; // 1.0 - 5.0 %
}

export interface BudgetAllocations {
  health: number; // 50 - 150 %
  education: number; // 50 - 150 %
  security: number; // 50 - 150 %
  transport: number; // 50 - 150 %
  infrastructure: number; // 50 - 150 %
  socialPrograms: number; // 0 - 150 %
}

export interface MonthlyFinancialReport {
  month: number;
  year: number;
  iptuRevenue: number;
  issRevenue: number;
  itbiRevenue: number;
  transfersRevenue: number;
  serviceFeesRevenue: number;
  concessionsRevenue: number;
  totalRevenue: number;
  payrollExpense: number;
  healthExpense: number;
  educationExpense: number;
  securityExpense: number;
  transportExpense: number;
  infrastructureExpense: number;
  maintenanceExpense: number;
  socialExpense: number;
  debtInterestExpense: number;
  totalExpense: number;
  netBalance: number;
}

export interface CityIndicators {
  population: number;
  employedCount: number;
  unemploymentRate: number; // %
  housingCapacity: number;
  housingDeficit: number;
  safety: number; // 0-100
  health: number; // 0-100
  education: number; // 0-100
  mobility: number; // 0-100
  qualityOfLife: number; // 0-100
  pollution: number; // 0-100
  economicDevelopment: number; // 0-100
  socialInequality: number; // 0-100
  happiness: number; // 0-100
  popularity: number; // 0-100
  crimeEventsMonth: number;
  activeLandConflicts: number;
}

export interface PoliticalState {
  mayorName: string;
  viceMayorName: string;
  mandateNumber: number;
  mandateStartYear: number;
  mandateEndYear: number;
  councilSupport: number; // 0-100 (out of 9 councilors)
  councilorsFavor: number; // 0-9
  oppositionStrength: number; // 0-100
  scandalRisk: number; // 0-100
  impeachmentStage:
    | 'none'
    | 'investigation'
    | 'defense'
    | 'council_vote';
  impeachmentDaysLeft: number;
  activePolicies: string[]; // policy ids enacted
  pendingPolicies: { id: string; daysRemaining: number }[];
  majorDecisions: string[];
}

export interface PolicyDefinition {
  id: string;
  title: string;
  category: 'seguranca' | 'habitacao' | 'economia' | 'social' | 'urbanismo';
  cost: number;
  monthlyCost: number;
  implementationDays: number;
  minCouncilSupport: number; // % needed to pass Câmara
  description: string;
  effectsSummary: string;
}

export interface GameEventChoice {
  id: string;
  label: string;
  cost: number;
  description: string;
  treasuryDelta?: number;
  popularityDelta?: number;
  councilSupportDelta?: number;
  safetyDelta?: number;
  healthDelta?: number;
  educationDelta?: number;
  housingBonus?: number;
  scandalDelta?: number;
  resolveConflicts?: boolean;
  newsHeadline: string;
}

export interface ActiveGameEvent {
  id: string;
  title: string;
  category:
    | 'economy'
    | 'disaster'
    | 'security'
    | 'housing'
    | 'politics'
    | 'health';
  isPositive: boolean;
  description: string;
  choices: GameEventChoice[];
}

export interface NewsArticle {
  id: string;
  day: number;
  month: number;
  year: number;
  headline: string;
  summary: string;
  category: 'economia' | 'politica' | 'cidade' | 'seguranca' | 'social';
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  unlockedDay?: number;
}

export type GameEndReason =
  | 'election_lost'
  | 'impeachment'
  | 'collapse'
  | 'resignation'
  | null;

export interface ActiveAuction {
  id: string;
  tileX: number;
  tileZ: number;
  minBid: number;
  currentBid: number;
  highestBidder: string;
  bids: { bidder: string; amount: number }[];
  status: 'open';
}

export interface PlannedDistrict {
  id: string;
  name: string;
  centerX: number;
  centerZ: number;
  radius: number;
  createdDay: number;
}

export interface MonthlyLedger {
  itbiCollected: number;
  concessionsCollected: number;
  landSalesCollected: number;
}

export interface GameStateSnapshot {
  cityName: string;
  gridSize: number;
  tiles: GridTile[][];
  treasury: number;
  debt: number;
  day: number; // 1-30
  month: number; // 1-12
  year: number;
  totalDays: number;
  timeOfDay: number; // 0..24 hours
  simSpeed: 0 | 1 | 2 | 4 | 8;
  cityLevel: CityLevelId;
  taxes: TaxRates;
  budgets: BudgetAllocations;
  lastFinancialReport: MonthlyFinancialReport;
  monthlyLedger: MonthlyLedger;
  indicators: CityIndicators;
  politics: PoliticalState;
  citizens: CitizenAgent[];
  vehicles: VehicleAgent[];
  news: NewsArticle[];
  achievements: Achievement[];
  plannedDistricts: PlannedDistrict[];
  activeAuction: ActiveAuction | null;
  activeEvent: ActiveGameEvent | null;
  electionPending: boolean;
  gameEndReason: GameEndReason;
}

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type CameraMode = 'strategic' | 'drone' | 'follow';

