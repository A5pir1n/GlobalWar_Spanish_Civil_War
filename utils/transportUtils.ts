import { Unit, UnitType } from '../types';

export const TRANSPORT_CAPACITY = 2;

export interface DistributeResult {
    updatedTransports: Unit[];
    loadedUnitIds: string[];
}

// Rule: Max 2 units. 1 Heavy unit max per transport.
// Heavy Units (Non-Infantry): Artillery, Cavalry, etc.
// Requirement: "At least one unit MUST be Infantry".
// Valid: [Inf, Inf], [Inf, Other].
// Invalid: [Other, Other], [Other] (unless existing logic allows, but for batch loading we enforce pairs), [Inf, Other, Inf] (Size > 2).

export const autoDistributeCargo = (unitsToLoad: Unit[], transports: Unit[]): DistributeResult => {
    // 1. Separate units
    const infantry = unitsToLoad.filter(u => u.type === 'Infantry' || u.type === 'Militia');
    const others = unitsToLoad.filter(u => u.type !== 'Infantry' && u.type !== 'Militia'); // "Heavy" units

    const updatedTransports = transports.map(t => ({
        ...t,
        cargo: [...(t.cargo || [])] // shallow copy cargo
    }));
    const loadedIds: string[] = [];

    // Helper to get available space
    const getSpace = (t: Unit) => TRANSPORT_CAPACITY - (t.cargo?.length || 0);

    // 2. Strategy: Prioritize PAIRING (Heavy + Infantry)
    // We iterate through heavy units ('others') and try to find a transport that can take [Other + Inf].
    // This requires a transport with 2 empty slots.
    // (If a transport already has 1 Inf, we could add 1 Other, but let's stick to batch loading empty/available ones first).

    let infIndex = 0;
    let otherIndex = 0;

    // Pass 1: Pair Heavy + Infantry into Empty Transports (or Transports with 2 slots)
    for (const transport of updatedTransports) {
        if (otherIndex >= others.length) break; // No more heavy units

        if (getSpace(transport) >= 2) {
            // We have space for 2. Check if we have [Other, Inf] pair available.
            if (infIndex < infantry.length) {
                // Load Pair
                const heavy = others[otherIndex];
                const inf = infantry[infIndex];

                transport.cargo!.push(heavy.id);
                transport.cargo!.push(inf.id);
                loadedIds.push(heavy.id);
                loadedIds.push(inf.id);

                otherIndex++;
                infIndex++;
            }
        }
    }

    // Pass 2: Fill remaining slots with Infantry (Inf + Inf, or Single Inf)
    // We assume we can't load any more Heavy units because we prioritized them.
    // Any remaining Heavy units are effectively "stranded" if they couldn't be paired with an Infantry.
    // (Prompt says "At least one unit MUST be Infantry". So [Other, Other] is illegal. [Other] alone? "Valid: Inf+Inf, Inf+Art. Invalid: Tank+Tank". 
    // It doesn't explicitly say [Tank] alone is invalid, but usually transports carry effective forces. 
    // However, sticking to "At least one MUST be Infantry" implies if you load an Art, you MUST have an Inf. 
    // So [Art] alone is likely invalid or at least suboptimal. We will skip loading stranded heavy units).

    for (const transport of updatedTransports) {
        // While we have space and infantry
        while (getSpace(transport) > 0 && infIndex < infantry.length) {
            const inf = infantry[infIndex];
            transport.cargo!.push(inf.id);
            loadedIds.push(inf.id);
            infIndex++;
        }
    }

    // Note: Any units not loaded (remaining others who had no Inf pair, or excess Inf if no space) are left behind.

    return { updatedTransports, loadedUnitIds: loadedIds };
};

/**
 * Validates Amphibious Move (Combat Move)
 * Range: <= 3
 * Path: Water only, no Enemy Fleets
 * Target: Land
 */
export const validateAmphibiousMove = (
    startRegion: string,
    targetRegion: string,
    boardGraph: Record<string, string[]>,
    enemyFleetsRegions: string[],
    isTargetLand: boolean // Helper to avoid looking up region types here
): boolean => {
    if (!isTargetLand) return false;

    // BFS to find a path to a sea zone ADJACENT to targetLand
    // The transport ends its move AT SEA, next to the land.
    // So we need: path from startRegion -> ... -> endSeaRegion
    // Where endSeaRegion is neighbor of targetRegion.

    const neighbors = boardGraph[targetRegion] || [];
    const coastalSeaZones = neighbors.filter(n => n.startsWith('Sea'));

    // We need to reach ANY of these coastal zones within range.

    const queue: { region: string, dist: number }[] = [{ region: startRegion, dist: 0 }];
    const visited = new Set<string>([startRegion]);

    while (queue.length > 0) {
        const { region, dist } = queue.shift()!;

        // Check if this is a valid coastal destination
        if (coastalSeaZones.includes(region)) {
            // Found a valid drop-off point!
            return true;
        }

        if (dist >= 3) continue; // Max range 3

        const adj = boardGraph[region] || [];
        for (const n of adj) {
            if (!visited.has(n)) {
                // Must be Sea (Transports only move on sea)
                if (!n.startsWith('Sea')) continue;

                // Must not be blocked by Enemy Fleet
                // Exception: We can LEAVE a hostile zone? Usually yes.
                // We can ENTER hostile zone? "Cannot move through Sea Tiles containing Enemy Fleets".
                // Usually this means entering stops movement or is forbidden.
                // Assuming prohibited to ENTER.
                if (enemyFleetsRegions.includes(n)) continue;

                visited.add(n);
                queue.push({ region: n, dist: dist + 1 });
            }
        }
    }

    return false;
};
