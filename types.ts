export type Vector3 = [number, number, number];

// ─────────────────────────────────────────────
// GAME RULESET
// ─────────────────────────────────────────────
export type RuleSet = 'CLASSIC_3PLUS' | 'VALUE_REQUIRED';

// ─────────────────────────────────────────────
// CAMPAIGN DATA
// ─────────────────────────────────────────────
export interface LevelData {
  id: number;
  unlocked: boolean;
  stars: number;
  bestScore: number;
  rank: string; // "S", "A", "B", "C", "D"
}

export interface WorldData {
  id: number;
  name: string;
  description: string;
  levels: LevelData[];
}

// ─────────────────────────────────────────────
// UI / FX
// ─────────────────────────────────────────────
export interface ScorePopup {
  id: string;
  x: number;
  y: number;
  z: number;
  value: number;
  startTime: number; // Uses gameTime
  isJolly?: boolean;
}

// ─────────────────────────────────────────────
// DIE STATE
// ─────────────────────────────────────────────
export interface DieState {
  id: string;
  gridPos: { x: number; z: number };
  y: number;
  targetY: number;
  rotation: { x: number; y: number; z: number; w: number };
  value: number;
  faces: {
    top: number;
    bottom: number;
    front: number;
    back: number;
    left: number;
    right: number;
  };

  /**
   * Status Invariants:
   * - 'falling': Physics is active. Interaction locked.
   * - 'idle': Physics resting. Interaction allowed.
   * - 'matched': Transient state before clearing.
   * - 'clearing': Visual animation before removal. Collision disabled.
   */
  status: 'falling' | 'idle' | 'matched' | 'clearing';

  clearingStartTime?: number; // Uses gameTime
  spawnTime: number; // Uses gameTime
  
  // DIE TYPES / FLAGS
  isJolly?: boolean;
  isStone?: boolean;
  isDummy?: boolean;
  isTutorialPlayer?: boolean; 

  /**
   * FROZEN DIE MECHANICS (Endless Mode)
   * A frozen die is locked in place and cannot be matched or moved 
   * until its internal timers expire relative to gameTime.
   */
  isFrozen?: boolean;

  /**
   * The logical gameTime (ms) when the ice fully shatters.
   * After this time, the die reverts to a STANDARD state.
   * 
   * Invariant: freezeEndTime > thawTime
   * Default: spawnTime + 10000ms
   */
  freezeEndTime?: number;

  /**
   * The logical gameTime (ms) when the die enters the 'Thawing' phase.
   * Between thawTime and freezeEndTime, visual cracks appear.
   * 
   * Default: spawnTime + 5000ms
   */
  thawTime?: number;
}

// ─────────────────────────────────────────────
// GAME STATE
// ─────────────────────────────────────────────
export interface GameState {
  screen: 'MENU' | 'CHAPTER_SELECT' | 'GAME';
  gameMode: 'ENDLESS' | 'CAMPAIGN';
  ruleset: RuleSet;
  
  // DETERMINISTIC TIME SOURCE
  // We separate Logic Time from Wall Clock Time to allow pausing/resuming 
  // without drift and to ensure deterministic physics steps.
  gameTime: number; 

  currentWorldId: number;
  currentLevel: number;
  dice: DieState[];
  score: number;
  lives: number;
  
  // LIFECYCLE FLAGS
  // gameOver: Final state, no inputs accepted.
  gameOver: boolean;
  // levelComplete: Victory state, inputs locked, waiting for user to proceed.
  levelComplete: boolean;
  // isVictoryPending: Intermediate state. Logic has detected a win, 
  // but we must wait for all dice to settle (idle) before showing UI.
  isVictoryPending: boolean;

  isPaused: boolean;
  
  showBriefing: boolean;
  briefingStep: number;
  selectedDieId: string | null;
  combo: number;
  
  lastSpawnTime: number; // Uses gameTime
  
  isPlaying: boolean;
  nextSpawnPos: { x: number; z: number };
  nextSpawnValue: number;
  nextSpawnIsJolly: boolean;
  nextSpawnIsStone: boolean;
  nextSpawnIsFrozen: boolean; // Source of Truth for Frozen Preview
  scorePopups: ScorePopup[];
  
  // Power-up State
  isFrozen: boolean;
  freezeEndTime: number; // Uses gameTime
  freezeCooldownEnd: number; // Uses gameTime

  // Economy & Meta-Progression
  coins: number;
  coinsEarnedInLevel: number;
  playerLevel: number;
  playerXp: number;
  
  // UI State for Leveling
  showLevelUpModal: boolean;
  levelUpRewardCoins: number;
  xpGainedInSession: number;

  // Campaign progress (Persistent via store)
  worlds: WorldData[];
  
  // Current session campaign stats
  diceClearedCount: number;
  matchedValues: Set<number>;
  livesLostInLevel: boolean;
  starsEarned: number;
  
  // Tutorial specific state
  tutorialActive: boolean;
  tutorialStep:
    | 'NONE'
    | 'WELCOME'
    | 'PLAYING'
    | 'VICTORY_ANIMATION'
    | 'VICTORY_WAIT'
    | 'W1L2_1'
    | 'W1L2_2'
    | 'W2L1_1';
  tutorialMessage: string | null;
  tutorialIgnoreFailures: boolean;
  
  // Input Lock for Cinematic Delays
  isInputLocked: boolean;
  
  showSpawnWarning: boolean;
}

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────
export const GRID_ROWS = 6;
export const GRID_COLS = 6;
export const MAX_STACK_HEIGHT = 3;
export const DIE_SIZE = 1;
export const SPAWN_INTERVAL = 5000;
export const CLEAR_DURATION = 1000;
export const FREEZE_DURATION = 10000;
export const FREEZE_COOLDOWN = 60000; 
export const FREEZE_COST = 300;
