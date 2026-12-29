export type Denomination = 5 | 25 | 50 | 100 | 500 | 1000;
export type ChipStack = Record<Denomination, number>;
export interface Level {
  id: string;
  smallBlind: number;
  bigBlind: number;
  durationSeconds: number;
  isBreak?: boolean;
}
export interface Settings {
  players: number;
  totalMinutes: number;
  levelMinutes?: number;
  breakMinutes: number;
}
export interface Player {
  id: string;
  name: string;
}
export interface Team {
  id: string;
  name: string;
  memberIds: string[];
  maxMembers?: 2 | 3;
}
export interface FinanceSettings {
  buyIn: number;
  teamSize: 0 | 2 | 3;
  teamPot: number;
  prizePercentages: [number, number, number];
}
export interface FinanceResult {
  podium: [string, string, string];
  winningTeamId?: string;
}
export type Page = 'setup' | 'plan' | 'clock' | 'results' | 'final';
export interface Round {
  cash?: boolean;
  finance: FinanceSettings;
  teams: Team[];
  result: FinanceResult;
}
export interface SetupDraft {
  settings: Settings;
  names: string[];
}
export interface Session {
  tournament: Tournament | null;
  setup?: SetupDraft;
  previous?: Tournament;
  archive?: Tournament[];
  history?: Record<string, number>;
}
export interface Payment {
  from: string | null; // null represents the cash box
  to: string | null;
  amount: number;
}
export interface ExchangeRow {
  id: string;
  take: ChipStack;
  give: ChipStack;
}
export interface Tournament {
  exchanges?: Record<number, ExchangeRow[]>;
  carryIn?: Record<string, number>;
  skippedExchanges?: number[];
  seats?: string[];
  dealer?: string;
  eliminated?: string[];
  paid?: Payment[];
  rounds?: Round[];
  archivedAt?: number;
  draftCash?: boolean;
  remainingMs?: number;
  elapsedMs?: number;
  overtimeMs?: number;
  cash?: boolean;
  pendingBalances?: Record<string, number>;
  draft?: FinanceResult;
  editing?: number;
  inputs?: Record<string, string>;

  page?: Page;
  balances?: Record<string, number>;
  legacyBalances?: boolean;
  settings: Settings;
  players: Player[];
  teams: Team[];
  finance: FinanceSettings;
  result?: FinanceResult;
  stack: ChipStack;
  levels: Level[];
  currentLevel: number;
  remainingSeconds: number;
  elapsedSeconds: number;
  running: boolean;
  endsAt?: number;
}
