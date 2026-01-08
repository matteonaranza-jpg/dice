import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { v4 as uuidv4 } from 'uuid';
import {
  GameState,
  DieState,
  GRID_ROWS,
  GRID_COLS,
  MAX_STACK_HEIGHT,
  SPAWN_INTERVAL,
  CLEAR_DURATION,
  WorldData,
  FREEZE_DURATION,
  FREEZE_COOLDOWN,
  FREEZE_COST
} from '../types';
import { rotateFaces, INITIAL_FACES, calculateWorldRotation } from '../utils/diceUtils';
import { findMatches, calculateValidMoves, updateFrozenDice, canMoveDie } from '../utils/gameLogic';
import { audioService } from '../services/audioService';

interface GameActions {
  startGame: (mode: 'ENDLESS' | 'CAMPAIGN', worldId?: number, levelId?: number) => void;
  openChapterSelect: () => void;
  closeBriefing: () => void;
  advanceBriefingStep: () => void;
  cancelBriefing: () => void;
  exitToMenu: () => void;
  nextLevel: () => void;
  spawnDie: () => void;
  updateGame: (delta: number) => void;
  selectDie: (id: string | null) => void;
  attemptRotate: (id: string, screenDelta: { x: number; y: number }, cameraAngle: number) => void;
  moveSelectedDieTo: (targetX: number, targetZ: number) => void;
  getValidMoves: () => { x: number; z: number }[];
  restart: () => void;
  togglePause: () => void;
  resumeGame: () => void;
  removeScorePopup: (id: string) => void;
  recordLevelProgress: (worldId: number, levelId: number, stars: number, score: number) => void;
  dismissTutorialMessage: () => void;
  activateFreeze: () => void;
  dismissLevelUp: () => void;
}

const JOLLY_RATE = 0.08;
const STONE_RATE = 0.05;
const WARNING_WINDOW = 2000;

const INITIAL_WORLDS: WorldData[] = [
  {
    id: 1,
    name: 'WORLD 1: BASICS',
    description: 'Learn the fundamentals of dice rolling and matching.',
    levels: [
      { id: 1, unlocked: true, stars: 0, bestScore: 0, rank: '-' },
      { id: 2, unlocked: false, stars: 0, bestScore: 0, rank: '-' },
      { id: 3, unlocked: false, stars: 0, bestScore: 0, rank: '-' }
    ]
  },
  {
    id: 2,
    name: 'WORLD 2: INTERMEDIATE',
    description: 'Introducing stone dice and tighter goals.',
    levels: [
      { id: 1, unlocked: true, stars: 0, bestScore: 0, rank: '-' },
      { id: 2, unlocked: false, stars: 0, bestScore: 0, rank: '-' },
      { id: 3, unlocked: false, stars: 0, bestScore: 0, rank: '-' }
    ]
  },
  {
    id: 3,
    name: 'WORLD 3: EXPERT',
    description: 'The ultimate challenge. Mastering the jolly.',
    levels: [
      { id: 1, unlocked: false, stars: 0, bestScore: 0, rank: '-' },
      { id: 2, unlocked: false, stars: 0, bestScore: 0, rank: '-' },
      { id: 3, unlocked: false, stars: 0, bestScore: 0, rank: '-' }
    ]
  }
];

const calculateRank = (stars: number) => {
  if (stars === 3) return 'S';
  if (stars === 2) return 'A';
  if (stars === 1) return 'B';
  return 'C';
};

export const getLevelTargets = (worldId: number, levelId: number) => {
  let target = 20;
  let unique = 3;

  if (worldId === 1) {
    if (levelId <= 2) {
      target = 3;
      unique = 1;
    } else if (levelId === 3) {
      target = 6;
      unique = 2;
    }
  } else if (worldId === 2) {
    if (levelId === 1) {
      target = 9;
      unique = 2;
    }
  }
  return { target, unique };
};

const calculateStars = (worldId: number, levelId: number, livesLost: boolean, uniqueCount: number) => {
  const { unique } = getLevelTargets(worldId, levelId);
  let stars = 1;
  if (!livesLost) stars++;
  if (uniqueCount >= unique) stars++;
  return stars;
};

const getRandomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

const calculateNextSpawnType = (mode: 'ENDLESS' | 'CAMPAIGN', worldId: number, level: number) => {
  if (mode === 'CAMPAIGN') {
    if (worldId === 1) return { isJolly: false, isStone: false, isFrozen: false };
    if (worldId === 2 && level === 1) return { isJolly: false, isStone: false, isFrozen: false };
  }

  const rand = Math.random();
  const isJolly = rand < JOLLY_RATE;
  const isStone = !isJolly && rand < JOLLY_RATE + STONE_RATE;

  let isFrozen = false;
  if (mode === 'ENDLESS' && !isJolly && !isStone) {
    isFrozen = Math.random() < 0.1;
  }

  return { isJolly, isStone, isFrozen };
};

const findSafeSpawnPos = (dice: DieState[]) => {
  let attempts = 0;
  while (attempts < 100) {
    const x = getRandomInt(0, GRID_ROWS - 1);
    const z = getRandomInt(0, GRID_COLS - 1);
    const stack = dice.filter(d => d.gridPos.x === x && d.gridPos.z === z && d.status !== 'clearing');
    if (stack.length === 0) return { x, z };
    attempts++;
  }
  return { x: 0, z: 0 };
};

const findEndlessSpawnPos = (dice: DieState[]) => {
  let attempts = 0;
  while (attempts < 30) {
    const x = getRandomInt(0, GRID_ROWS - 1);
    const z = getRandomInt(0, GRID_COLS - 1);
    const hasStone = dice.some(d => d.gridPos.x === x && d.gridPos.z === z && d.isStone && d.status !== 'clearing');
    if (!hasStone) return { x, z };
    attempts++;
  }
  return { x: getRandomInt(0, GRID_ROWS - 1), z: getRandomInt(0, GRID_COLS - 1) };
};

const getRandomOrientation = () => {
  let faces = { ...INITIAL_FACES };
  let rotation = { x: 0, y: 0, z: 0, w: 1 };
  const rolls = getRandomInt(10, 25);
  for (let i = 0; i < rolls; i++) {
    const axis = Math.random() > 0.5 ? 'x' : 'z';
    const dir = (Math.random() > 0.5 ? 1 : -1) as 1 | -1;
    faces = rotateFaces(faces, axis, dir);
    rotation = calculateWorldRotation(rotation, axis, dir);
  }
  return { faces, rotation };
};

const createDieFromPrecalculated = (
  x: number,
  z: number,
  preValue: number,
  isJolly: boolean,
  isStone: boolean,
  gameTime: number,
  isDummy: boolean = false,
  isFrozen: boolean = false
): DieState => {
  let orientation = getRandomOrientation();
  if (!isJolly && !isStone) {
    let safetyCounter = 0;
    while (orientation.faces.top !== preValue && safetyCounter < 100) {
      orientation = getRandomOrientation();
      safetyCounter++;
    }
  }

  return {
    id: uuidv4(),
    gridPos: { x, z },
    y: 12,
    targetY: 0,
    rotation: orientation.rotation,
    value: isStone ? -1 : isJolly ? 0 : orientation.faces.top,
    faces: orientation.faces,
    status: 'falling',
    spawnTime: gameTime,
    isJolly,
    isStone,
    isDummy,
    isFrozen,
    freezeEndTime: isFrozen ? gameTime + FREEZE_DURATION : undefined,
    thawTime: isFrozen ? gameTime + FREEZE_DURATION / 2 : undefined
  };
};

const setupTutorialLevel = (gameTime: number): DieState[] => {
  const staticDie1: DieState = {
    id: 'static-1',
    gridPos: { x: 2, z: 2 },
    y: 0,
    targetY: 0,
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    value: 1,
    faces: { ...INITIAL_FACES },
    status: 'idle',
    spawnTime: gameTime,
    isStone: false
  };

  const staticDie2: DieState = { ...staticDie1, id: 'static-2', gridPos: { x: 3, z: 2 } };

  let startFaces = { ...INITIAL_FACES };
  let startRot = { x: 0, y: 0, z: 0, w: 1 };
  startFaces = rotateFaces(startFaces, 'z', -1);
  startRot = calculateWorldRotation(startRot, 'z', -1);

  const playerDie: DieState = {
    id: 'player-tutorial',
    gridPos: { x: 5, z: 2 },
    y: 0,
    targetY: 0,
    rotation: startRot,
    value: startFaces.top,
    faces: startFaces,
    status: 'idle',
    spawnTime: gameTime,
    isTutorialPlayer: true
  };

  return [staticDie1, staticDie2, playerDie];
};

const setupWorld2Level1 = (gameTime: number): DieState[] => {
  let faces5 = { ...INITIAL_FACES };
  let rot5 = { x: 0, y: 0, z: 0, w: 1 };
  faces5 = rotateFaces(faces5, 'x', 1);
  rot5 = calculateWorldRotation(rot5, 'x', 1);

  const die1: DieState = {
    id: uuidv4(),
    gridPos: { x: 2, z: 2 },
    y: 0,
    targetY: 0,
    rotation: rot5,
    value: 5,
    faces: faces5,
    status: 'idle',
    spawnTime: gameTime
  };
  const die2: DieState = { ...die1, id: uuidv4(), gridPos: { x: 3, z: 2 } };
  return [die1, die2];
};

interface EnhancedGameState extends GameState {}

export const useGameStore = create<EnhancedGameState & GameActions>()(
  persist(
    (set, get) => ({
      screen: 'MENU',
      gameMode: 'ENDLESS',

      // IMPORTANT: default safe. StartGame will override for ENDLESS.
      ruleset: 'CLASSIC_3PLUS',

      gameTime: 0,

      currentWorldId: 1,
      currentLevel: 1,
      dice: [],
      score: 0,
      lives: 3,

      gameOver: false,
      levelComplete: false,
      isVictoryPending: false,

      isPaused: false,

      showBriefing: false,
      briefingStep: 0,

      selectedDieId: null,
      combo: 0,

      lastSpawnTime: 0,
      isPlaying: false,

      nextSpawnPos: { x: 0, z: 0 },
      nextSpawnValue: 1,
      nextSpawnIsJolly: false,
      nextSpawnIsStone: false,
      nextSpawnIsFrozen: false,

      scorePopups: [],

      isFrozen: false,
      freezeEndTime: 0,
      freezeCooldownEnd: 0,

      coins: 0,
      coinsEarnedInLevel: 0,
      playerLevel: 1,
      playerXp: 0,

      showLevelUpModal: false,
      levelUpRewardCoins: 0,
      xpGainedInSession: 0,

      worlds: INITIAL_WORLDS,

      diceClearedCount: 0,
      matchedValues: new Set<number>(),
      livesLostInLevel: false,
      starsEarned: 0,

      tutorialActive: false,
      tutorialStep: 'NONE',
      tutorialMessage: null,
      tutorialIgnoreFailures: false,

      isInputLocked: false,

      showSpawnWarning: false,

      openChapterSelect: () => set({ screen: 'CHAPTER_SELECT' }),

      closeBriefing: () => {
        const { currentWorldId, currentLevel } = get();
        let tutorialActive = false;
        let tutorialMessage: string | null = null;
        let tutorialStep: any = 'NONE';

        if (currentWorldId === 1 && currentLevel === 2) {
          tutorialActive = true;
          tutorialMessage = 'Dice fall from the sky!';
          tutorialStep = 'W1L2_1';
        } else if (currentWorldId === 2 && currentLevel === 1) {
          tutorialActive = true;
          tutorialMessage = 'RAINBOW DICE: Matches with EVERYTHING!';
          tutorialStep = 'W2L1_1';
        }

        set({ showBriefing: false, isPlaying: true, tutorialActive, tutorialMessage, tutorialStep });
      },

      advanceBriefingStep: () => set(s => ({ briefingStep: s.briefingStep + 1 })),

      cancelBriefing: () => {
        const { gameMode } = get();
        set({ screen: gameMode === 'CAMPAIGN' ? 'CHAPTER_SELECT' : 'MENU', showBriefing: false, isPlaying: false });
      },

      exitToMenu: () => set({ screen: 'MENU', isPaused: false, isPlaying: false }),

      togglePause: () => set(s => ({ isPaused: !s.isPaused })),
      resumeGame: () => set({ isPaused: false }),

      dismissLevelUp: () => set({ showLevelUpModal: false }),

      removeScorePopup: (id) => set(s => ({ scorePopups: s.scorePopups.filter(p => p.id !== id) })),

      dismissTutorialMessage: () => {
        const { tutorialStep, recordLevelProgress, currentWorldId, currentLevel, score } = get();

        if (tutorialStep === 'WELCOME') {
          set({ tutorialMessage: null, tutorialStep: 'PLAYING', tutorialIgnoreFailures: true });
          setTimeout(() => set({ tutorialIgnoreFailures: false }), 1000);
          return;
        }

        if (tutorialStep === 'VICTORY_WAIT') {
          recordLevelProgress(currentWorldId, currentLevel, 3, score);
          get().startGame('CAMPAIGN', 1, 2);
          return;
        }

        if (tutorialStep === 'W1L2_1') {
          set({ tutorialMessage: "Don't stack dice!", tutorialStep: 'W1L2_2' });
          return;
        }

        if (tutorialStep === 'W1L2_2' || tutorialStep === 'W2L1_1') {
          set({ tutorialMessage: null, tutorialStep: 'NONE', tutorialActive: false });
        }
      },

      recordLevelProgress: (worldId, levelId, stars, score) => {
        set(state => {
          const worldIndex = state.worlds.findIndex(w => w.id === worldId);
          if (worldIndex === -1) return { levelComplete: true } as any;

          const newWorlds = [...state.worlds];
          const world = { ...newWorlds[worldIndex] };
          const levels = [...world.levels];
          const levelIndex = levels.findIndex(l => l.id === levelId);

          if (levelIndex !== -1) {
            const level = { ...levels[levelIndex] };
            if (score > level.bestScore) level.bestScore = score;
            if (stars > level.stars) level.stars = stars;
            level.rank = calculateRank(level.stars);
            levels[levelIndex] = level;

            if (levelIndex + 1 < levels.length) {
              levels[levelIndex + 1] = { ...levels[levelIndex + 1], unlocked: true };
            }
          }

          world.levels = levels;
          newWorlds[worldIndex] = world;

          return { worlds: newWorlds, levelComplete: true };
        });
      },

      startGame: (mode, worldId = 1, levelId = 1) => {
        const isTutorial = mode === 'CAMPAIGN' && worldId === 1 && levelId === 1;
        const isWorld2Level1 = mode === 'CAMPAIGN' && worldId === 2 && levelId === 1;

        const initialGameTime = 0;

        const commonReset = {
          score: 0,
          lives: 3,
          gameOver: false,
          levelComplete: false,
          isVictoryPending: false,
          isPaused: false,
          combo: 0,
          scorePopups: [],
          diceClearedCount: 0,
          matchedValues: new Set<number>(),
          livesLostInLevel: false,
          starsEarned: 0,
          coinsEarnedInLevel: 0,
          xpGainedInSession: 0,
          isFrozen: false,
          freezeEndTime: 0,
          freezeCooldownEnd: 0,
          showSpawnWarning: false,
          briefingStep: 0,
          selectedDieId: null,
          isInputLocked: false,
          tutorialIgnoreFailures: false,
          gameTime: initialGameTime
        };

        // ✅ ruleset selection:
        // Endless = new rules; Campaign = keep classic for now.
        const ruleset = mode === 'ENDLESS' ? 'VALUE_REQUIRED' : 'CLASSIC_3PLUS';

        if (isTutorial) {
          set({
            screen: 'GAME',
            gameMode: mode,
            ruleset,
            currentWorldId: worldId,
            currentLevel: levelId,
            dice: setupTutorialLevel(initialGameTime),
            ...commonReset,
            showBriefing: false,
            isPlaying: true,
            tutorialActive: true,
            tutorialStep: 'WELCOME',
            tutorialMessage: 'Tap the isolated die to move and match!',
            lastSpawnTime: initialGameTime
          });
          return;
        }

        if (isWorld2Level1) {
          set({
            screen: 'GAME',
            gameMode: mode,
            ruleset,
            currentWorldId: worldId,
            currentLevel: levelId,
            dice: setupWorld2Level1(initialGameTime),
            ...commonReset,
            showBriefing: true,
            isPlaying: false,
            nextSpawnPos: { x: 5, z: 2 },
            nextSpawnIsJolly: true,
            lastSpawnTime: initialGameTime
          });
          return;
        }

        const nextType = calculateNextSpawnType(mode, worldId, levelId);
        const isHardcore = mode === 'ENDLESS' || (mode === 'CAMPAIGN' && levelId > 1);
        const pos = isHardcore ? findEndlessSpawnPos([]) : findSafeSpawnPos([]);

        let startSpawnTime = initialGameTime;
        if (mode === 'CAMPAIGN' && levelId === 2 && worldId === 1) {
          startSpawnTime = initialGameTime - (SPAWN_INTERVAL - 1900);
        }

        set({
          screen: 'GAME',
          gameMode: mode,
          ruleset,
          currentWorldId: worldId,
          currentLevel: levelId,
          dice: [],
          ...commonReset,
          showBriefing: mode === 'CAMPAIGN',
          isPlaying: mode === 'ENDLESS',
          nextSpawnPos: pos,
          nextSpawnIsJolly: nextType.isJolly,
          nextSpawnIsStone: nextType.isStone,
          nextSpawnIsFrozen: nextType.isFrozen,
          lastSpawnTime: startSpawnTime
        });
      },

      nextLevel: () => {
        const { currentWorldId, currentLevel, worlds } = get();
        const nextLevelId = currentLevel + 1;
        const world = worlds.find(w => w.id === currentWorldId);
        if (world && world.levels.find(l => l.id === nextLevelId)) {
          get().startGame('CAMPAIGN', currentWorldId, nextLevelId);
        } else {
          set({ screen: 'CHAPTER_SELECT' });
        }
      },

      activateFreeze: () => {
        const { isFrozen, freezeCooldownEnd, coins, gameTime } = get();
        if (isFrozen) return;

        const isReady = gameTime >= freezeCooldownEnd;

        if (isReady) {
          set({
            isFrozen: true,
            freezeEndTime: gameTime + FREEZE_DURATION,
            freezeCooldownEnd: gameTime + FREEZE_COOLDOWN,
            lastSpawnTime: gameTime
          });
          return;
        }

        if (coins >= FREEZE_COST) {
          set(s => ({
            coins: s.coins - FREEZE_COST,
            isFrozen: true,
            freezeEndTime: gameTime + FREEZE_DURATION,
            freezeCooldownEnd: gameTime + FREEZE_COOLDOWN,
            lastSpawnTime: gameTime
          }));
        }
      },

      spawnDie: () => {
        const { dice, nextSpawnPos, nextSpawnValue, nextSpawnIsJolly, nextSpawnIsStone, nextSpawnIsFrozen, lives, selectedDieId, gameMode, currentLevel, currentWorldId, gameTime } = get();

        const { x, z } = nextSpawnPos;
        const stack = dice.filter(d => d.gridPos.x === x && d.gridPos.z === z && d.status !== 'clearing');
        const isPlayerOccupying = dice.some(d => d.id === selectedDieId && d.gridPos.x === x && d.gridPos.z === z);
        const isOccupied = stack.length > 0;
        const isStackFull = stack.length >= MAX_STACK_HEIGHT;

        const isHardcoreRule = gameMode === 'ENDLESS' || (gameMode === 'CAMPAIGN' && currentLevel > 1);
        const willCrash = isPlayerOccupying || (isHardcoreRule ? isOccupied : isStackFull);

        const spawnFrozen = nextSpawnIsFrozen;
        const spawnStone = nextSpawnIsStone;

        if (willCrash) {
          const newLives = lives - 1;
          const dummyDie = createDieFromPrecalculated(x, z, nextSpawnValue, nextSpawnIsJolly, spawnStone, gameTime, true, spawnFrozen);
          dummyDie.targetY = stack.length > 0 ? Math.max(...stack.map(d => d.targetY)) + 1 : 1;

          if (newLives <= 0) {
            set({ lives: 0, dice: [...dice, dummyDie], livesLostInLevel: true, lastSpawnTime: gameTime });
            setTimeout(() => {
              set({ gameOver: true, isPlaying: false });
              audioService.playGameOver();
            }, 2000);
          } else {
            set({ lives: newLives, lastSpawnTime: gameTime, dice: [...dice, dummyDie], livesLostInLevel: true, showSpawnWarning: false });
          }
        } else {
          const newDie = createDieFromPrecalculated(x, z, nextSpawnValue, nextSpawnIsJolly, spawnStone, gameTime, false, spawnFrozen);
          newDie.targetY = stack.length > 0 ? Math.max(...stack.map(d => d.targetY)) + 1 : 0;
          set(s => ({ dice: [...s.dice, newDie], lastSpawnTime: gameTime, showSpawnWarning: false }));
        }

        const isHardcoreSpawn = gameMode === 'ENDLESS' || (gameMode === 'CAMPAIGN' && currentLevel > 1);
        const spawnStrategy = isHardcoreSpawn ? findEndlessSpawnPos : findSafeSpawnPos;
        const nextXz = spawnStrategy(get().dice);

        const nextType = calculateNextSpawnType(gameMode, currentWorldId, currentLevel);

        set({
          nextSpawnPos: nextXz,
          nextSpawnValue: getRandomInt(1, 6),
          nextSpawnIsJolly: nextType.isJolly,
          nextSpawnIsStone: nextType.isStone,
          nextSpawnIsFrozen: nextType.isFrozen
        });
      },

      updateGame: (delta) => {
        const state = get();
        const { isPaused, showBriefing, gameOver, levelComplete, screen, tutorialActive, lastSpawnTime, isFrozen, dice, gameTime, isInputLocked } = state;

        if (isPaused || showBriefing || gameOver || levelComplete || screen !== 'GAME') return;

        const dt = delta * 1000;
        const newGameTime = gameTime + dt;
        set({ gameTime: newGameTime });

        if (isFrozen && newGameTime > state.freezeEndTime) set({ isFrozen: false });

        const updatedFrozenDice = updateFrozenDice(dice, newGameTime);
        if (updatedFrozenDice !== dice) set({ dice: updatedFrozenDice });

        const currentDice = updatedFrozenDice !== dice ? updatedFrozenDice : dice;

        const isSpawnBlocked = tutorialActive || isFrozen || isInputLocked;
        if (!isSpawnBlocked) {
          const elapsed = newGameTime - lastSpawnTime;

          if (elapsed < 0) {
            set({ lastSpawnTime: newGameTime });
            return;
          }

          if (elapsed > SPAWN_INTERVAL) {
            state.spawnDie();
            return;
          }

          const remaining = SPAWN_INTERVAL - elapsed;
          const shouldWarn = remaining <= WARNING_WINDOW && remaining > 0;
          if (state.showSpawnWarning !== shouldWarn) set({ showSpawnWarning: shouldWarn });
        }

        let hasLanded = false;
        let hasCrashed = false;

        const activePopups = state.scorePopups.filter(p => newGameTime - p.startTime < 1500);
        if (activePopups.length !== state.scorePopups.length) set({ scorePopups: activePopups });

        let newDice = currentDice.map(d => {
          if (d.status === 'falling') {
            if (d.y > d.targetY) {
              d.y -= delta * 50;
              if (d.y < d.targetY) d.y = d.targetY;
            }
            if (d.y <= d.targetY) {
              d.y = d.targetY;
              if (d.isDummy) {
                d.status = 'clearing';
                d.clearingStartTime = newGameTime;
                hasCrashed = true;
              } else {
                d.status = 'idle';
                hasLanded = true;
              }
            }
          }
          return { ...d };
        });

        // Cleanup cleared dice
        const diceToRemoveIds = new Set<string>();
        newDice = newDice.map(d => {
          if (d.status === 'clearing' && d.clearingStartTime) {
            if (newGameTime - d.clearingStartTime > CLEAR_DURATION) diceToRemoveIds.add(d.id);
          }
          return d;
        });

        if (diceToRemoveIds.size > 0) {
          newDice = newDice.filter(d => !diceToRemoveIds.has(d.id));

          // Gravity recalc
          const columns: Record<string, DieState[]> = {};
          newDice.forEach(d => {
            const key = `${d.gridPos.x},${d.gridPos.z}`;
            (columns[key] ||= []).push(d);
          });

          Object.values(columns).forEach(column => {
            column.sort((a, b) => a.targetY - b.targetY);
            column.forEach((d, index) => {
              if (d.targetY !== index) {
                d.targetY = index;
                d.status = 'falling';
              }
            });
          });

          set({ dice: newDice });
          return;
        }

        if (hasLanded) audioService.playLand();
        if (hasCrashed) audioService.playCrash();

        // MATCH LOGIC
        if (hasLanded) {
          const minGroupSize = state.ruleset === 'VALUE_REQUIRED' ? 2 : 3;
          const rawMatches = findMatches(newDice, minGroupSize);

          const matchesToProcess =
            state.ruleset === 'VALUE_REQUIRED'
              ? rawMatches.filter(m => {
                  const v = m.matchValue;
                  if (v <= 1) return false;         // 1: no solo-match (for now)
                  if (v === 6) return m.group.length >= 6; // 6: 6+
                  return m.group.length === v;      // 2..5: EXACT
                })
              : rawMatches;

          const clearingIds = new Set<string>();
          matchesToProcess.forEach(({ group }) => group.forEach(d => clearingIds.add(d.id)));

          // STONE crushing (adjacent same height)
          const matchedDice = newDice.filter(d => clearingIds.has(d.id));
          const stonesToDestroyIds = new Set<string>();

          if (matchedDice.length > 0) {
            const dirs: Array<[number, number]> = [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1]
            ];

            matchedDice.forEach(matchedDie => {
              dirs.forEach(([dx, dz]) => {
                const nx = matchedDie.gridPos.x + dx;
                const nz = matchedDie.gridPos.z + dz;

                const neighbor = newDice.find(d =>
                  d.gridPos.x === nx &&
                  d.gridPos.z === nz &&
                  d.targetY === matchedDie.targetY &&
                  d.isStone &&
                  !clearingIds.has(d.id)
                );

                if (neighbor) stonesToDestroyIds.add(neighbor.id);
              });
            });
          }

          stonesToDestroyIds.forEach(id => clearingIds.add(id));

          if (clearingIds.size > 0) {
            let totalAddedScore = 0;
            const newScorePopups = [...activePopups];
            let newlyClearedCount = 0;
            const newMatchedValues = new Set<number>();

            matchesToProcess.forEach(({ group, matchValue }) => {
              const score = group.length * matchValue * 100;
              totalAddedScore += score;
              newScorePopups.push({
                id: uuidv4(),
                x: group[0].gridPos.x,
                y: group[0].y + 1,
                z: group[0].gridPos.z,
                value: score,
                startTime: newGameTime
              });

              newlyClearedCount += group.length;
              newMatchedValues.add(matchValue);
            });

            stonesToDestroyIds.forEach(stoneId => {
              const stone = newDice.find(d => d.id === stoneId);
              if (!stone) return;
              const score = 50;
              totalAddedScore += score;
              newScorePopups.push({
                id: uuidv4(),
                x: stone.gridPos.x,
                y: stone.y + 1,
                z: stone.gridPos.z,
                value: score,
                startTime: newGameTime
              });
            });

            newDice = newDice.map(d =>
              clearingIds.has(d.id) ? { ...d, status: 'clearing', clearingStartTime: newGameTime } : d
            );

            set(s => {
              const currentCleared = s.diceClearedCount + newlyClearedCount;
              const currentMatchedValues = new Set([...s.matchedValues, ...newMatchedValues]);

              let isLevelWinPending = s.isVictoryPending;

              if (s.gameMode === 'CAMPAIGN' && !s.levelComplete && !s.isVictoryPending) {
                const { target } = getLevelTargets(s.currentWorldId, s.currentLevel);
                if (currentCleared >= target) isLevelWinPending = true;
              }

              return {
                score: s.score + totalAddedScore,
                dice: newDice,
                scorePopups: newScorePopups,
                diceClearedCount: currentCleared,
                matchedValues: currentMatchedValues,
                isVictoryPending: isLevelWinPending
              };
            });

            audioService.playMatch(0);
          } else {
            set({ dice: newDice });
          }
        } else {
          set({ dice: newDice });
        }

        // Victory commit (campaign)
        const currentState = get();
        if (currentState.isVictoryPending && !currentState.levelComplete) {
          const isStable = currentState.dice.every(d => d.status === 'idle');
          if (isStable) {
            set(s => {
              const stars = calculateStars(s.currentWorldId, s.currentLevel, s.livesLostInLevel, s.matchedValues.size);

              const newWorlds = [...s.worlds];
              const worldIndex = newWorlds.findIndex(w => w.id === s.currentWorldId);

              if (worldIndex !== -1) {
                const world = { ...newWorlds[worldIndex] };
                const levels = [...world.levels];
                const levelIndex = levels.findIndex(l => l.id === s.currentLevel);

                if (levelIndex !== -1) {
                  const level = { ...levels[levelIndex] };
                  if (s.score > level.bestScore) level.bestScore = s.score;
                  if (stars > level.stars) level.stars = stars;
                  level.rank = calculateRank(level.stars);
                  levels[levelIndex] = level;

                  if (levelIndex + 1 < levels.length) {
                    levels[levelIndex + 1] = { ...levels[levelIndex + 1], unlocked: true };
                  }
                }

                world.levels = levels;
                newWorlds[worldIndex] = world;
              }

              return { levelComplete: true, isVictoryPending: false, starsEarned: stars, worlds: newWorlds };
            });
          }
        }
      },

      selectDie: (id) => {
        const { dice, gameTime } = get();
        if (!id) {
          set({ selectedDieId: null });
          return;
        }
        const die = dice.find(d => d.id === id);
        if (die && canMoveDie(die, gameTime)) set({ selectedDieId: id });
      },

      attemptRotate: (id, screenDelta, cameraAngle) => {
        const { dice, gameTime } = get();
        const dieIndex = dice.findIndex(d => d.id === id);
        if (dieIndex === -1) return;
        const die = dice[dieIndex];
        if (!canMoveDie(die, gameTime)) return;

        const len = Math.sqrt(screenDelta.x * screenDelta.x + screenDelta.y * screenDelta.y);
        if (len === 0) return;

        const sx = screenDelta.x / len;
        const sy = screenDelta.y / len;

        const camSin = Math.sin(cameraAngle);
        const camCos = Math.cos(cameraAngle);
        const wx = sx * camCos - sy * camSin;
        const wz = sx * camSin + sy * camCos;

        let bestDir = '';
        let maxDot = -Infinity;

        const candidates = [
          { dir: 'right', vec: { x: 1, z: 0 } },
          { dir: 'left', vec: { x: -1, z: 0 } },
          { dir: 'down', vec: { x: 0, z: 1 } },
          { dir: 'up', vec: { x: 0, z: -1 } }
        ];

        for (const c of candidates) {
          const dot = wx * c.vec.x + wz * c.vec.z;
          if (dot > maxDot) {
            maxDot = dot;
            bestDir = c.dir;
          }
        }

        let dx = 0;
        let dz = 0;
        let rotAxis: 'x' | 'z' = 'x';
        let rotDir: 1 | -1 = 1;

        if (bestDir === 'up') {
          dz = -1;
          rotAxis = 'x';
          rotDir = -1;
        }
        if (bestDir === 'down') {
          dz = 1;
          rotAxis = 'x';
          rotDir = 1;
        }
        if (bestDir === 'left') {
          dx = -1;
          rotAxis = 'z';
          rotDir = 1;
        }
        if (bestDir === 'right') {
          dx = 1;
          rotAxis = 'z';
          rotDir = -1;
        }

        const nx = die.gridPos.x + dx;
        const nz = die.gridPos.z + dz;
        if (nx < 0 || nx >= GRID_ROWS || nz < 0 || nz >= GRID_COLS) return;

        const newFaces = rotateFaces(die.faces, rotAxis, rotDir);
        const newRot = calculateWorldRotation(die.rotation, rotAxis, rotDir);

        const updatedDice = [...dice];
        updatedDice[dieIndex] = {
          ...die,
          gridPos: { x: nx, z: nz },
          faces: newFaces,
          value: die.isStone ? -1 : die.isJolly ? 0 : newFaces.top,
          rotation: newRot,
          targetY: 0,
          status: 'falling',
          y: Math.max(die.y, 0)
        };

        set({ dice: updatedDice });
        audioService.playRoll();
      },

      moveSelectedDieTo: (targetX, targetZ) => {
        const { dice, selectedDieId, isPaused, gameOver, gameTime } = get();
        if (isPaused || gameOver) return;

        const dieIndex = dice.findIndex(d => d.id === selectedDieId);
        if (dieIndex === -1) return;
        const die = dice[dieIndex];

        if (die.status !== 'idle') return;
        if (!canMoveDie(die, gameTime)) return;

        const dx = targetX - die.gridPos.x;
        const dz = targetZ - die.gridPos.z;

        let rotAxis: 'x' | 'z' = 'x';
        let rotDir: 1 | -1 = 1;

        if (dx === 1) {
          rotAxis = 'z';
          rotDir = -1;
        } else if (dx === -1) {
          rotAxis = 'z';
          rotDir = 1;
        } else if (dz === 1) {
          rotAxis = 'x';
          rotDir = 1;
        } else if (dz === -1) {
          rotAxis = 'x';
          rotDir = -1;
        }

        const newFaces = rotateFaces(die.faces, rotAxis, rotDir);
        const newRot = calculateWorldRotation(die.rotation, rotAxis, rotDir);

        const updatedDice = [...dice];
        updatedDice[dieIndex] = {
          ...die,
          gridPos: { x: targetX, z: targetZ },
          faces: newFaces,
          value: die.isStone ? -1 : die.isJolly ? 0 : newFaces.top,
          rotation: newRot,
          targetY: 0,
          status: 'falling',
          y: Math.max(die.y, 0)
        };

        set({ dice: updatedDice });
        audioService.playRoll();
      },

      getValidMoves: () => calculateValidMoves(get().dice, get().selectedDieId, get().gameTime),

      restart: () => {
        const { gameMode, currentWorldId, currentLevel } = get();
        if (gameMode === 'CAMPAIGN') get().startGame('CAMPAIGN', currentWorldId, currentLevel);
        else get().startGame('ENDLESS');
      }
    }),
    {
      name: 'devil-dice-campaign-save',
      partialize: (state) => ({ worlds: state.worlds, coins: state.coins, playerLevel: state.playerLevel, playerXp: state.playerXp })
    }
  )
);
