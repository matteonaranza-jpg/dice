
import { DieState, GRID_ROWS, GRID_COLS, RuleSet } from '../types';
import { rotateFaces, calculateWorldRotation } from './diceUtils';

// --- PURE HELPER TYPES ---
interface MoveOutcome {
    x: number;
    z: number;
    targetY: number;
    willMatch: boolean;
    futureValue: number;
    isJolly: boolean;
    futureFaces: DieState['faces'];
    futureRotation: DieState['rotation'];
}

/**
 * Checks for matches in a specific state of dice.
 * Returns an array of groups (arrays of dice) that matched.
 * 
 * ALGORITHM EXPLANATION:
 * 1. Iterates through values 1-6.
 * 2. Uses BFS to find connected components of the same value (or Jolly).
 * 3. Jolly dice (Rainbow) act as wildcards:
 *    - They are valid candidates for ANY value group.
 *    - However, they are only "consumed" (added to matchedIds) if they contribute 
 *      to a valid group of size >= 3.
 * 4. We use `visitedForValue` to prevent infinite loops within a single value search.
 * 5. We use `matchedIds` to ensure a die is not counted in multiple separate matches in the same frame.
 * 
 * MATCHING RULE:
 * Matching is TYPE-AGNOSTIC regarding input state.
 * Whether a die is STANDARD or FROZEN does not matter for matching validity.
 * Only 'value', 'position', and 'status=idle' are considered.
 * Stone dice remain excluded as they do not form matches themselves.
 */
export const findMatches = (
    dice: DieState[],
    minGroupSize: number = 3
): { group: DieState[], matchValue: number }[] => {
    // Filter includes FROZEN dice because they can participate in matches (even if immovable).
    const idleDice = dice.filter(d => d.status === 'idle' && !d.isDummy && !d.isStone);
    const matches: { group: DieState[], matchValue: number }[] = [];
    const matchedIds = new Set<string>(); // Dice IDs that have been successfully matched in this frame

    // Map dice by coordinates for O(1) lookup
    const gridMap = new Map<string, DieState>();
    idleDice.forEach(d => {
        gridMap.set(`${d.gridPos.x},${d.gridPos.z},${d.y}`, d);
    });

    // Iterate through all possible face values (1 to 6) to find groups of that value
    for (let v = 1; v <= 6; v++) {
        const visitedForValue = new Set<string>(); // IDs visited specifically during the search for value 'v'

        for (const die of idleDice) {
            // 1. If this die is already part of a CONFIRMED match (e.g. matched as a 4, now we are checking 5), skip it.
            if (matchedIds.has(die.id)) continue;

            // 2. If we already checked this die FOR THIS SPECIFIC VALUE 'v' (e.g. part of a group < 3), skip to avoid loops.
            if (visitedForValue.has(die.id)) continue;

            // 3. Compatibility Check: A die can start a group of 'v' ONLY IF it is 'v' OR it is a Jolly.
            if (die.value !== v && !die.isJolly) continue;

            const group: DieState[] = [];
            const queue: DieState[] = [die];
            
            visitedForValue.add(die.id);
            group.push(die);

            while (queue.length > 0) {
                const current = queue.shift()!;
                
                const neighborsCoords = [
                    { x: current.gridPos.x + 1, z: current.gridPos.z },
                    { x: current.gridPos.x - 1, z: current.gridPos.z },
                    { x: current.gridPos.x, z: current.gridPos.z + 1 },
                    { x: current.gridPos.x, z: current.gridPos.z - 1 }
                ];

                for (const coord of neighborsCoords) {
                    // Check neighbors at same height
                    const key = `${coord.x},${coord.z},${current.targetY}`;
                    const neighbor = gridMap.get(key);

                    if (neighbor) {
                        // Skip if neighbor is already consumed globally or visited locally
                        if (matchedIds.has(neighbor.id)) continue;
                        if (visitedForValue.has(neighbor.id)) continue;
                        if (neighbor.isStone) continue;
                        
                        // NOTE: No check for isFrozen here. 
                        // Frozen dice are valid neighbors for matching purposes.

                        // MATCH LOGIC: Neighbor matches if it equals target 'v' OR is Jolly
                        if (neighbor.value === v || neighbor.isJolly) {
                            visitedForValue.add(neighbor.id);
                            group.push(neighbor);
                            queue.push(neighbor);
                        }
                    }
                }
            }

            // Only if we found a valid group do we mark these dice as "Matched" globally
            if (group.length >= minGroupSize) {
                matches.push({ group, matchValue: v });
                group.forEach(d => matchedIds.add(d.id));
            }
        }
    }
    return matches;
};

/**
 * Central Guard for Die Interaction.
 * Determines if a die can be selected, moved, or rotated based on its type and current game time.
 */
export const canMoveDie = (die: DieState, gameTime: number): boolean => {
    // Basic Physics Invariant: Only idle dice can be interacted with
    if (die.status !== 'idle') return false;

    // Type Invariant: Stones and Dummies are immutable
    if (die.isStone || die.isDummy) return false;

    // FROZEN Logic:
    // If the die is frozen AND the current game time is before the freeze expiration,
    // it is locked.
    if (die.isFrozen && die.freezeEndTime && gameTime < die.freezeEndTime) {
        return false;
    }

    return true;
};

/**
 * Calculates all valid moves for a specific die based on grid boundaries and occupancy.
 */
export const calculateValidMoves = (dice: DieState[], dieId: string | null, gameTime: number): { x: number, z: number }[] => {
    if (!dieId) return [];
    
    const die = dice.find(d => d.id === dieId);
    
    // Use the central guard to validate if the source die can move at all
    if (!die || !canMoveDie(die, gameTime)) return [];

    const moves: {x: number, z: number}[] = [];
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    for (const [dx, dz] of dirs) {
        const nx = die.gridPos.x + dx;
        const nz = die.gridPos.z + dz;

        if (nx < 0 || nx >= GRID_ROWS || nz < 0 || nz >= GRID_COLS) continue;

        const isOccupied = dice.some(d => d.gridPos.x === nx && d.gridPos.z === nz && d.status !== 'clearing');
        
        if (!isOccupied) {
            moves.push({ x: nx, z: nz });
        }
    }
    return moves;
};

/**
 * Predicts the full outcome of moving a die to a target position.
 * Includes: Rotation calculation, Landing Height, Future Value, Match Prediction.
 */
export const predictMoveOutcome = (
    allDice: DieState[], 
    movingDieId: string, 
    targetX: number, 
    targetZ: number,
    ruleset: RuleSet
): MoveOutcome | null => {
    const die = allDice.find(d => d.id === movingDieId);
    if (!die) return null;

    // 1. Calculate Rotation & Value
    const dx = targetX - die.gridPos.x;
    const dz = targetZ - die.gridPos.z;
    
    let rotAxis: 'x' | 'z' = 'x';
    let rotDir: 1 | -1 = 1;
    if (dx === 1) { rotAxis = 'z'; rotDir = -1; } 
    if (dx === -1) { rotAxis = 'z'; rotDir = 1; } 
    if (dz === 1) { rotAxis = 'x'; rotDir = 1; } 
    if (dz === -1) { rotAxis = 'x'; rotDir = -1; } 

    const futureFaces = rotateFaces(die.faces, rotAxis, rotDir);
    const futureRotation = calculateWorldRotation(die.rotation, rotAxis, rotDir);
    const futureIsJolly = !!die.isJolly;
    const futureValue = die.isStone ? -1 : (futureIsJolly ? 0 : futureFaces.top);

    // 2. Determine Target Height (Stack Logic)
    const stackAtTarget = allDice.filter(d => 
        d.gridPos.x === targetX && 
        d.gridPos.z === targetZ && 
        d.status !== 'clearing' &&
        d.id !== movingDieId
    );
    const targetY = stackAtTarget.length;

    // 3. Predict Match
    let willMatch = false;
    if (!die.isStone) {
        willMatch = internalPredictMatch(
            allDice,
            movingDieId,
            targetX,
            targetZ,
            futureValue,
            futureIsJolly,
            targetY,
            ruleset
        );
    }

    return {
        x: targetX,
        z: targetZ,
        targetY,
        willMatch,
        futureValue,
        isJolly: futureIsJolly,
        futureFaces,
        futureRotation
    };
};

/**
 * Internal helper for match prediction
 */
const internalPredictMatch = (
    allDice: DieState[], 
    movingDieId: string, 
    targetX: number, 
    targetZ: number, 
    futureValue: number, 
    futureIsJolly: boolean,
    targetY: number,
    ruleset: RuleSet
): boolean => {
    // Create a virtual representation of the moved die
    const virtualDie = {
        id: 'virtual_prediction',
        gridPos: { x: targetX, z: targetZ },
        targetY: targetY,
        y: targetY,
        value: futureValue,
        isJolly: futureIsJolly,
        status: 'idle',
        isStone: false,
        isDummy: false
    } as DieState;

    // Prepare simulation set
    // Remove isFrozen exclusion: Frozen dice are valid match partners in prediction too.
    const simulationDice = allDice
        .filter(d => d.id !== movingDieId && d.status !== 'clearing' && !d.isStone)
        .concat(virtualDie);

    // If Jolly, check if it forms a group for ANY number 1-6.
    // If specific number, check only that number.
    const valuesToCheck = futureIsJolly ? [1, 2, 3, 4, 5, 6] : [futureValue];

    for (const v of valuesToCheck) {
        const groupSize = getConnectedComponentSize(simulationDice, virtualDie, v);
        if (ruleset === 'VALUE_REQUIRED') {
            if (v <= 1) continue;
            if (v === 6 && groupSize >= 6) return true;
            if (v >= 2 && v <= 5 && groupSize === v) return true;
        } else if (groupSize >= 3) {
            return true;
        }
    }

    return false;
};

// BFS Helper for prediction
const getConnectedComponentSize = (dice: DieState[], startNode: DieState, matchValue: number): number => {
    const gridMap = new Map<string, DieState>();
    dice.forEach(d => {
        // Horizontal matches only at same height
        if (d.targetY === startNode.targetY) {
            gridMap.set(`${d.gridPos.x},${d.gridPos.z}`, d);
        }
    });

    const visited = new Set<string>();
    const queue = [startNode];
    visited.add(`${startNode.gridPos.x},${startNode.gridPos.z}`);
    let count = 0;

    while(queue.length > 0) {
        const current = queue.shift()!;
        count++;

        const neighbors = [
            { x: current.gridPos.x + 1, z: current.gridPos.z },
            { x: current.gridPos.x - 1, z: current.gridPos.z },
            { x: current.gridPos.x, z: current.gridPos.z + 1 },
            { x: current.gridPos.x, z: current.gridPos.z - 1 }
        ];

        for (const nCoord of neighbors) {
            const key = `${nCoord.x},${nCoord.z}`;
            if (!visited.has(key)) {
                const neighbor = gridMap.get(key);
                if (neighbor) {
                    if (neighbor.value === matchValue || neighbor.isJolly) {
                        visited.add(key);
                        queue.push(neighbor);
                    }
                }
            }
        }
    }
    return count;
};

/**
 * Handles the state transition of FROZEN dice based on deterministic gameTime.
 * Pure function: returns a new dice array if changes occurred, otherwise returns original.
 * 
 * Logic:
 * - If gameTime >= freezeEndTime: Die becomes STANDARD (isFrozen = false).
 * - Thaw phase is implicitly handled by the presence of `thawTime` for UI,
 *   but functionally the die remains frozen until `freezeEndTime`.
 */
export const updateFrozenDice = (dice: DieState[], gameTime: number): DieState[] => {
    let hasChanged = false;
    
    const newDice = dice.map(die => {
        if (!die.isFrozen) return die;

        // "Se gameTime >= freezeEndTime -> il dado diventa completamente normale"
        // We revert the die to a standard state by removing frozen flags.
        if (die.freezeEndTime && gameTime >= die.freezeEndTime) {
            hasChanged = true;
            // Destructure to remove frozen properties
            const { isFrozen, freezeEndTime, thawTime, ...rest } = die;
            return {
                ...rest,
                isFrozen: false
            } as DieState;
        }

        return die;
    });

    return hasChanged ? newDice : dice;
};
