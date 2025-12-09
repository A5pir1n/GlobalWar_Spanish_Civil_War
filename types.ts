export type UnitType = 'Militia' | 'Infantry' | 'Cavalry' | 'Artillery' | 'Fighter' | 'Bomber' | 'Destroyer' | 'LightCruiser' | 'HeavyCruiser' | 'Battlecruiser' | 'Battleship' | 'CoastalSub' | 'Submarine' | 'Transport';

export interface UnitStats {
  id: UnitType;
  name: string;
  attack: number | null; // null means cannot attack
  defense: number;
  move: number;
  icon: any;
  cost: number;
}

export type ArmyComposition = Record<UnitType, number>;

export type GamePhase =
  | 'PHASE_0_FIRST_STRIKE'
  | 'PHASE_0_FIRST_STRIKE_ALLOCATION'
  | 'SETUP'
  | 'PHASE_1_ATTACKER_ROLL'
  | 'PHASE_2_DEFENDER_ROLL'
  | 'PHASE_3_ALLOCATION'
  | 'PHASE_4_DECISION'
  | 'GAME_OVER';

export interface BattleRequest {
  region: string;
  attacker: ArmyComposition;
  defender: ArmyComposition;
}

export interface RecruitmentState {
  active: boolean;
  roll: number | null;
  target: number;
  success: boolean;
  bonusClaimed: boolean;
  isRolling: boolean;
}

export interface GameState {
  units: Unit[];
  regionOwners: Record<string, 'nationalist' | 'republican' | 'neutral'>;
  winner: 'nationalist' | 'republican' | null; // NEW: Victory State
  currentTurn: 'nationalist' | 'republican';
  currentPhase: number;
  battleQueue: BattleRequest[];
  recruitmentState: RecruitmentState;
  placementQueue: Record<string, number>;
  startOfTurnOwners: Record<string, 'nationalist' | 'republican' | 'neutral'>;
  capturedRegionsThisTurn: string[];
  purchasedUnit: UnitType | 'Militia Upgrade' | null;
  purchaseTab: 'land' | 'naval' | 'air';
  retreatState: { active: boolean; units: Unit[]; sourceRegion: string };
  aircraftReturnState: { active: boolean; units: Unit[]; sourceRegion: string };
}
export interface RollResult {
  id: string; // Unique ID for animation
  unitType: UnitType;
  roll: number;
  targetStats: number | null;
  isHit: boolean;
  isAirSuperiority?: boolean;
}

export interface BattleLog {
  round: number;
  message: string;
  type: 'info' | 'danger' | 'success';
}

export interface Unit {
  id: string;
  type: UnitType;
  owner: 'nationalist' | 'republican';
  region: string;
  targetRegion?: string;
  status: 'idle' | 'moving' | 'attacking' | 'loaded';
  hasMoved: boolean;
  distanceTraveled: number;
  cargo?: string[]; // IDs of loaded units (only for Transports)
  originRegion?: string; // Where the unit came from (for Transport Unload/Redo)
}
