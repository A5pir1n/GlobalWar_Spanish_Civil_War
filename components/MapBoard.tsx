import React, { useMemo, useState, useEffect } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { User, Crosshair, Shield, Swords, Plane, Rocket, Plus, Minus, X, Anchor, Ship, Waves, Mountain } from 'lucide-react';
import iberiaData from '../iberia_land_sea.json';
import { BattleArena } from './BattleArena';
import { ArmyComposition, UnitType, Unit, GameState, RecruitmentState } from '../types';
import { UNIT_STATS, INITIAL_ARMY } from '../constants';

import { autoDistributeCargo, validateAmphibiousMove } from '../utils/transportUtils';

// Undirected adjacency (neighbors) between blobs
const board_graph: Record<string, string[]> = {
    "Galicia_Leon": ["Portugal", "West_Andalucia", "Madrid", "Upper_Ebro", "Basque", "Sea_2", "Sea_3"],
    "Basque": ["Galicia_Leon", "Upper_Ebro", "Catalonia", "France", "Sea_3", "Sea_4"],
    "Upper_Ebro": ["Galicia_Leon", "Basque", "Catalonia", "Madrid", "France"],
    "Catalonia": ["Basque", "Upper_Ebro", "Madrid", "East_Andalucia", "France", "Sea_5"],
    "West_Andalucia": ["Portugal", "Galicia_Leon", "Madrid", "East_Andalucia", "Sea_0"],
    "East_Andalucia": ["West_Andalucia", "Madrid", "Catalonia", "Sea_1", "Sea_5"],
    "Madrid": ["Galicia_Leon", "Upper_Ebro", "Catalonia", "West_Andalucia", "East_Andalucia"],
    "Portugal": ["Galicia_Leon", "West_Andalucia", "Sea_0", "Sea_2"],
    "Balearic_Islands": ["Sea_5"],
    "Morocco": ["Sea_0", "Sea_1"],
    "France": ["Basque", "Upper_Ebro", "Catalonia", "Sea_4", "Sea_5"],
    // Sea tiles (placeholder adjacency)
    "Sea_0": ["Portugal", "Morocco", "West_Andalucia", "Sea_1", "Sea_2"],
    "Sea_1": ["Morocco", "East_Andalucia", "Sea_0", "Sea_5"],
    "Sea_2": ["Portugal", "Galicia_Leon", "Sea_0", "Sea_3"],
    "Sea_3": ["Galicia_Leon", "Basque", "Sea_4", "Sea_2"],
    "Sea_4": ["Basque", "France", "Sea_3"],
    "Sea_5": ["Catalonia", "East_Andalucia", "Balearic_Islands", "France", "Sea_1"],
};

const MOUNTAIN_REGIONS = ["Galicia_Leon", "Basque", "Catalonia", "East_Andalucia", "Madrid", "Upper_Ebro"];

interface Feature {
    type: string;
    properties: {
        board_state: string;
    };
    geometry: any;
}

interface FeatureCollection {
    type: string;
    features: Feature[];
}


// Since we imported Unit as ImportUnit (to avoid collision if we kept the name), 
// but wait, we need to update the Import in line 6 properly.

interface BattleRequest {
    region: string;
    attacker: ArmyComposition;
    defender: ArmyComposition;
}

const INITIAL_UNITS: Unit[] = [
    // Nationalist
    { id: 'n_gl_inf_1', type: 'Infantry', owner: 'nationalist', region: 'Galicia_Leon', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'n_gl_cav_1', type: 'Cavalry', owner: 'nationalist', region: 'Galicia_Leon', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'n_gl_art_1', type: 'Artillery', owner: 'nationalist', region: 'Galicia_Leon', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'n_gl_fig_1', type: 'Fighter', owner: 'nationalist', region: 'Galicia_Leon', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'n_wa_inf_1', type: 'Infantry', owner: 'nationalist', region: 'West_Andalucia', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'n_bi_mil_1', type: 'Militia', owner: 'nationalist', region: 'Balearic_Islands', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'n_sm_inf_1', type: 'Infantry', owner: 'nationalist', region: 'Morocco', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'n_sm_art_1', type: 'Artillery', owner: 'nationalist', region: 'Morocco', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'n_s0_hc_1', type: 'HeavyCruiser', owner: 'nationalist', region: 'Sea_0', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'n_s0_tr_1', type: 'Transport', owner: 'nationalist', region: 'Sea_0', status: 'idle', hasMoved: false, distanceTraveled: 0 },

    // Republican
    { id: 'r_md_inf_1', type: 'Infantry', owner: 'republican', region: 'Madrid', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'r_md_inf_2', type: 'Infantry', owner: 'republican', region: 'Madrid', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'r_md_fig_1', type: 'Fighter', owner: 'republican', region: 'Madrid', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'r_md_bom_1', type: 'Bomber', owner: 'republican', region: 'Madrid', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'r_ct_inf_1', type: 'Infantry', owner: 'republican', region: 'Catalonia', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'r_ea_mil_1', type: 'Militia', owner: 'republican', region: 'East_Andalucia', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'r_ea_inf_1', type: 'Infantry', owner: 'republican', region: 'East_Andalucia', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'r_bc_inf_1', type: 'Infantry', owner: 'republican', region: 'Basque', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'r_s5_des_1', type: 'Destroyer', owner: 'republican', region: 'Sea_5', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'r_s5_cs_1', type: 'CoastalSub', owner: 'republican', region: 'Sea_5', status: 'idle', hasMoved: false, distanceTraveled: 0 },
    { id: 'r_s5_hc_1', type: 'HeavyCruiser', owner: 'republican', region: 'Sea_5', status: 'idle', hasMoved: false, distanceTraveled: 0 },
];

interface MapBoardProps {
    gameState: GameState;
    onUpdateState: (newState: GameState) => void;
    playerRole: 'nationalist' | 'republican';
    onLeave: () => void; // Passed from GameSession
}

export const MapBoard: React.FC<MapBoardProps> = ({ gameState, onUpdateState, playerRole, onLeave }) => {
    const [selectedRegion, setSelectedRegion] = useState<string | null>(null);
    const [selectedUnitCounts, setSelectedUnitCounts] = useState<Record<string, number>>({});
    const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);
    const [reachableRegions, setReachableRegions] = useState<string[]>([]);

    // Destructure Game State
    const {
        units, regionOwners, winner, currentTurn, currentPhase, battleQueue,
        recruitmentState, placementQueue, startOfTurnOwners,
        capturedRegionsThisTurn, purchasedUnit, purchaseTab,
        retreatState, aircraftReturnState
    } = gameState;

    // Victory Logic
    const MAINLAND_SPAIN = ["Galicia_Leon", "West_Andalucia", "East_Andalucia", "Madrid", "Catalonia", "Basque", "Upper_Ebro"];

    const checkVictory = (currentOwners: Record<string, 'nationalist' | 'republican' | 'neutral'>) => {
        // Check if Nationalist owns all
        const allNationalist = MAINLAND_SPAIN.every(r => currentOwners[r] === 'nationalist');
        if (allNationalist) return 'nationalist';

        // Check if Republican owns all
        const allRepublican = MAINLAND_SPAIN.every(r => currentOwners[r] === 'republican');
        if (allRepublican) return 'republican';

        return null;
    };

    // Helper Wrappers to mimic setState behavior (optimistic updates via parent)
    const setUnits = (value: React.SetStateAction<Unit[]>) => {
        const newUnits = typeof value === 'function' ? value(units) : value;
        onUpdateState({ ...gameState, units: newUnits });
    };

    const setRegionOwners = (value: React.SetStateAction<Record<string, 'nationalist' | 'republican' | 'neutral'>>) => {
        const newOwners = typeof value === 'function' ? value(regionOwners) : value;
        // Check Victory on ownership change
        const newWinner = checkVictory(newOwners);
        onUpdateState({ ...gameState, regionOwners: newOwners, winner: newWinner });
    };

    const setCurrentTurn = (value: React.SetStateAction<'nationalist' | 'republican'>) => {
        const newTurn = typeof value === 'function' ? value(currentTurn) : value;
        onUpdateState({ ...gameState, currentTurn: newTurn });
    };

    const setCurrentPhase = (value: React.SetStateAction<number>) => {
        const newPhase = typeof value === 'function' ? value(currentPhase) : value;
        onUpdateState({ ...gameState, currentPhase: newPhase });
    };

    const setBattleQueue = (value: React.SetStateAction<BattleRequest[]>) => {
        const newQueue = typeof value === 'function' ? value(battleQueue) : value;
        onUpdateState({ ...gameState, battleQueue: newQueue });
    };

    // Recruitment Roll State (Phase 5)
    // (Imported from types.ts)
    const setRecruitmentState = (value: React.SetStateAction<RecruitmentState>) => {
        const newState = typeof value === 'function' ? value(recruitmentState) : value;
        onUpdateState({ ...gameState, recruitmentState: newState });
    };

    const setPlacementQueue = (value: React.SetStateAction<Record<string, number>>) => {
        const newQueue = typeof value === 'function' ? value(placementQueue) : value;
        onUpdateState({ ...gameState, placementQueue: newQueue });
    };

    const setStartOfTurnOwners = (value: React.SetStateAction<Record<string, 'nationalist' | 'republican' | 'neutral'>>) => {
        const newOwners = typeof value === 'function' ? value(startOfTurnOwners) : value;
        onUpdateState({ ...gameState, startOfTurnOwners: newOwners });
    };

    const setCapturedRegionsThisTurn = (value: React.SetStateAction<string[]>) => {
        const newRegions = typeof value === 'function' ? value(capturedRegionsThisTurn) : value;
        onUpdateState({ ...gameState, capturedRegionsThisTurn: newRegions });
    };

    const setPurchasedUnit = (value: React.SetStateAction<UnitType | 'Militia Upgrade' | null>) => {
        const newUnit = typeof value === 'function' ? value(purchasedUnit) : value;
        onUpdateState({ ...gameState, purchasedUnit: newUnit });
    };

    const setPurchaseTab = (value: React.SetStateAction<'land' | 'naval' | 'air'>) => {
        const newTab = typeof value === 'function' ? value(purchaseTab) : value;
        onUpdateState({ ...gameState, purchaseTab: newTab });
    };

    const setRetreatState = (value: React.SetStateAction<{ active: boolean; units: Unit[]; sourceRegion: string }>) => {
        const newState = typeof value === 'function' ? value(retreatState) : value;
        onUpdateState({ ...gameState, retreatState: newState });
    };

    const setAircraftReturnState = (value: React.SetStateAction<{ active: boolean; units: Unit[]; sourceRegion: string }>) => {
        const newState = typeof value === 'function' ? value(aircraftReturnState) : value;
        onUpdateState({ ...gameState, aircraftReturnState: newState });
    };

    // UI Helpers separate from Game State
    // Battle UI State (Local?) 
    // Wait, showing Battle UI depends on phase/queue.
    // Originally: const [showBattle, setShowBattle] = useState(false);
    // Keep local, but if another player triggers battle, we might need synced state "battleInProgress".
    // For now, derive from Phase 3 + Queue length?
    // If Queue > 0 and Phase 3, we should show battle?
    // Let's keep local "Has Seen Intro" or similar?
    // Actually, simple multiplayer often syncs "Show Battle".
    // Let's add 'showBattleIntro' and 'showBattle' to GameState for true sync?
    // User asked for "Simple online multiplayer... keep UI exactly the same".
    // If I keep 'showBattle' local, both players won't see the arena at same time unless they click.
    // Let's stick to local UI state for overlays (like clicking "Start Battle"), assuming flow drives it.
    const [showBattle, setShowBattle] = useState(false);
    const [showBattleIntro, setShowBattleIntro] = useState(false); // Can trigger on queue change

    // Effect to trigger Intro when queue changes/phase changes
    useEffect(() => {
        if (battleQueue.length > 0 && currentPhase === 3 && !showBattle) {
            // New Battle detected
            setShowBattleIntro(true);
        }
    }, [battleQueue, currentPhase, showBattle]); // Added showBattle to dependencies

    // Log is local for now or should sync? Let's keep local or derived.
    const [log, setLog] = useState<string[]>([]);

    const [selectedPlacementType, setSelectedPlacementType] = useState<UnitType | null>(null);


    const data: FeatureCollection = iberiaData as unknown as FeatureCollection;

    const { paths, projection, pathGenerator, centroids } = useMemo(() => {
        const width = 800;
        const height = 600;
        const projection = geoMercator();
        projection.fitSize([width, height], data as any);
        const pathGenerator = geoPath().projection(projection);
        const centroids: Record<string, [number, number]> = {};

        const paths = data.features.map((feature) => {
            const d = pathGenerator(feature as any);
            const centroid = pathGenerator.centroid(feature as any);
            centroids[feature.properties.board_state] = centroid;
            return { d, centroid, feature };
        });

        return { paths, projection, pathGenerator, centroids };
    }, [data]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setSelectedRegion(null);
                setSelectedUnitCounts({});
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    useEffect(() => {
        setSelectedUnitCounts({});
    }, [selectedRegion]);

    // Battle Intro Timer
    useEffect(() => {
        if (showBattleIntro && battleQueue.length > 0) {
            const timer = setTimeout(() => {
                setShowBattleIntro(false);
                setShowBattle(true);
            }, 2000); // 2 seconds to read the text
            return () => clearTimeout(timer);
        }
    }, [showBattleIntro, battleQueue]);

    // Calculate reachable regions
    useEffect(() => {
        if (retreatState.active) {
            // Retreat Logic: Valid neighbors that were owned at start of turn
            const neighbors = board_graph[retreatState.sourceRegion] || [];
            setReachableRegions(neighbors.filter(r => startOfTurnOwners[r] === currentTurn));
            return;
        }

        const totalSelected = (Object.values(selectedUnitCounts) as number[]).reduce((sum, count) => sum + count, 0);

        if (selectedRegion && totalSelected > 0) {
            // Check if we have friendly units in the region (critical for Neutral Sea zones)
            const hasFriendlyUnits = units.some(u => u.region === selectedRegion && u.owner === currentTurn && u.status === 'idle');

            if (regionOwners[selectedRegion] === currentTurn || (selectedRegion.startsWith('Sea') && hasFriendlyUnits)) {
                // Calculate reachable based on max move of selected units
                // For simplicity, we use the minimum move of selected units to determine common reachability
                // Or we can just show all reachable and validate on move.
                // Let's show reachable for the "slowest" unit selected, or just all neighbors for now and validate distance later?
                // Better: Calculate reachable set using BFS up to max move.

                // Find max move of selected units
                let maxMove = 0;
                Object.entries(selectedUnitCounts).forEach(([type, count]) => {
                    if (count > 0) {
                        const stats = UNIT_STATS[type as UnitType];
                        maxMove = Math.max(maxMove, stats.move);
                    }
                });

                // BFS to find all regions within maxMove
                const reachable = new Set<string>();
                const queue: { region: string, dist: number }[] = [{ region: selectedRegion, dist: 0 }];
                const visited = new Set<string>([selectedRegion]);

                while (queue.length > 0) {
                    const { region, dist } = queue.shift()!;
                    if (dist > 0) reachable.add(region); // Don't include self

                    if (dist < maxMove) {
                        const neighbors = board_graph[region] || [];
                        for (const neighbor of neighbors) {
                            if (!visited.has(neighbor)) {
                                visited.add(neighbor);
                                queue.push({ region: neighbor, dist: dist + 1 });
                            }
                        }
                    }
                }

                const allReachable = Array.from(reachable);

                if (currentPhase === 2) {
                    setReachableRegions(allReachable.filter(r => {
                        const owner = regionOwners[r];
                        // Land Attack: Enemy or Neutral (if allowed)
                        if (owner !== currentTurn && owner !== 'neutral') return true;

                        // Naval Attack: Neutral Sea with Enemy Units
                        if (r.startsWith('Sea')) {
                            const hasEnemy = units.some(u => u.region === r && u.owner !== currentTurn);
                            if (hasEnemy) return true;
                        }

                        return false;
                    }));
                } else if (currentPhase === 4) {
                    setReachableRegions(allReachable.filter(r => {
                        const owner = regionOwners[r];
                        // Land Move: Friendly
                        if (owner === currentTurn) return true;

                        // Naval Move: Friendly or Empty Sea
                        if (r.startsWith('Sea')) {
                            const hasEnemy = units.some(u => u.region === r && u.owner !== currentTurn);
                            if (!hasEnemy) return true;
                        }

                        return false;
                    }));
                } else {
                    setReachableRegions([]);
                }
            } else {
                setReachableRegions([]);
            }
        } else {
            setReachableRegions([]);
        }
    }, [selectedRegion, selectedUnitCounts, regionOwners, currentTurn, currentPhase, retreatState, startOfTurnOwners]);

    // Helper to check if a region is an enemy region being attacked by us
    const isAttackedEnemyRegion = (region: string) => {
        if (!region) return false;

        // Check standard land attack or naval attack
        // Naval attack: Target is sea, has enemy units, and we are attacking it
        const isSea = region.startsWith('Sea');

        // For land: owner check. For sea: owner is neutral usually.
        // But if we are attacking it, we have units there with status 'attacking'.
        return units.some(u => u.targetRegion === region && u.status === 'attacking' && u.owner === currentTurn);
    };

    // BFS to get distance between regions
    const getDistance = (start: string, end: string, canTraverse?: (region: string) => boolean): number => {
        if (start === end) return 0;
        const queue: { region: string, dist: number }[] = [{ region: start, dist: 0 }];
        const visited = new Set<string>([start]);

        while (queue.length > 0) {
            const { region, dist } = queue.shift()!;
            if (region === end) return dist;

            const neighbors = board_graph[region] || [];
            for (const neighbor of neighbors) {
                if (!visited.has(neighbor)) {
                    // Check traversal condition if provided
                    // Note: We always allow entering the 'end' region (target), 
                    // but we might restrict traversing *through* it if it wasn't the end.
                    // Actually, for distance to 'end', we need to be able to enter 'neighbor'.
                    // If 'neighbor' is 'end', we usually allow it (unless it's a blocked region itself?).
                    // For aircraft return, target must be friendly.
                    // For traversal, we check intermediate steps.

                    if (canTraverse && neighbor !== end && !canTraverse(neighbor)) {
                        continue;
                    }

                    visited.add(neighbor);
                    queue.push({ region: neighbor, dist: dist + 1 });
                }
            }
        }
        return Infinity;
    };



    const handleUnitSelectionChange = (type: UnitType, delta: number) => {
        if (retreatState.active) {
            // Logic for selecting units to retreat from the pool
            const availableInPool = retreatState.units.filter(u => u.type === type).length;

            setSelectedUnitCounts((prev) => {
                const currentCount = prev[type] || 0;
                const newCount = currentCount + delta;
                if (newCount < 0) return prev;
                if (newCount > availableInPool) return prev;
                return { ...prev, [type]: newCount };
            });
            return;
        }

        if (aircraftReturnState.active) {
            // Logic for selecting units to land from the pool
            const availableInPool = aircraftReturnState.units.filter(u => u.type === type).length;

            setSelectedUnitCounts((prev) => {
                const currentCount = prev[type] || 0;
                const newCount = currentCount + delta;
                if (newCount < 0) return prev;
                if (newCount > availableInPool) return prev;
                return { ...prev, [type]: newCount };
            });
            return;
        }

        if (!selectedRegion) return;

        // Logic for owned regions OR neutral regions with friendly units (selecting to move)
        // Check if we have any friendly units in this region (critical for Neutral Sea zones)
        const hasFriendlyUnits = units.some(u => u.region === selectedRegion && u.owner === currentTurn && u.status === 'idle');

        if (regionOwners[selectedRegion] === currentTurn || (selectedRegion.startsWith('Sea') && hasFriendlyUnits)) {
            // Count available idle units in this region
            const availableUnits = units.filter(u => {
                const isSea = selectedRegion.startsWith('Sea');
                return u.region === selectedRegion &&
                    u.type === type &&
                    // In Sea, allow selecting 'loaded' units for unloading
                    (u.status === 'idle' || (isSea && u.status === 'loaded')) &&
                    // Allow HasMoved if it's a loaded unit we want to unload?
                    // User said: "even if the transport has moved, the land units can still be unloaded."
                    // So we ignore hasMoved for Loaded units in Sea.
                    (!u.hasMoved || (isSea && u.status === 'loaded'));
            }).length;

            setSelectedUnitCounts((prev) => {
                const currentCount = prev[type] || 0;
                const newCount = currentCount + delta;
                if (newCount < 0) return prev;
                if (newCount > availableUnits) return prev;
                return { ...prev, [type]: newCount };
            });
        }
        // Logic for enemy regions (selecting to cancel attack)
        else if (currentPhase === 2 && isAttackedEnemyRegion(selectedRegion)) {
            // Count attacking units targeting this region
            const attackingUnits = units.filter(u =>
                u.targetRegion === selectedRegion &&
                u.type === type &&
                u.status === 'attacking' &&
                u.owner === currentTurn
            ).length;

            setSelectedUnitCounts((prev) => {
                const currentCount = prev[type] || 0;
                const newCount = currentCount + delta;
                if (newCount < 0) return prev;
                if (newCount > attackingUnits) return prev;
                return { ...prev, [type]: newCount };
            });
        }
    };

    const handleMoveUnits = (targetRegion: string) => {
        if (!selectedRegion) return;

        // Validation: Cannot move to own region
        if (selectedRegion === targetRegion) {
            // Feature: Load Transports if right-clicking SAME region? (logic omitted for brevity, handled elsewhere or irrelevant here)
            if (targetRegion.startsWith('Sea')) {
                const hasLandSelection = Object.entries(selectedUnitCounts).some(([type, count]) => {
                    return (count as number) > 0 && !['Destroyer', 'LightCruiser', 'HeavyCruiser', 'Battlecruiser', 'Battleship', 'CoastalSub', 'Submarine', 'Transport'].includes(type) && !['Fighter', 'Bomber'].includes(type);
                });
                if (hasLandSelection) {
                    handleTransportLoad(targetRegion);
                    return;
                }
            }
            return;
        }

        // Feature: Unload / Ferry
        // Logic: If Land Units are selected in a Sea Zone, and target is Land -> Unload.
        if (selectedRegion.startsWith('Sea') && !targetRegion.startsWith('Sea')) {
            const hasLandSelection = Object.entries(selectedUnitCounts).some(([type, count]) => {
                const isNaval = ['Destroyer', 'LightCruiser', 'HeavyCruiser', 'Battlecruiser', 'Battleship', 'CoastalSub', 'Submarine', 'Transport'].includes(type);
                const isAir = ['Fighter', 'Bomber'].includes(type);
                return (count as number) > 0 && !isNaval && !isAir;
            });

            if (hasLandSelection) {
                if (currentPhase === 4 && regionOwners[targetRegion] !== currentTurn) {
                    // In non-combat, must unload to friendly
                    // Unless we allow unloading to empty neutral? Rules say "Friendly".
                    // For now strictly enforce friendly.
                    return;
                }

                // Check adjacency
                const neighbors = board_graph[selectedRegion] || [];
                if (!neighbors.includes(targetRegion)) {
                    alert("Transports can only unload to adjacent land territories.");
                    return;
                }

                // Perform Unload
                setUnits((prev: Unit[]) => {
                    const nextUnits = [...prev];
                    // Find selected loaded units
                    Object.entries(selectedUnitCounts).forEach(([type, count]) => {
                        let toUnload = count as number;
                        if (toUnload <= 0) return;

                        for (let i = 0; i < nextUnits.length; i++) {
                            const u = nextUnits[i];
                            if (u.region === selectedRegion && u.type === type && u.status === 'loaded' && u.owner === currentTurn) {
                                // Unload it
                                nextUnits[i] = {
                                    ...u,
                                    status: 'idle',
                                    region: targetRegion,
                                    originRegion: undefined,
                                    hasMoved: true,
                                    distanceTraveled: 0
                                };

                                // Remove from Transport Cargo list
                                const transportIdx = nextUnits.findIndex(t => t.type === 'Transport' && t.cargo && t.cargo.includes(u.id));
                                if (transportIdx !== -1) {
                                    const t = nextUnits[transportIdx];
                                    nextUnits[transportIdx] = {
                                        ...t,
                                        cargo: (t.cargo || []).filter(c => c !== u.id)
                                    };
                                }

                                toUnload--;
                                if (toUnload === 0) break;
                            }
                        }
                    });
                    return nextUnits;
                });

                setSelectedUnitCounts({});
                return; // Stop standard movement
            }
        }

        // Logic for Amphibious Assault (Combat Move - Phase 2) OR Ferrying (Non-Combat Move - Phase 4)
        // Check if we have selected LOADED transports and target is valid Land
        const transportSelection = selectedUnitCounts['Transport'] || 0;

        // Phase 2: Combat Move (Enemy Land). Phase 4: Non-Combat Move (Friendly/Neutral Land).
        // (Neutral land moving is usually restricted unless claiming? Logic handled by validateAmphibiousMove pathing mostly).

        if ((currentPhase === 2 || currentPhase === 4) && transportSelection > 0 && !targetRegion.startsWith('Sea')) {
            // Legacy / Move & Unload simultaneously logic?
            // Actually, if we just selected the transport and not the cargo, maybe we move the transport to the coast?
            // But standard Naval Move handles that if target is Sea.
            // If target is Land, Transport cannot move there. 
            // So this block handles "Amphibious Assault" where we select Transport + Cargo?
            // But my new block above handles Cargo unloading.
            // If we select Transport + Cargo targeting Land...
            // The Transport cannot go to Land. The Cargo can Unload.
            // The Transport should probably stay in Sea (or Move to adjacent Sea? No, destination is Land).
            // So Transport does nothing?
            // The code below was checking for "Amphibious Move" validation.
            // Let's keep it for Phase 2 validation if needed, but the Unload block should handle the actual unit update.

            // ... (Rest of existing logic, but simplified since Unload is handled)
            // Actually, validateAmphibiousMove is about pathing for transports to reach the coast?
            // If the transport is ALREADY at the coast (selectedRegion adjacent to targetRegion),
            // Unload block handles it.
            // If Transport is NOT adjacent, we need to MOVE then UNLOAD.
            // "Amphibious Assault from distance".
            // That requires complex "Move Transport to Sea X, then Unload to Land Y".
            // Currently my Unload logic requires Adjacency.
            // If user wants to move-then-unload in one click?
            // "ValidateAmphibiousMove" suggests that.

            // However, the User's current request is about "Unloading from ALREADY MOVED transport" (Ferrying basically).
            // Which implies adjacency.
            // So my new block covers the users direct request.

            // Existing logic checked `loadedTransports` (status=loaded) which was bugged anyway.
            // I'll leave the existing logic for now but the `return` in my new block will catch the Unload case handled by adjacency.
            // If it falls through, it enters this block.

            // Correction: The old block checked `status === 'loaded'`. Since that's wrong, the old block effectively NEVER ran for Transports.
            // So I can safely ignore it or let it fail.

            // Detect Amphibious Move / Ferrying
            const loadedTransports = units.filter(u =>
                u.region === selectedRegion &&
                u.type === 'Transport' &&
                u.status === 'loaded' &&
                u.owner === currentTurn
            );

            if (loadedTransports.length > 0) {
                // For Phase 4, target must be friendly (owned by currentTurn)
                if (currentPhase === 4 && regionOwners[targetRegion] !== currentTurn) {
                    return; // Can't ferry to enemy/neutral in non-combat phase (usually)
                }


                // Get Enemy Fleets locations for blocking (Same rule for Phase 2 and 4? Usually yes)
                const enemyFleets = units
                    .filter(u => u.owner !== currentTurn && u.region.startsWith('Sea') && (u.type !== 'Transport' && u.type !== 'CoastalSub' && u.type !== 'Submarine'))
                    .map(u => u.region);

                const isValidAmphibious = validateAmphibiousMove(selectedRegion, targetRegion, board_graph, enemyFleets, !targetRegion.startsWith('Sea'));

                if (isValidAmphibious) {
                    // Executing Amphibious Assault / Ferrying
                    const neighbors = board_graph[targetRegion] || [];
                    const validSeaDestinations = neighbors.filter(n => n.startsWith('Sea'));
                    const targetSea = validSeaDestinations[0];

                    if (!targetSea) return; // Should allow validateAmphibiousMove to catch this but safe guard.

                    setUnits(prev => {
                        const nextUnits = [...prev];
                        let transportsMoved = 0;
                        const unitsToUpdate: Unit[] = [];

                        const transportsToMove = nextUnits.filter(u =>
                            u.region === selectedRegion &&
                            u.type === 'Transport' &&
                            u.status === 'loaded' &&
                            u.owner === currentTurn
                        ).slice(0, transportSelection);

                        const landUnitsToMove = nextUnits.filter(u =>
                            u.region === selectedRegion &&
                            u.owner === currentTurn &&
                            u.status === 'loaded' &&
                            !['Destroyer', 'LightCruiser', 'HeavyCruiser', 'Battlecruiser', 'Battleship', 'CoastalSub', 'Submarine', 'Transport'].includes(u.type)
                        );

                        // Move Transports
                        transportsToMove.forEach(transport => {
                            unitsToUpdate.push({
                                ...transport,
                                region: targetSea,
                                targetRegion: targetRegion,
                                status: currentPhase === 2 ? 'attacking' : 'idle', // Phase 4: idle (moved)
                                hasMoved: true,
                                distanceTraveled: (transport.distanceTraveled || 0) + 1
                            });
                        });

                        // Unload Land Units
                        landUnitsToMove.forEach(landUnit => {
                            if ((selectedUnitCounts[landUnit.type] || 0) > 0) {
                                unitsToUpdate.push({
                                    ...landUnit,
                                    region: targetRegion,
                                    targetRegion: undefined,
                                    status: currentPhase === 2 ? 'attacking' : 'idle', // Phase 4: idle
                                    hasMoved: true, // "Units unloaded ... have 0 movement points remaining"
                                    distanceTraveled: (landUnit.distanceTraveled || 0) + 1
                                });
                                selectedUnitCounts[landUnit.type]--;
                            }
                        });

                        const remainingUnits = nextUnits.filter(u =>
                            !transportsToMove.some(tm => tm.id === u.id) &&
                            !landUnitsToMove.some(lm => lm.id === u.id)
                        );

                        return [...remainingUnits, ...unitsToUpdate];
                    });

                    setSelectedUnitCounts({});
                    return;
                }
            }
        }

        if (retreatState.active) {
            // Handle Retreat Movement
            if (!reachableRegions.includes(targetRegion)) return;

            // Move units from retreat pool to actual map
            setUnits(prev => {
                const newUnits = [...prev];
                const pool = [...retreatState.units];
                const movedUnits: Unit[] = [];

                // Process each selected unit type
                Object.entries(selectedUnitCounts).forEach(([type, count]) => {
                    let unitsToMove = count as number;
                    // Filter pool for this type
                    for (let i = 0; i < pool.length; i++) {
                        if (unitsToMove > 0 && pool[i].type === type) {
                            movedUnits.push({ ...pool[i], region: targetRegion, targetRegion: undefined, status: 'idle', hasMoved: true, distanceTraveled: 0 }); // Reset distance on retreat? Usually retreat is final move.
                            pool.splice(i, 1); // Remove from pool
                            i--; // Adjust index
                            unitsToMove--;
                        }
                    }
                });

                // Remaining in pool are what's left
                setRetreatState(prev => ({ ...prev, units: pool }));

                // If pool is empty, end retreat
                if (pool.length === 0) {
                    setRetreatState({ active: false, units: [], sourceRegion: '' });

                    // Advance Battle Queue
                    const nextQueue = battleQueue.slice(1);
                    setBattleQueue(nextQueue);
                    setShowBattle(false);

                    if (nextQueue.length > 0) {
                        setShowBattleIntro(true);
                    } else {
                        setCurrentPhase(4);
                    }
                }

                return [...newUnits, ...movedUnits];
            });

            setSelectedUnitCounts({});
            return;
        }

        if (!selectedRegion || !reachableRegions.includes(targetRegion)) return;

        const targetOwner = regionOwners[targetRegion];
        const isTargetSea = targetRegion.startsWith('Sea');

        // Check for enemy units in target (critical for Sea zones)
        const hasEnemyUnits = units.some(u => u.region === targetRegion && u.owner !== currentTurn);

        // COMBAT MOVE LOGIC
        // Land: Target is Enemy/Neutral (if allowed)
        // Sea: Target has Enemy Units

        let isCombatMove = false;
        if (currentPhase === 2) {
            if (isTargetSea) {
                // Naval Attack: Moving to Sea with Enemy
                if (hasEnemyUnits) isCombatMove = true;
            } else {
                // Land Attack: Moving to Enemy Land (or Neutral if allowed rules? usually just Enemy)
                if (targetOwner !== currentTurn && targetOwner !== 'neutral') isCombatMove = true;
            }
        }

        // NON-COMBAT MOVE LOGIC
        // Land: Target is Friendly
        // Sea: Target is Empty or Friendly (Friendly units present or just no enemies?)
        // Usually Non-Combat into Sea is allowed if no enemies.

        let isNonCombatMove = false;
        if (currentPhase === 4) {
            if (isTargetSea) {
                // Naval Move: Moving to Sea WITHOUT Enemy
                if (!hasEnemyUnits) isNonCombatMove = true;
            } else {
                // Land Move: Moving to Friendly Land
                if (targetOwner === currentTurn) isNonCombatMove = true;
            }
        }

        if (!isCombatMove && !isNonCombatMove) return;

        setUnits(prev => {
            const nextUnits = [...prev];

            // Iterate through selected counts
            Object.entries(selectedUnitCounts).forEach(([type, count]) => {
                let unitsToMove = count as number;
                if (unitsToMove <= 0) return;

                // Find and update units
                for (let i = 0; i < nextUnits.length; i++) {
                    const u = nextUnits[i];
                    if (u.region === selectedRegion && u.status === 'idle' && !u.hasMoved && u.type === type) {
                        const isAir = type === 'Fighter' || type === 'Bomber';
                        const isNaval = ['Destroyer', 'LightCruiser', 'HeavyCruiser', 'Battlecruiser', 'Battleship', 'CoastalSub', 'Submarine', 'Transport'].includes(type);

                        // TARGET VALIDATION:
                        // Move command destination must be valid for unit type
                        if (targetRegion.startsWith('Sea')) {
                            if (!isAir && !isNaval) {
                                // Land units cannot move to Sea
                                continue;
                            }
                        } else {
                            if (isNaval) {
                                // Naval units cannot move to Land
                                continue;
                            }
                        }

                        const dist = getDistance(selectedRegion, targetRegion, (r) => {
                            const owner = regionOwners[r];
                            const isSea = r.startsWith('Sea');

                            // Block Neutral Land (France, Portugal) for everyone
                            if (owner === 'neutral' && !isSea) return false;

                            const isNaval = ['Destroyer', 'LightCruiser', 'HeavyCruiser', 'Battlecruiser', 'Battleship', 'CoastalSub', 'Submarine', 'Transport'].includes(type);

                            // Land units cannot traverse Sea
                            if (!isAir && !isNaval && isSea) return false;

                            // Naval units cannot traverse Land
                            if (isNaval && !isSea) return false;

                            // Allow Friendly
                            if (owner === currentTurn) return true;

                            // Allow Sea for Air and Naval
                            // Naval can only move in Sea (and technically into friendly ports if we supported that, but per rules "Naval units can only be placed in Sea tiles")
                            if ((isAir || isNaval) && isSea) return true;

                            // Hostile:
                            // Combat Move: Air can fly over? Land cannot pass through?
                            // Non-Combat: Must be friendly?
                            // For simplicity/safety:
                            // If Phase 2 (Combat), Air can pass through Hostile?
                            // If Phase 4 (Non-Combat), Block Hostile.
                            if (currentPhase === 4 && owner !== currentTurn && !isSea) return false;

                            return true;
                        });
                        const stats = UNIT_STATS[type as UnitType];

                        // Validate distance
                        if (dist > stats.move) {
                            // Skip this unit if it can't reach
                            continue;
                        }

                        nextUnits[i] = {
                            ...u,
                            region: isNonCombatMove ? targetRegion : u.region,
                            targetRegion: isNonCombatMove ? undefined : targetRegion,
                            status: isCombatMove ? 'attacking' : 'idle',
                            hasMoved: true,
                            distanceTraveled: u.distanceTraveled + dist
                        };

                        // FIX: If Transport Moves, we must move its Cargo too!
                        if (u.type === 'Transport' && u.cargo && u.cargo.length > 0) {
                            u.cargo.forEach((cargoId: string) => {
                                const cargoIndex = nextUnits.findIndex(cu => cu.id === cargoId);
                                if (cargoIndex !== -1) {
                                    nextUnits[cargoIndex] = {
                                        ...nextUnits[cargoIndex],
                                        region: targetRegion // Cargo follows transport
                                    };
                                }
                            });
                        }

                        unitsToMove--;
                        if (unitsToMove === 0) break;
                    }
                }
            });

            return nextUnits;
        });

        setSelectedUnitCounts({});
    };

    const handleCancelMove = (type: UnitType) => {
        if (!selectedRegion || (selectedUnitCounts[type] || 0) <= 0) return;

        setUnits(prev => {
            const nextUnits = [...prev];
            let countToCancel = selectedUnitCounts[type] || 0;

            // Find units attacking this region and reset them
            // We iterate backwards to cancel most recent moves first if possible
            for (let i = nextUnits.length - 1; i >= 0; i--) {
                const u = nextUnits[i];
                if (u.targetRegion === selectedRegion && u.status === 'attacking' && u.type === type && u.owner === currentTurn) {
                    nextUnits[i] = {
                        ...u,
                        targetRegion: undefined,
                        status: 'idle',
                        hasMoved: false,
                        distanceTraveled: 0 // Reset distance on cancel
                    };
                    countToCancel--;
                    if (countToCancel === 0) break;
                }
            }
            return nextUnits;
        });

        setSelectedUnitCounts(prev => ({ ...prev, [type]: 0 }));
    };



    const handleBattleComplete = (survivingAttacker: ArmyComposition, survivingDefender: ArmyComposition, winner: 'attacker' | 'defender' | 'draw' | 'retreat') => {
        if (battleQueue.length === 0) return;

        const currentBattle = battleQueue[0];
        const region = currentBattle.region;

        setUnits(prev => {
            const nextUnits = [...prev];

            // 1. Remove all units involved in this battle from the state temporarily
            // We will add back the survivors
            const otherUnits = nextUnits.filter(u =>
                !((u.status === 'attacking' && u.targetRegion === region) || (u.region === region && u.owner !== currentTurn))
            );

            const survivors: Unit[] = [];
            const retreatingSurvivors: Unit[] = [];
            const returningAircraft: Unit[] = [];

            // Helper to keep N units
            const keepUnits = (
                originalUnits: Unit[],
                count: number,
                type: UnitType,
                isAttacker: boolean
            ) => {
                let kept = 0;
                for (const u of originalUnits) {
                    if (u.type === type && kept < count) {
                        if (isAttacker) {
                            if (winner === 'retreat') {
                                // Add to retreating pool
                                retreatingSurvivors.push({ ...u, status: 'idle', hasMoved: true });
                            } else {
                                // Normal resolution
                                if (type === 'Fighter' || type === 'Bomber') {
                                    returningAircraft.push({ ...u, status: 'idle', hasMoved: true });
                                } else {
                                    survivors.push({
                                        ...u,
                                        region: winner === 'attacker' ? region : u.region, // Move in if won
                                        targetRegion: undefined,
                                        status: 'idle',
                                        hasMoved: true
                                    });
                                }
                            }
                        } else {
                            // Defender
                            survivors.push(u);
                        }
                        kept++;
                    }
                }
            };

            const originalAttackers = nextUnits.filter(u => u.status === 'attacking' && u.targetRegion === region);
            const originalDefenders = nextUnits.filter(u => u.region === region && u.owner !== currentTurn);

            const unitTypes: UnitType[] = ['Militia', 'Infantry', 'Cavalry', 'Artillery', 'Fighter', 'Bomber', 'Destroyer', 'LightCruiser', 'HeavyCruiser', 'Battlecruiser', 'Battleship', 'CoastalSub', 'Submarine'];
            unitTypes.forEach(type => {
                keepUnits(originalAttackers, survivingAttacker[type], type, true);
                keepUnits(originalDefenders, survivingDefender[type], type, false);
            });

            if (winner === 'retreat') {
                // Trigger Retreat Mode
                setRetreatState({
                    active: true,
                    units: retreatingSurvivors,
                    sourceRegion: region
                });
                setShowBattle(false);
                // Do NOT advance queue yet
                return [...otherUnits, ...survivors]; // Only defenders returned to map immediately
            }

            if (returningAircraft.length > 0) {
                // Trigger Aircraft Return Mode
                setAircraftReturnState({
                    active: true,
                    units: returningAircraft,
                    sourceRegion: region
                });
                setShowBattle(false);
                // Do NOT advance queue yet
                return [...otherUnits, ...survivors];
            }

            return [...otherUnits, ...survivors];
        });

        // Update Owner
        if (winner === 'attacker') {
            setRegionOwners(prev => ({ ...prev, [region]: currentTurn }));
            setCapturedRegionsThisTurn(prev => [...prev, region]);
        }

        if (winner !== 'retreat') {
            // Advance Queue
            const nextQueue = battleQueue.slice(1);
            setBattleQueue(nextQueue);
            setShowBattle(false);

            if (nextQueue.length > 0) {
                setShowBattleIntro(true); // Trigger intro for next battle
            } else {
                setCurrentPhase(4);
            }
        }
    };

    const getPhaseName = (phase: number) => {
        switch (phase) {
            case 1: return "Unit Purchase";
            case 2: return "Combat Move";
            case 3: return "Combat";
            case 4: return "Non-Combat Move";
            case 5: return "Place Unit";
            default: return "";
        }
    };

    const handleEndPhase = () => {
        if (currentPhase === 1) {
            // End Purchase -> Combat Move
            setCurrentPhase(2);
        } else if (currentPhase === 2) {
            // End Combat Move -> Combat
            // Check for unmoved units
            const hasUnmoved = units.some(u =>
                u.owner === currentTurn &&
                u.status === 'idle' &&
                regionOwners[u.region] === currentTurn
            );

            if (hasUnmoved) {
                if (!window.confirm("You have units that haven't moved. Do you want to continue?")) {
                    return;
                }
            }

            // Identify Battles
            const battles: BattleRequest[] = [];
            const regionsToAutoConquer: string[] = [];
            const unitsToDestroyIds: string[] = []; // Track units (e.g. sitting duck transports) to remove

            // Group attackers by target region
            const attacks: Record<string, Unit[]> = {};
            units.forEach(u => {
                if (u.status === 'attacking' && u.targetRegion) {
                    if (!attacks[u.targetRegion]) attacks[u.targetRegion] = [];
                    attacks[u.targetRegion].push(u);
                }
            });

            Object.entries(attacks).forEach(([region, attackers]) => {
                // Check for defenders
                const defenders = units.filter(u => u.region === region && u.owner !== currentTurn);

                if (defenders.length === 0) {
                    // Auto-conquest
                    regionsToAutoConquer.push(region);
                } else {
                    // Check "Sitting Duck" Rule
                    // If defenders are ONLY Transports (or Transports + Subs? Prompt says "loses all warships... all Transports destroyed". Subs are warships usually. "Surface Warships" context for range. For Sitting Duck: "Lone Transports").
                    // Let's assume STRICT "Lone Transports" first.
                    // "If an enemy fleet or aircrafts enters a tile with only your Transports..."
                    // We check if all defenders are Transports.
                    const isLoneTransport = defenders.every(u => u.type === 'Transport');
                    // "Enemy fleet or aircrafts". Attackers must be able to hit them.
                    // If attackers are only Submarines? Usually Subs can't hit Transports without surface support or something? Or they can?
                    // "Sitting Duck" implies they can't defend.
                    // If isLoneTransport, we destroy them immediately.

                    if (isLoneTransport) {
                        // Destroy Transports
                        // Remove from units state?
                        // We can't easily remove inside this forEach without affecting state update logic later.
                        // Better: Mark them for destruction and treat like auto-conquest?
                        // "Instantly delete... and all cargo".
                        // Cargo is inside them (if modeled deeply) or marked as 'loaded'.
                        // If we destroy transport, we must destroy loaded units too.

                        // We won't queue a battle.
                        // We need to trigger a state update to remove these units.
                        // Let's add a list `transportsToDestroy`.
                        // But we also need to move attackers in?
                        // Yes, effectively auto-conquest (if land region? No, Transports are at Sea).
                        // If at Sea, attackers stay in region (effectively "capture" the zone).

                        // Let's handle it here:
                        // 1. Queue removal of defenders.
                        // 2. Queue 'auto-conquest' movement for attackers (if applicable to sea? status change to idle/moved).

                        // Actually, sea regions don't change 'owner' in the same way, but control is established.
                        // Use `regionsToAutoConquer` logic for movement?
                        // `regionsToAutoConquer` moves Status to 'idle' and region to target.
                        // This fits. Sea zones are 'neutral' usually but we can 'occupy' them.

                        // We need a way to delete the units.
                        // Let's reuse `regionsToAutoConquer` for the movement part.
                        // And add a side-effect to delete units?
                        // We can filter `units` at the end of this function or setUnits.

                        // Let's modify the `defenders` check.
                        // If isLoneTransport, we effectively have "0 defenders" for the purpose of battle, BUT we must kill them.
                        // So we can treat as autoConquest AND trigger deletion.

                        regionsToAutoConquer.push(region);
                        // We need a list of units to destroy.
                        // We can't access state setter efficiently inside this loop multiple times.
                        // Let's accumulate IDs.
                        defenders.forEach(d => unitsToDestroyIds.push(d.id));
                        // Also destroy cargo!
                        defenders.forEach(d => {
                            if (d.cargo && d.cargo.length > 0) {
                                unitsToDestroyIds.push(...d.cargo);
                            }
                        });
                    } else {
                        // Queue Battle
                        const getComposition = (unitList: Unit[]): ArmyComposition => {
                            return {
                                Militia: unitList.filter(u => u.type === 'Militia').length,
                                Infantry: unitList.filter(u => u.type === 'Infantry').length,
                                Cavalry: unitList.filter(u => u.type === 'Cavalry').length,
                                Artillery: unitList.filter(u => u.type === 'Artillery').length,
                                Fighter: unitList.filter(u => u.type === 'Fighter').length,
                                Bomber: unitList.filter(u => u.type === 'Bomber').length,
                                Destroyer: unitList.filter(u => u.type === 'Destroyer').length,
                                LightCruiser: unitList.filter(u => u.type === 'LightCruiser').length,
                                HeavyCruiser: unitList.filter(u => u.type === 'HeavyCruiser').length,
                                Battlecruiser: unitList.filter(u => u.type === 'Battlecruiser').length,
                                Battleship: unitList.filter(u => u.type === 'Battleship').length,
                                CoastalSub: unitList.filter(u => u.type === 'CoastalSub').length,
                                Submarine: unitList.filter(u => u.type === 'Submarine').length,
                                Transport: unitList.filter(u => u.type === 'Transport').length
                            };
                        };

                        battles.push({
                            region,
                            attacker: getComposition(attackers),
                            defender: getComposition(defenders)
                        });
                    }
                }
            });

            // Process Auto-Conquest and Destructions
            if (regionsToAutoConquer.length > 0) {
                setRegionOwners(prev => {
                    const next = { ...prev };
                    regionsToAutoConquer.forEach(r => {
                        // Only change owner if it's a land region?
                        // Sea regions: 'Sea_X'. Usually 'neutral'.
                        // If we want to claim sea control, we can.
                        // But typically ownership map text is for land.
                        if (!r.startsWith('Sea')) {
                            next[r] = currentTurn;
                        }
                    });
                    return next;
                });

                // Move attackers into region
                // And Remove Destroyed Units
                setUnits(prev => {
                    const remaining = prev.filter(u => !unitsToDestroyIds.includes(u.id));

                    return remaining.map(u => {
                        if (u.status === 'attacking' && u.targetRegion && regionsToAutoConquer.includes(u.targetRegion)) {
                            return { ...u, region: u.targetRegion, targetRegion: undefined, status: 'idle', hasMoved: true, distanceTraveled: u.distanceTraveled };
                        }
                        return u;
                    });
                });
            }

            // Process Battles
            if (battles.length > 0) {
                // Sort by total units (smallest first)
                battles.sort((a, b) => {
                    const countA = Object.values(a.attacker).reduce((sum, n) => sum + n, 0) + Object.values(a.defender).reduce((sum, n) => sum + n, 0);
                    const countB = Object.values(b.attacker).reduce((sum, n) => sum + n, 0) + Object.values(b.defender).reduce((sum, n) => sum + n, 0);
                    return countA - countB;
                });
                setBattleQueue(battles);
                setCurrentPhase(3);
                setShowBattleIntro(true);
            } else {
                // No battles, skip to Non-Combat Move
                setCurrentPhase(4);
            }
        } else if (currentPhase === 3) {
            // Should be handled by battle completion, but manual skip possible
            setCurrentPhase(4);
        } else if (currentPhase === 4) {
            // End Non-Combat Move -> Place Unit
            // Reset movement flags
            // FIX: Don't flip 'loaded' status back to 'idle', or cargo pops out!
            setUnits(prev => prev.map(u => ({
                ...u,
                hasMoved: false,
                status: u.status === 'loaded' ? 'loaded' : 'idle',
                distanceTraveled: 0
            })));

            // Update Owners based on occupation (simple check)
            setRegionOwners(prev => {
                const nextOwners = { ...prev };
                units.forEach(u => {
                    if (u.status === 'moving' && u.targetRegion) {
                        nextOwners[u.targetRegion] = u.owner;
                    }
                });
                return nextOwners;
            });

            setCurrentPhase(5);

            // Initialize Phase 5 Recruitment
            const ownedLandCount = Object.keys(regionOwners).filter(r => regionOwners[r] === currentTurn && !r.startsWith('Sea')).length;
            setRecruitmentState({
                active: true,
                roll: null,
                target: ownedLandCount,
                success: false,
                bonusClaimed: false,
                isRolling: false
            });

            // Move Phase 1 Purchase to Queue
            if (purchasedUnit && purchasedUnit !== 'Militia Upgrade') {
                setPlacementQueue({ [purchasedUnit]: 1 });
            } else {
                setPlacementQueue({});
            }
            if (purchasedUnit) {
                // If it's Militia Upgrade, it's special. It's usually placed directly.
                // But the prompt says "if the user purchased an artillery... the tab will pop up showing Artillery - 0 +".
                // So we should queue it.
                // However, Militia Upgrade logic (line 1233) treats it differently.
                // Let's assume queue works for upgrades too, or handles it.
                // For now, let's just queue it.
            }

            // We keep purchasedUnit around as a reference or clear it?
            // "only showing the units that you have purchased".
            // So we transfer to queue.
            setPurchasedUnit(null); // Clear the single holder, now in queue.
            setSelectedPlacementType(null);
        } else if (currentPhase === 5) {
            // End Place Unit -> Next Turn (Phase 1)

            // Capture current owners for next turn's retreat logic
            setStartOfTurnOwners(regionOwners);
            setCapturedRegionsThisTurn([]); // Reset captured regions for new turn

            setCurrentTurn(prev => prev === 'nationalist' ? 'republican' : 'nationalist');
            setPurchasedUnit(null); // Reset purchase
            setCurrentPhase(1); // Loop back to Phase 1
        }

        setSelectedRegion(null);
        setSelectedUnitCounts({});
    };

    const handleRecruitmentRoll = () => {
        setRecruitmentState(prev => ({ ...prev, isRolling: true, roll: 1 }));

        // Animation Loop
        const interval = setInterval(() => {
            setRecruitmentState(prev => ({
                ...prev,
                roll: Math.floor(Math.random() * 12) + 1
            }));
        }, 80);

        // Final Result after 2 seconds
        setTimeout(() => {
            clearInterval(interval);
            const finalRoll = Math.floor(Math.random() * 12) + 1; // Actual roll
            const success = finalRoll <= recruitmentState.target;

            setRecruitmentState(prev => ({
                ...prev,
                isRolling: false,
                roll: finalRoll,
                success
            }));
        }, 2000);
    };

    const handleClaimBonus = (choice: 'infantry' | 'militia') => {
        if (recruitmentState.bonusClaimed) return;

        setPlacementQueue(prev => {
            const next = { ...prev };
            if (choice === 'infantry') {
                next['Infantry'] = (next['Infantry'] || 0) + 1;
            } else {
                next['Militia'] = (next['Militia'] || 0) + 2;
            }
            return next;
        });

        setRecruitmentState(prev => ({ ...prev, bonusClaimed: true }));
    };

    const handlePlaceQueueUnit = (targetRegion: string) => {
        if (currentPhase !== 5 || !selectedPlacementType) return;

        const count = placementQueue[selectedPlacementType] || 0;
        if (count <= 0) return;

        const isNaval = ['Destroyer', 'LightCruiser', 'HeavyCruiser', 'Battlecruiser', 'Battleship', 'CoastalSub', 'Submarine', 'Transport'].includes(selectedPlacementType);

        if (isNaval) {
            // Naval Placement Rules:
            // 1. Must be a Sea tile.
            if (!targetRegion.startsWith('Sea')) {
                alert("Naval units can only be placed in Sea zones.");
                return;
            }

            // 2. Must be free of enemy units.
            const hasEnemy = units.some(u => u.region === targetRegion && u.owner !== currentTurn);
            if (hasEnemy) {
                alert("Cannot place naval units in a sea zone containing enemy units.");
                return;
            }

            // 3. Must border your own land zone.
            const neighbors = board_graph[targetRegion] || [];
            const bordersOwnLand = neighbors.some(n =>
                !n.startsWith('Sea') && // Is Land
                regionOwners[n] === currentTurn // Owned by valid player
            );

            if (!bordersOwnLand) {
                alert("Naval units must be placed in a sea zone bordering a land territory you own.");
                return;
            }

        } else {
            // Land/Air Placement Rules:
            // Validation: Must be owned at start of turn
            if (startOfTurnOwners[targetRegion] !== currentTurn) {
                alert("You can only place units in territories you owned at the start of the turn.");
                return;
            }

            // Validation: Must be currently owned
            if (regionOwners[targetRegion] !== currentTurn) {
                alert("You must currently own the territory to place units there.");
                return;
            }
        }

        if (selectedPlacementType === 'Militia Upgrade') {
            // Check for Militia
            const militia = units.find(u => u.region === targetRegion && u.type === 'Militia' && u.owner === currentTurn);
            if (!militia) {
                alert("You must have a Militia unit in this region to upgrade.");
                return;
            }

            // Upgrade Logic: Remove Militia, Add Infantry
            setUnits(prev => {
                const next = prev.filter(u => u.id !== militia.id);
                next.push({
                    id: Math.random().toString(36).substr(2, 9),
                    type: 'Infantry',
                    owner: currentTurn,
                    region: targetRegion,
                    status: 'idle',
                    hasMoved: false,
                    distanceTraveled: 0
                });
                return next;
            });
        } else {
            // Standard Placement
            setUnits(prev => [...prev, {
                id: Math.random().toString(36).substr(2, 9),
                type: selectedPlacementType,
                owner: currentTurn,
                region: targetRegion,
                status: 'idle',
                hasMoved: false,
                distanceTraveled: 0
            }]);
        }

        // Decrement Queue
        setPlacementQueue(prev => {
            const next = { ...prev };
            if (next[selectedPlacementType] > 1) {
                next[selectedPlacementType]--;
            } else {
                delete next[selectedPlacementType];
                setSelectedPlacementType(null); // Deselect if run out
            }
            return next;
        });

        // Optional: Auto-end phase if queue empty? No, maybe user wants to end manually.
    };

    const handleTransportLoad = (targetRegion: string) => {
        // Validation: Must be Sea tile
        if (!targetRegion.startsWith('Sea')) return;

        // Validation: Transports must be present and owned by current turn
        // Note: New Unit type logic uses 'units' array directly.
        // We find transports in the target region.
        const regionTransports = units.filter(u =>
            u.region === targetRegion &&
            u.type === 'Transport' &&
            u.owner === currentTurn
        );

        if (regionTransports.length === 0) return;

        // Get currently selected land units
        const selectedLandUnits = Object.entries(selectedUnitCounts).flatMap(([type, count]) => {
            // We need to find specific unit IDs that match the selection
            // Strategy: Find idle units in selectedRegion of this type
            const available = units.filter(u =>
                u.region === selectedRegion &&
                u.type === type &&
                u.status === 'idle' &&
                u.owner === currentTurn
            );
            return available.slice(0, count);
        });

        if (selectedLandUnits.length === 0) return;

        // Call Utils to distribute
        // We need to pass ALL transports, not just those in region? 
        // No, user clicks a sea tile. We load into transports THERE.

        const { updatedTransports, loadedUnitIds } = autoDistributeCargo(selectedLandUnits, regionTransports);

        if (loadedUnitIds.length > 0) {
            // Commit changes
            setUnits(prev => prev.map(u => {
                // 1. Update Loaded Units (Status -> 'loaded', Region -> Sea)
                if (loadedUnitIds.includes(u.id)) {
                    return {
                        ...u,
                        status: 'loaded',
                        region: targetRegion,
                        originRegion: u.region // Save origin for "Redo/Unload"
                    };
                }
                // 2. Update Transports (Save new Cargo)
                const updatedTransport = updatedTransports.find(t => t.id === u.id);
                if (updatedTransport) {
                    return updatedTransport;
                }

                return u;
            }));

            // setLog(prev => [...prev, `${currentTurn.toUpperCase()}: Loaded ${loadedUnitIds.length} units onto Transports in ${targetRegion}.`]);

            // Clear selection
            setSelectedUnitCounts({});
            setSelectedRegion(null);
        }
    };

    const handleUnloadCargo = (unitId: string, transportId: string) => {
        // Find respective units
        const transport = units.find(u => u.id === transportId);
        const cargoUnit = units.find(u => u.id === unitId);

        if (!transport || !cargoUnit) return;

        // Validation: "If the transport have already moved... pop up a message"
        if (transport.hasMoved) {
            alert("Cannot unload directly. Transport has already moved. Use 'Amphibious Assault' or 'Ferry' moves in appropriate phases.");
            return;
        }

        // Validation: Origin Check
        if (!cargoUnit.originRegion) {
            // Fallback? If no origin stored (legacy loaded?), can't simple unload.
            alert("Cannot determine upload origin for this unit.");
            return;
        }

        // Execute Unload (Redo)
        setUnits(prev => prev.map(u => {
            // 1. Update Cargo Unit
            if (u.id === unitId) {
                return {
                    ...u,
                    status: 'idle',
                    region: cargoUnit.originRegion!, // Move back to origin
                    originRegion: undefined // Clear origin tracking
                };
            }
            // 2. Update Transport (Remove from cargo)
            if (u.id === transportId) {
                return {
                    ...u,
                    cargo: (u.cargo || []).filter(id => id !== unitId)
                };
            }
            return u;
        }));
    };

    // Wait, I need to check if 'Transport' is in types.ts.
    // If not, I need to add it.
    // Based on my previous view of types.ts, it had: 'Militia' | 'Infantry' | ... | 'Submarine'.
    // It DID NOT have 'Transport'. I need to add it!
    // Breaking this tool call to fix types.ts first.

    const handleAircraftLanding = (targetRegion: string) => {
        if (!aircraftReturnState.active) return;

        // Validation
        // Validation
        if (startOfTurnOwners[targetRegion] !== currentTurn) {
            alert("Aircraft must land in friendly territory owned at the start of the turn.");
            alert("Aircraft cannot land in territory captured this turn.");
            return;
        }

        if (regionOwners[targetRegion] !== currentTurn) {
            alert("Aircraft must land in friendly territory.");
            return;
        }
        const dist = getDistance(aircraftReturnState.sourceRegion, targetRegion, (r) => {
            const owner = regionOwners[r];
            // Allow Sea zones (owner is 'neutral' but name starts with Sea)
            if (r.startsWith('Sea')) return true;
            // Allow Friendly regions
            if (owner === currentTurn) return true;
            // Block Neutral Land (France, Portugal) and Hostile
            return false;
        });

        // Validate against remaining range
        // We need to check each unit individually, but for simplicity in UI selection we might need to be careful.
        // Current UI selects by type. We should ensure all selected units of that type can reach.
        // For now, let's assume all units of same type in return pool have same distanceTraveled (likely true if they came from same battle).
        // But to be safe, we filter pool.

        // Actually, we process units one by one in the loop below. We can validate there.
        // But we need to alert if ANY fail? Or just move valid ones?
        // Let's validate first.

        const invalidUnit = aircraftReturnState.units.find(u => {
            if (!selectedUnitCounts[u.type]) return false;
            const stats = UNIT_STATS[u.type];
            const maxReturn = stats.move - u.distanceTraveled;
            return dist > maxReturn;
        });

        if (invalidUnit) {
            const stats = UNIT_STATS[invalidUnit.type];
            const remaining = stats.move - invalidUnit.distanceTraveled;
            alert(`Cannot land ${invalidUnit.type} there. Distance is ${dist}, but it only has ${remaining} movement left.`);
            return;
        }

        // Move units from pool to map
        setUnits(prev => {
            const newUnits = [...prev];
            const pool = [...aircraftReturnState.units];
            const movedUnits: Unit[] = [];

            // Process each selected unit type
            Object.entries(selectedUnitCounts).forEach(([type, count]) => {
                let unitsToMove = count as number;
                for (let i = 0; i < pool.length; i++) {
                    if (unitsToMove > 0 && pool[i].type === type) {
                        movedUnits.push({ ...pool[i], region: targetRegion, targetRegion: undefined, status: 'idle', hasMoved: true, distanceTraveled: pool[i].distanceTraveled + dist });
                        pool.splice(i, 1);
                        i--;
                        unitsToMove--;
                    }
                }
            });

            setAircraftReturnState(prev => ({ ...prev, units: pool }));

            // If pool is empty, end return phase
            if (pool.length === 0) {
                setAircraftReturnState({ active: false, units: [], sourceRegion: '' });

                // Advance Battle Queue
                const nextQueue = battleQueue.slice(1);
                setBattleQueue(nextQueue);
                setShowBattle(false);

                if (nextQueue.length > 0) {
                    setShowBattleIntro(true);
                } else {
                    setCurrentPhase(4);
                }
            }

            return [...newUnits, ...movedUnits];
        });

        setSelectedUnitCounts({});
    };

    return (
        <div className="flex flex-col items-center justify-center w-full h-screen bg-slate-950 relative overflow-hidden font-['Cinzel']">
            {/* Battle Intro Overlay */}
            {showBattleIntro && battleQueue.length > 0 && (
                <div
                    className="absolute inset-0 z-[60] bg-black/90 flex flex-col items-center justify-center animate-in fade-in duration-300 cursor-pointer"
                    onClick={() => {
                        setShowBattleIntro(false);
                        setShowBattle(true);
                    }}
                >
                    <h2 className="text-3xl text-slate-400 font-bold tracking-widest mb-4 uppercase">Battle of</h2>
                    <h1 className="text-6xl text-amber-500 font-black tracking-widest uppercase mb-8 drop-shadow-[0_0_15px_rgba(245,158,11,0.5)]">
                        {battleQueue[0].region.replace(/_/g, ' ')}
                    </h1>
                    <div className="flex items-center gap-8 text-2xl font-bold">
                        <span className="text-red-500">{currentTurn.toUpperCase()}</span>
                        <span className="text-slate-500">VS</span>
                        <span className="text-blue-500">{currentTurn === 'nationalist' ? 'REPUBLICAN' : 'NATIONALIST'}</span>
                    </div>
                    <div className="mt-12 animate-bounce text-slate-500 font-mono text-sm tracking-widest uppercase">
                        Click to Start Battle
                    </div>
                </div>
            )}

            {/* Battle Arena Overlay */}
            {showBattle && battleQueue.length > 0 && (
                <div className="absolute inset-0 z-50 bg-slate-950">
                    <BattleArena
                        key={battleQueue[0].region} // CRITICAL FIX: Forces component reset for new battle
                        initialAttacker={battleQueue[0].attacker}
                        initialDefender={battleQueue[0].defender}
                        onReset={() => { }} // Not used in this flow
                        onBattleComplete={handleBattleComplete}
                        regionName={battleQueue[0].region} // Pass region name for terrain logic
                    />
                </div>
            )}

            {/* Retreat Overlay UI */}
            {retreatState.active && (
                <div className="absolute top-8 left-1/2 -translate-x-1/2 z-40 bg-black/80 p-4 rounded-lg border border-red-500 text-center">
                    <h2 className="text-2xl text-red-500 font-bold mb-2">RETREAT IN PROGRESS</h2>
                    <p className="text-slate-300">Select units below and right-click adjacent territories you owned at turn start.</p>
                    <div className="mt-2 text-sm text-amber-500">
                        Remaining: {retreatState.units.length} units
                    </div>
                </div>
            )}

            {/* Aircraft Return Overlay UI */}
            {aircraftReturnState.active && (
                <div className="absolute top-8 left-1/2 -translate-x-1/2 z-40 bg-black/80 p-4 rounded-lg border border-cyan-500 text-center">
                    <h2 className="text-2xl text-cyan-500 font-bold mb-2">AIRCRAFT RETURNING</h2>
                    <p className="text-slate-300">Select aircraft below and right-click a friendly territory within 2 moves.</p>
                    <div className="mt-2 text-sm text-amber-500">
                        Remaining: {aircraftReturnState.units.length} units
                    </div>
                </div>
            )}

            {/* Background Texture/Gradient Overlay */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-slate-900/50 via-slate-950/80 to-slate-950 pointer-events-none z-0"></div>

            {/* Turn & Phase Indicator */}
            <div className="absolute top-6 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2">
                <div className={`px-6 py-2 rounded-sm border backdrop-blur-md shadow-lg transition-colors duration-500 ${currentTurn === 'nationalist'
                    ? 'bg-stone-900/80 border-stone-700 text-stone-100'
                    : 'bg-red-900/80 border-red-700 text-red-100'
                    }`}>
                    <span className="text-xl font-bold tracking-widest uppercase">
                        {currentTurn} Turn
                    </span>
                </div>
                <div className="px-4 py-1 rounded-sm bg-slate-800/80 border border-slate-600 text-slate-200 backdrop-blur-md">
                    <span className="text-sm font-bold tracking-wider uppercase">
                        Phase {currentPhase}: {getPhaseName(currentPhase)}
                    </span>
                </div>
            </div>

            <div className="absolute top-6 right-6 flex gap-3 z-10">

            </div>

            <h1 className="absolute top-8 left-8 text-4xl text-amber-500/90 font-black tracking-widest uppercase drop-shadow-lg z-10 pointer-events-none" style={{ textShadow: '0 2px 4px rgba(0,0,0,0.8)' }}>
                Spanish Civil War
            </h1>

            <div className="relative w-full h-full flex items-center justify-center z-0 p-16">
                <svg width="100%" height="100%" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid meet">
                    <defs>
                        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                            <feGaussianBlur stdDeviation="2" result="blur" />
                            <feComposite in="SourceGraphic" in2="blur" operator="over" />
                        </filter>
                        <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                            <polygon points="0 0, 10 3.5, 0 7" fill="#ef4444" />
                        </marker>
                        <pattern id="mountain-pattern" x="0" y="0" width="10" height="10" patternUnits="userSpaceOnUse">
                            <path d="M5 2 L8 8 L2 8 Z" fill="#8B4513" fillOpacity="0.2" stroke="#8B4513" strokeWidth="0.5" strokeOpacity="0.3" />
                        </pattern>
                    </defs>
                    <g>
                        {paths.map(({ d, centroid, feature }, index) => {
                            const regionName = feature.properties.board_state;
                            const isSelected = selectedRegion === regionName;
                            const isHovered = hoveredRegion === regionName;
                            const isReachable = reachableRegions.includes(regionName);
                            const owner = regionOwners[regionName];

                            // Calculate units in this region
                            const regionUnits = units.filter(u => u.region === regionName && u.status === 'idle');
                            const attackingUnits = units.filter(u => u.targetRegion === regionName && u.status === 'attacking');

                            // Group by type for display
                            const countByType = (list: Unit[]) => {
                                const counts: Record<string, number> = {};
                                list.forEach(u => {
                                    counts[u.type] = (counts[u.type] || 0) + 1;
                                });
                                return counts;
                            };

                            const idleCounts = countByType(regionUnits);
                            const attackingCounts = countByType(attackingUnits);

                            // War Game Color Palette
                            let fill = '#475569'; // Default Slate-600 (Land)
                            let stroke = '#1e293b'; // Slate-800 (Border)
                            let strokeWidth = '1.5';
                            let strokeDasharray = 'none';

                            // Mountain & City Logic
                            const isMountain = MOUNTAIN_REGIONS.includes(regionName);
                            const isCity = ['Madrid'].includes(regionName);

                            // Calculate Surrounded Status (only relevant for City)
                            // Surrounded = All adjacent LAND zones are Enemy-possessed (owned by currentTurn/Attacker)
                            let isSurrounded = false;
                            if (isCity) {
                                const neighbors = board_graph[regionName] || [];
                                const landNeighbors = neighbors.filter(n => !n.startsWith('Sea'));
                                // If any land neighbor is NOT owned by the attacker, it's NOT surrounded.
                                // (i.e. Neutral or Friendly to Defender negates surrounded status)
                                const allEnemy = landNeighbors.every(n => regionOwners[n] === currentTurn);
                                isSurrounded = allEnemy;
                            }

                            // Faction Colors
                            if (regionName.startsWith('Sea')) {
                                fill = '#0f172a'; // Slate-950 (Deep Sea)
                                stroke = '#1e293b'; // Slate-800
                            } else if (owner === 'nationalist') {
                                fill = '#1c1917'; // Stone-900
                            } else if (owner === 'republican') {
                                fill = '#7f1d1d'; // Red-900
                            } else if (owner === 'neutral') {
                                fill = '#475569'; // Slate-600
                            }

                            const renderMountainIcon = () => {
                                if (!isMountain) return null;
                                // Calculate position roughly top-right or offset
                                // Since we don't have exact bounds, center offset is safest
                                return (
                                    <g transform="translate(15, -15)">
                                        <Mountain size={16} color="#475569" fill="#94a3b8" fillOpacity={0.5} />
                                    </g>
                                );
                            };

                            // Interaction Highlights
                            let animationClass = '';
                            let filterStyle = 'none';

                            if (isSelected) {
                                stroke = '#fbbf24'; // Amber-400
                                strokeWidth = '3';
                                filterStyle = 'url(#glow)';
                            } else if (isReachable) {
                                const targetOwner = regionOwners[regionName];
                                if (currentPhase === 2 && targetOwner !== currentTurn && targetOwner !== 'neutral') {
                                    stroke = '#ef4444'; // Red-500
                                    strokeWidth = '2.5';
                                    animationClass = 'animate-pulse';
                                    filterStyle = 'url(#glow)';
                                } else if (currentPhase === 4 && targetOwner === currentTurn) {
                                    stroke = '#bef264'; // Lime-300
                                    strokeWidth = '2.5';
                                    animationClass = 'animate-pulse';
                                    filterStyle = 'url(#glow)';
                                }
                            } else if (isHovered) {
                                stroke = '#94a3b8'; // Slate-400
                                strokeWidth = '2.5';
                            }

                            // City Visuals (Dashed Border)
                            if (isCity) {
                                strokeDasharray = '4 2';
                            }

                            // Check for unmoved units in Phase 2
                            const hasUnmovedUnits = currentPhase === 2 && owner === currentTurn && regionUnits.length > 0;

                            // Icon Mapping
                            const getIcon = (type: string, size: number) => {
                                switch (type) {
                                    case 'Infantry': return <User size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'Militia': return <Shield size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'Cavalry': return <Swords size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'Artillery': return <Crosshair size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'Fighter': return <Plane size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'Bomber': return <Rocket size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'Destroyer': return <Anchor size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'LightCruiser': return <Ship size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'HeavyCruiser': return <Ship size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'Battlecruiser': return <Ship size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'Battleship': return <Ship size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'CoastalSub': return <Waves size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    case 'Submarine': return <Waves size={size} color="white" x={-size / 2} y={-size / 2} />;
                                    default: return <User size={size} color="white" x={-size / 2} y={-size / 2} />;
                                }
                            };

                            // Faction Unit Colors
                            const getUnitColor = (faction: string) => {
                                return faction === 'nationalist' ? '#eab308' : '#06b6d4'; // Gold vs Cyan
                            };

                            const renderUnitGroup = (counts: Record<string, number>, isAttacking: boolean) => {
                                const types = Object.keys(counts);
                                if (types.length === 0) return null;

                                return (
                                    <g transform={`translate(${isAttacking ? 0 : 0}, ${isAttacking ? -20 : 0})`}>
                                        {types.map((type, i) => {
                                            const count = counts[type];
                                            const offset = (i - (types.length - 1) / 2) * 16; // Spread horizontally (reduced spacing)

                                            const representativeUnit = isAttacking
                                                ? attackingUnits.find(u => u.type === type)
                                                : regionUnits.find(u => u.type === type);

                                            const unitFaction = representativeUnit ? representativeUnit.owner : 'neutral';
                                            const baseColor = getUnitColor(unitFaction);

                                            // Transport Cargo Visualization
                                            let loadedPips = 0;
                                            if (type === 'Transport') {
                                                const transports = isAttacking
                                                    ? attackingUnits.filter(u => u.type === 'Transport')
                                                    : regionUnits.filter(u => u.type === 'Transport');

                                                loadedPips = transports.reduce((sum, t) => sum + (t.cargo?.length || 0), 0);
                                            }

                                            return (
                                                <g key={type} transform={`translate(${offset}, -6)`}>
                                                    <circle r="9" fill={baseColor} stroke="white" strokeWidth="1" />
                                                    {getIcon(type, 11)}

                                                    {/* Count Badge */}
                                                    {count > 1 && (
                                                        <g transform="translate(6, 6)">
                                                            <circle r="5" fill="#0f172a" stroke="white" strokeWidth="1" />
                                                            <text x="0" y="2.5" fontSize="8" fill="white" textAnchor="middle" fontWeight="bold">{count}</text>
                                                        </g>
                                                    )}

                                                    {/* Cargo Pips */}
                                                    {loadedPips > 0 && (
                                                        <g transform="translate(0, -10)">
                                                            {/* Render pips row */}
                                                            {loadedPips <= 4 ? (
                                                                Array.from({ length: loadedPips }).map((_, pipIdx) => (
                                                                    <circle
                                                                        key={pipIdx}
                                                                        cx={(pipIdx - (loadedPips - 1) / 2) * 5}
                                                                        cy="0"
                                                                        r="2"
                                                                        fill="#22c55e" // Green
                                                                        stroke="black"
                                                                        strokeWidth="0.5"
                                                                    />
                                                                ))
                                                            ) : (
                                                                // Condensed view for many units
                                                                <g>
                                                                    <rect x="-8" y="-3" width="16" height="6" rx="2" fill="#22c55e" stroke="black" strokeWidth="0.5" />
                                                                    <text x="0" y="1.5" fontSize="5" fill="black" textAnchor="middle" fontWeight="bold">+{loadedPips}</text>
                                                                </g>
                                                            )}
                                                        </g>
                                                    )}
                                                </g>
                                            );
                                        })}
                                    </g>
                                );
                            };

                            return (
                                <g key={index}>
                                    <path
                                        d={d || ''}
                                        fill={fill}
                                        stroke={stroke}
                                        strokeWidth={strokeWidth}
                                        strokeDasharray={strokeDasharray}
                                        className={`transition-all duration-300 cursor-pointer outline-none ${animationClass}`}
                                        style={{ filter: filterStyle }}
                                        onClick={() => setSelectedRegion(regionName)}
                                        onMouseEnter={() => setHoveredRegion(regionName)}
                                        onMouseLeave={() => setHoveredRegion(null)}
                                        onContextMenu={(e) => {
                                            e.preventDefault();
                                            // Feature: Transport Loading
                                            // If we have selected Land Units, and we right-click an adjacent Sea tile with our Transports:
                                            // We should trigger handleTransportLoad.
                                            // 'isReachable' usually is false for Land -> Sea.

                                            // Check adjacency
                                            const neighbors = board_graph[selectedRegion || ''] || [];
                                            const isNeighbor = neighbors.includes(regionName);

                                            if (selectedRegion && regionName.startsWith('Sea') && isNeighbor) {
                                                // Check for Friendly Transports in Target Sea
                                                const hasTransports = units.some(u => u.region === regionName && u.type === 'Transport' && u.owner === currentTurn);

                                                // Check if we selected LAND units specifically
                                                const hasLandSelection = Object.entries(selectedUnitCounts).some(([type, count]) => {
                                                    const isNaval = ['Destroyer', 'LightCruiser', 'HeavyCruiser', 'Battlecruiser', 'Battleship', 'CoastalSub', 'Submarine', 'Transport'].includes(type);
                                                    const isAir = ['Fighter', 'Bomber'].includes(type);
                                                    return (count as number) > 0 && !isNaval && !isAir;
                                                });

                                                if (hasTransports && hasLandSelection) {
                                                    handleTransportLoad(regionName);
                                                    return;
                                                }
                                            }

                                            if (isReachable) {
                                                handleMoveUnits(regionName);
                                            } else if (currentPhase === 5) {
                                                handlePlaceQueueUnit(regionName);
                                            } else if (aircraftReturnState.active) {
                                                handleAircraftLanding(regionName);
                                            }
                                        }}
                                        pathLength={1}
                                    />
                                    {/* Mountain Texture Overlay */}
                                    {isMountain && (
                                        <path
                                            d={d || ''}
                                            fill="url(#mountain-pattern)"
                                            stroke="none"
                                            className="pointer-events-none"
                                        />
                                    )}
                                    {renderMountainIcon()}
                                    {/* Render units at centroid */}
                                    <g transform={`translate(${centroid[0]}, ${centroid[1]})`} pointerEvents="none">
                                        {renderUnitGroup(idleCounts, false)}
                                        {renderUnitGroup(attackingCounts, true)}

                                        {/* Unmoved Indicator */}
                                        {hasUnmovedUnits && (
                                            <g transform="translate(24, -24)">
                                                <circle r="8" fill="#eab308" stroke="#fef08a" strokeWidth="1" />
                                                <text x="0" y="4" fontSize="10" fill="#422006" textAnchor="middle" fontWeight="bold">!</text>
                                            </g>
                                        )}
                                    </g>
                                </g>
                            );
                        })}

                        {/* Render Combat Arrows */}
                        {/* We need to group units by source->target to draw one arrow per connection */}
                        {(() => {
                            const arrows: Record<string, { source: string, target: string }> = {};
                            units.forEach(u => {
                                if (u.status === 'attacking' && u.targetRegion) {
                                    const key = `${u.region}-${u.targetRegion}`;
                                    if (!arrows[key]) {
                                        arrows[key] = { source: u.region, target: u.targetRegion };
                                    }
                                }
                            });

                            return Object.values(arrows).map((arrow, i) => {
                                const start = centroids[arrow.source];
                                const end = centroids[arrow.target];
                                if (!start || !end) return null;
                                return (
                                    <line
                                        key={i}
                                        x1={start[0]} y1={start[1]}
                                        x2={end[0]} y2={end[1]}
                                        stroke="#ef4444"
                                        strokeWidth="2"
                                        strokeDasharray="5,5"
                                        markerEnd="url(#arrowhead)"
                                        className="animate-pulse"
                                        pointerEvents="none"
                                    />
                                );
                            });
                        })()}
                    </g>
                </svg>
            </div>

            {/* Battle Arena Overlay */}
            {/* Battle Arena Overlay */}
            {showBattle && battleQueue.length > 0 && (
                <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
                    <BattleArena
                        initialAttacker={battleQueue[0].attacker}
                        initialDefender={battleQueue[0].defender}
                        onBattleComplete={handleBattleComplete}
                        onReset={() => {
                            setShowBattle(false);
                            // Any other reset logic? 
                            // The original code didn't have onReset prop usage visible in snippet, 
                            // but BattleArenaProps requires it.
                            // Let's check if handleBattleComplete handles closing?
                            // handleBattleComplete calls setShowBattle(false) inside if not retreat/draw?
                            // Actually the BattleArena calls onReset internally?
                        }}
                        regionName={battleQueue[0].region}
                        isMountain={MOUNTAIN_REGIONS.includes(battleQueue[0].region)}
                        isCity={['Madrid'].includes(battleQueue[0].region)}
                        isSurrounded={(() => {
                            const region = battleQueue[0].region;
                            const neighbors = board_graph[region] || [];
                            const landNeighbors = neighbors.filter(n => !n.startsWith('Sea'));
                            // If any land neighbor is NOT owned by the attacker, it's NOT surrounded.
                            return landNeighbors.every(n => regionOwners[n] === currentTurn);
                        })()}
                    />
                </div>
            )}

            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 text-slate-400 text-sm tracking-widest uppercase pointer-events-none">
                {selectedRegion ? selectedRegion.replace(/_/g, ' ') : 'Select a Territory'}
            </div>

            {/* End Phase Button */}
            {!showBattle && (
                <div className="absolute bottom-8 right-8 z-10">
                    <button
                        onClick={handleEndPhase}
                        className="px-8 py-4 bg-amber-600/90 text-white border border-amber-500/50 rounded-sm hover:bg-amber-500/90 backdrop-blur-sm transition-all shadow-xl uppercase tracking-widest font-bold text-lg"
                    >
                        {currentPhase === 5 ? 'End Turn' : 'End Phase'}
                    </button>
                </div>
            )}

            {/* Phase 1: Unit Purchase UI */}
            {currentPhase === 1 && (
                <div className="absolute right-0 top-0 h-full w-1/3 bg-slate-900/95 border-l border-amber-900/30 p-8 flex flex-col gap-6 backdrop-blur-md shadow-2xl z-20 animate-in slide-in-from-right duration-500">
                    <h2 className="text-3xl text-amber-500 font-bold tracking-widest uppercase border-b border-amber-900/50 pb-4">
                        Purchase Units
                    </h2>

                    {/* Tabs */}
                    <div className="flex gap-2">
                        {(['land', 'naval', 'air'] as const).map(tab => (
                            <button
                                key={tab}
                                onClick={() => setPurchaseTab(tab)}
                                className={`flex-1 py-2 uppercase tracking-wider font-bold text-sm border transition-all ${purchaseTab === tab
                                    ? 'bg-amber-600/20 border-amber-500 text-amber-100'
                                    : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:bg-slate-700/50'
                                    }`}
                            >
                                {tab}
                            </button>
                        ))}
                    </div>

                    {/* Unit Options */}
                    <div className="flex-1 overflow-y-auto flex flex-col gap-3">
                        {purchaseTab === 'land' && (
                            <>
                                {['Infantry', 'Artillery', 'Cavalry'].map(type => (
                                    <button
                                        key={type}
                                        onClick={() => setPurchasedUnit(type as UnitType)}
                                        disabled={!!purchasedUnit && purchasedUnit !== type}
                                        className={`p-4 border rounded-sm flex items-center justify-between transition-all ${purchasedUnit === type
                                            ? 'bg-amber-600/20 border-amber-500 text-amber-100'
                                            : purchasedUnit
                                                ? 'opacity-50 cursor-not-allowed border-slate-800 text-slate-500'
                                                : 'bg-slate-800/30 border-slate-700 text-slate-300 hover:bg-slate-700/50 hover:border-slate-500'
                                            }`}
                                    >
                                        <span className="uppercase font-bold">{type}</span>
                                        {purchasedUnit === type && <div className="w-3 h-3 bg-amber-500 rounded-full shadow-[0_0_10px_rgba(245,158,11,0.8)]" />}
                                    </button>
                                ))}
                                {/* Militia Upgrade */}
                                <button
                                    onClick={() => setPurchasedUnit('Militia Upgrade')}
                                    disabled={
                                        (!!purchasedUnit && purchasedUnit !== 'Militia Upgrade') ||
                                        !units.some(u => u.type === 'Militia' && u.owner === currentTurn)
                                    }
                                    className={`p-4 border rounded-sm flex items-center justify-between transition-all ${purchasedUnit === 'Militia Upgrade'
                                        ? 'bg-amber-600/20 border-amber-500 text-amber-100'
                                        : (!!purchasedUnit || !units.some(u => u.type === 'Militia' && u.owner === currentTurn))
                                            ? 'opacity-50 cursor-not-allowed border-slate-800 text-slate-500'
                                            : 'bg-slate-800/30 border-slate-700 text-slate-300 hover:bg-slate-700/50 hover:border-slate-500'
                                        }`}
                                >
                                    <span className="uppercase font-bold">Militia Upgrade</span>
                                    {purchasedUnit === 'Militia Upgrade' && <div className="w-3 h-3 bg-amber-500 rounded-full shadow-[0_0_10px_rgba(245,158,11,0.8)]" />}
                                </button>
                            </>
                        )}

                        {purchaseTab === 'naval' && (
                            <>
                                {['Destroyer', 'LightCruiser', 'HeavyCruiser', 'Battlecruiser', 'Battleship', 'CoastalSub', 'Submarine', 'Transport'].map(type => (
                                    <button
                                        key={type}
                                        onClick={() => setPurchasedUnit(type as UnitType)}
                                        disabled={!!purchasedUnit && purchasedUnit !== type}
                                        className={`p-4 border rounded-sm flex items-center justify-between transition-all ${purchasedUnit === type
                                            ? 'bg-amber-600/20 border-amber-500 text-amber-100'
                                            : purchasedUnit
                                                ? 'opacity-50 cursor-not-allowed border-slate-800 text-slate-500'
                                                : 'bg-slate-800/30 border-slate-700 text-slate-300 hover:bg-slate-700/50 hover:border-slate-500'
                                            }`}
                                    >
                                        <span className="uppercase font-bold">{type}</span>
                                        {purchasedUnit === type && <div className="w-3 h-3 bg-amber-500 rounded-full shadow-[0_0_10px_rgba(245,158,11,0.8)]" />}
                                    </button>
                                ))}
                            </>
                        )}

                        {purchaseTab === 'air' && (
                            <>
                                {['Fighter', 'Bomber'].map(type => (
                                    <button
                                        key={type}
                                        onClick={() => setPurchasedUnit(type as UnitType)}
                                        disabled={!!purchasedUnit && purchasedUnit !== type}
                                        className={`p-4 border rounded-sm flex items-center justify-between transition-all ${purchasedUnit === type
                                            ? 'bg-amber-600/20 border-amber-500 text-amber-100'
                                            : purchasedUnit
                                                ? 'opacity-50 cursor-not-allowed border-slate-800 text-slate-500'
                                                : 'bg-slate-800/30 border-slate-700 text-slate-300 hover:bg-slate-700/50 hover:border-slate-500'
                                            }`}
                                    >
                                        <span className="uppercase font-bold">{type === 'Bomber' ? 'Medium Bomber' : type}</span>
                                        {purchasedUnit === type && <div className="w-3 h-3 bg-amber-500 rounded-full shadow-[0_0_10px_rgba(245,158,11,0.8)]" />}
                                    </button>
                                ))}
                            </>
                        )}
                    </div>

                    <div className="mt-auto pt-6 border-t border-amber-900/30 flex flex-col gap-4">
                        <div>
                            <div className="text-sm text-slate-400 mb-2 uppercase tracking-wider">Purchased:</div>
                            <div className="text-xl text-amber-100 font-bold uppercase">
                                {purchasedUnit || 'None'}
                            </div>
                        </div>

                        <button
                            onClick={handleEndPhase}
                            disabled={!purchasedUnit}
                            className={`w-full py-4 uppercase tracking-widest font-bold text-lg transition-all ${purchasedUnit
                                ? 'bg-amber-600 text-white hover:bg-amber-500 shadow-lg'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                }`}
                        >
                            Confirm Purchase
                        </button>
                    </div>
                </div>
            )}

            {/* Recruitment Roll Overlay (Phase 5 Start) */}
            {currentPhase === 5 && recruitmentState.active && (!recruitmentState.roll || (recruitmentState.success && !recruitmentState.bonusClaimed)) && (
                <div className="absolute inset-0 z-50 bg-black/90 flex flex-col items-center justify-center animate-in fade-in duration-300">
                    <h2 className="text-4xl text-amber-500 font-bold mb-8 uppercase tracking-widest drop-shadow-[0_0_10px_rgba(245,158,11,0.5)]">
                        Recruitment Phase
                    </h2>

                    {!recruitmentState.roll ? (
                        <div className="flex flex-col items-center gap-6">
                            <p className="text-slate-300 text-xl max-w-md text-center">
                                Roll a D12. If the result is equal to or less than your owned land territories ({recruitmentState.target}), you gain reinforcements.
                            </p>
                            <div className="text-6xl text-slate-500 font-bold border-4 border-slate-700 w-32 h-32 flex items-center justify-center rounded-xl bg-slate-800">
                                ?
                            </div>
                            <button
                                onClick={handleRecruitmentRoll}
                                className="px-8 py-4 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg text-xl transition-all shadow-lg hover:shadow-amber-500/20"
                            >
                                Roll D12
                            </button>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-6 animate-in zoom-in duration-300">
                            <div className={`text-8xl font-black border-4 w-40 h-40 flex items-center justify-center rounded-xl shadow-2xl transition-all ${recruitmentState.isRolling
                                ? 'text-slate-300 border-slate-500 bg-slate-800 shadow-amber-500/10'
                                : recruitmentState.success
                                    ? 'text-emerald-400 border-emerald-500 bg-slate-800 shadow-emerald-500/20'
                                    : 'text-red-500 border-red-500 bg-slate-800 shadow-red-500/20'
                                }`}>
                                {recruitmentState.roll}
                            </div>
                            <h3 className={`text-3xl font-bold uppercase ${recruitmentState.isRolling
                                ? 'text-slate-400 animate-pulse'
                                : recruitmentState.success
                                    ? 'text-emerald-400'
                                    : 'text-red-500'
                                }`}>
                                {recruitmentState.isRolling
                                    ? 'Rolling...'
                                    : recruitmentState.success
                                        ? 'Recruitment Success!'
                                        : 'Recruitment Failed'
                                }
                            </h3>

                            {!recruitmentState.isRolling && (
                                <>
                                    {recruitmentState.success ? (
                                        <div className="flex flex-col items-center gap-4 mt-4 animate-in fade-in slide-in-from-bottom duration-500">
                                            <p className="text-slate-300 text-lg">Choose your reinforcements:</p>
                                            <div className="flex gap-4">
                                                <button
                                                    onClick={() => handleClaimBonus('militia')}
                                                    className="px-6 py-8 bg-slate-800 border border-slate-600 hover:border-emerald-500 hover:bg-slate-700 rounded-lg flex flex-col items-center gap-2 transition-all group"
                                                >
                                                    <div className="flex gap-1">
                                                        <Shield size={32} className="text-slate-400 group-hover:text-emerald-400" />
                                                        <Shield size={32} className="text-slate-400 group-hover:text-emerald-400" />
                                                    </div>
                                                    <span className="font-bold text-slate-200 group-hover:text-white">2 Militia</span>
                                                </button>
                                                <div className="flex items-center text-slate-500 font-bold">OR</div>
                                                <button
                                                    onClick={() => handleClaimBonus('infantry')}
                                                    className="px-6 py-8 bg-slate-800 border border-slate-600 hover:border-emerald-500 hover:bg-slate-700 rounded-lg flex flex-col items-center gap-2 transition-all group"
                                                >
                                                    <User size={32} className="text-slate-400 group-hover:text-emerald-400" />
                                                    <span className="font-bold text-slate-200 group-hover:text-white">1 Infantry</span>
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <button
                                            onClick={() => setRecruitmentState(prev => ({ ...prev, active: false }))} // Close overlay on fail
                                            className="mt-4 px-8 py-3 bg-slate-700 hover:bg-slate-600 text-white font-bold rounded-lg animate-in fade-in"
                                        >
                                            Continue
                                        </button>
                                    )}
                                </>
                            )}
                        </div>
                    )}
                </div>
            )}


            {/* Phase 5 Placement Sidebar */}
            {currentPhase === 5 && (!recruitmentState.active || recruitmentState.roll !== null) && (
                <div className="absolute right-0 top-0 h-full w-1/4 min-w-[300px] bg-slate-900/95 border-l border-amber-900/30 p-6 flex flex-col gap-6 backdrop-blur-md shadow-2xl z-20 animate-in slide-in-from-right duration-500">
                    <h2 className="text-2xl text-amber-500 font-bold tracking-widest uppercase border-b border-amber-900/50 pb-4">
                        Place Units
                    </h2>

                    <div className="flex-1 overflow-y-auto flex flex-col gap-3">
                        {Object.entries(placementQueue).map(([type, count]) => (
                            <button
                                key={type}
                                onClick={() => setSelectedPlacementType(type as UnitType)}
                                className={`p-4 border rounded-sm flex items-center justify-between transition-all ${selectedPlacementType === type
                                    ? 'bg-amber-600/20 border-amber-500 text-amber-100' // Selected
                                    : 'bg-slate-800/30 border-slate-700 text-slate-300 hover:bg-slate-700/50'
                                    }`}
                            >
                                <div className="flex items-center gap-3">
                                    {/* Icon placeholder or reuse getIcon? Hard to call component inside logic. Simple text for now or Icon mapping */}
                                    {/* We can use the text name */}
                                    <span className="font-bold uppercase">{type}</span>
                                </div>
                                <div className="text-xl font-bold bg-slate-900 px-3 py-1 rounded text-amber-500 border border-amber-900/50">
                                    {count}
                                </div>
                            </button>
                        ))}

                        {Object.keys(placementQueue).length === 0 && (
                            <div className="text-slate-500 italic text-center mt-10">
                                No units left to place.
                            </div>
                        )}
                    </div>

                    <div className="mt-auto pt-6 border-t border-amber-900/30">
                        {selectedPlacementType ? (
                            <div className="bg-black/40 p-4 rounded text-center border border-amber-500/30 animate-pulse">
                                <p className="text-amber-100 font-bold mb-1">SELECTED: {selectedPlacementType.toUpperCase()}</p>
                                <p className="text-slate-400 text-sm">Right-click a valid territory to place.</p>
                            </div>
                        ) : (
                            <div className="text-slate-500 text-center text-sm">
                                Select a unit above to place it.
                            </div>
                        )}

                        <button
                            onClick={handleEndPhase}
                            disabled={Object.keys(placementQueue).length > 0}
                            className={`w-full mt-4 py-3 uppercase tracking-widest font-bold text-sm transition-all ${Object.keys(placementQueue).length === 0
                                ? 'bg-amber-600 text-white hover:bg-amber-500 shadow-lg'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                }`}
                        >
                            End Turn
                        </button>
                    </div>
                </div>
            )}

            {/* Old Phase 5 Indicator - REMOVED/REPLACED by Sidebar */}


            {/* Unit Selection Tab */}
            {((selectedRegion && (regionOwners[selectedRegion] === currentTurn || isAttackedEnemyRegion(selectedRegion) || units.some(u => u.region === selectedRegion && u.owner === currentTurn && u.status === 'idle'))) || retreatState.active || aircraftReturnState.active) && !showBattle && (
                <div className="absolute bottom-32 left-1/2 -translate-x-1/2 w-[90%] max-w-4xl bg-slate-900/95 border border-amber-900/50 rounded-lg p-6 flex justify-center gap-8 animate-slide-up backdrop-blur-md shadow-2xl z-20 overflow-x-auto">
                    {['Infantry', 'Militia', 'Cavalry', 'Artillery', 'Fighter', 'Bomber', 'Destroyer', 'LightCruiser', 'HeavyCruiser', 'Battlecruiser', 'Battleship', 'CoastalSub', 'Submarine', 'Transport'].map(type => {
                        const hasUnit = (() => {
                            if (retreatState.active) return retreatState.units.some(u => u.type === type);
                            if (aircraftReturnState.active) return aircraftReturnState.units.some(u => u.type === type);
                            if (!selectedRegion) return false;

                            // Check units in region first (regardless of ownership for selection UI)
                            const unitsInRegion = units.some(u => u.region === selectedRegion && u.type === type && u.status === 'idle' && u.owner === currentTurn);
                            if (unitsInRegion) return true;

                            if (regionOwners[selectedRegion] === currentTurn) {
                                return false; // Already checked above, but safe fallback
                            }
                            if (isAttackedEnemyRegion(selectedRegion)) {
                                return units.some(u => u.targetRegion === selectedRegion && u.type === type && u.status === 'attacking' && u.owner === currentTurn);
                            }
                            return false;
                        })();

                        if (!hasUnit) return null;

                        const Icon = (() => {
                            switch (type) {
                                case 'Infantry': return User;
                                case 'Militia': return Shield;
                                case 'Cavalry': return Swords;
                                case 'Artillery': return Crosshair;
                                case 'Fighter': return Plane;
                                case 'Bomber': return Rocket;
                                case 'Destroyer': return Anchor;
                                case 'LightCruiser': return Ship;
                                case 'HeavyCruiser': return Ship;
                                case 'Battlecruiser': return Ship;
                                case 'Battleship': return Ship;
                                case 'CoastalSub': return Waves;
                                case 'Submarine': return Waves;
                                case 'Transport': return Ship; // Or Anchor? Let's use Ship as in constants.
                                default: return User;
                            }
                        })();

                        const colorClass = type === 'Artillery' || type === 'Bomber' ? 'text-red-400' : 'text-blue-400';
                        const bgClass = type === 'Artillery' || type === 'Bomber' ? 'bg-red-900/40 border-red-800/50' : 'bg-blue-900/40 border-blue-800/50';

                        return (
                            <div key={type} className="flex flex-col items-center gap-3 group min-w-[100px]">
                                <div className={`${bgClass} p-4 rounded border group-hover:border-opacity-100 transition-colors`}>
                                    <Icon size={32} className={colorClass} />
                                </div>
                                <div className="flex items-center gap-2 bg-slate-950/50 rounded border border-slate-800 px-2 py-1">
                                    <button
                                        onClick={() => handleUnitSelectionChange(type as any, -1)}
                                        className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-colors"
                                    >
                                        <Minus size={14} />
                                    </button>
                                    <span className="text-slate-100 font-bold w-6 text-center text-lg font-mono">{selectedUnitCounts[type] || 0}</span>
                                    <button
                                        onClick={() => handleUnitSelectionChange(type as any, 1)}
                                        className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-colors"
                                    >
                                        <Plus size={14} />
                                    </button>
                                    {/* Cancel Button for Attacked Region */}
                                    {selectedRegion && isAttackedEnemyRegion(selectedRegion) && (
                                        <button
                                            onClick={() => handleCancelMove(type as any)}
                                            className="ml-1 p-1 hover:bg-red-900/50 rounded text-red-500 hover:text-red-300 transition-colors"
                                            title="Cancel Move"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>
                                <span className="text-slate-500 text-xs uppercase tracking-widest font-bold">{type}</span>

                                {/* Transport Cargo UI */}
                                {type === 'Transport' && (
                                    <div className="mt-2 flex flex-col gap-1 w-full">
                                        {units.filter(u => u.region === selectedRegion && u.type === 'Transport' && u.owner === currentTurn).map(t => {
                                            const cargo = t.cargo || [];
                                            if (cargo.length === 0) return null;
                                            return (
                                                <div key={t.id} className="flex flex-wrap gap-1 p-1 bg-slate-950/80 border border-slate-700 rounded items-center justify-center">
                                                    {cargo.map(cId => {
                                                        const cUnit = units.find(u => u.id === cId);
                                                        if (!cUnit) return null;
                                                        // Mini Icon Logic
                                                        const CIcon = (() => {
                                                            switch (cUnit.type) {
                                                                case 'Infantry': return User;
                                                                case 'Militia': return Shield;
                                                                case 'Cavalry': return Swords;
                                                                case 'Artillery': return Crosshair;
                                                                default: return User;
                                                            }
                                                        })();
                                                        const isSelected = (selectedUnitCounts[cUnit.type] || 0) > 0;
                                                        return (
                                                            <div
                                                                key={cId}
                                                                className={`relative group/cargo cursor-pointer rounded-full p-0.5 transition-all ${isSelected ? 'bg-emerald-500/20 ring-2 ring-emerald-400' : 'hover:bg-slate-700'}`}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    // Toggle selection: if 0, set to 1. If >0, set to 0? Or just increment?
                                                                    // For unloading, we usually want to select "all of this type" or just 1?
                                                                    // Let's implement toggle logic: If 0 -> 1. If >0 -> 0.
                                                                    // Or better: Cycle 0 -> 1 -> 0. (Since capacity is small).
                                                                    // Actually, handleUnitSelectionChange with delta=1 might be confusing if we don't show the count.
                                                                    // Let's just set selection to 1 if it's 0, or 0 if it's >0.
                                                                    // But handleUnitSelectionChange takes delta.
                                                                    // Let's manually set it via setSelectedUnitCounts for precise control here?
                                                                    // No, reusing logic is safer. But logic handles constraints.
                                                                    // Let's just toggle: if selected > 0, decrement. else increment.
                                                                    const current = selectedUnitCounts[cUnit.type] || 0;
                                                                    handleUnitSelectionChange(cUnit.type, current > 0 ? -1 : 1);
                                                                }}
                                                            >
                                                                <CIcon size={16} className={isSelected ? "text-emerald-300" : "text-emerald-400"} />
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleUnloadCargo(cId, t.id);
                                                                    }}
                                                                    className="absolute -top-2 -right-2 bg-red-600 hover:bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center opacity-0 group-hover/cargo:opacity-100 transition-opacity z-10"
                                                                    title="Unload (Redo)"
                                                                >
                                                                    <X size={10} />
                                                                </button>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
            {/* Victory Overlay */}
            {winner && (
                <div className="absolute inset-0 z-[100] bg-black/95 flex flex-col items-center justify-center animate-in fade-in duration-1000">
                    <div className="flex flex-col items-center gap-8 animate-in zoom-in duration-500 delay-200">
                        <Swords size={128} className={winner === 'nationalist' ? 'text-amber-500' : 'text-purple-500'} />
                        <h1 className="text-8xl font-black uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-b from-white to-slate-500 drop-shadow-2xl">
                            Victory
                        </h1>
                        <h2 className={`text-4xl font-bold uppercase tracking-widest ${winner === 'nationalist' ? 'text-amber-500' : 'text-purple-500'}`}>
                            {winner} Victory
                        </h2>
                        <p className="text-xl text-slate-400 max-w-2xl text-center italic">
                            Mainland Spain has been conquered. The war is over.
                        </p>
                        <button
                            onClick={onLeave}
                            className={`px-12 py-6 text-2xl font-bold uppercase tracking-widest rounded-sm border-2 transition-all hover:scale-105 active:scale-95 ${winner === 'nationalist'
                                    ? 'bg-amber-600 border-amber-500 text-white hover:bg-amber-500 shadow-amber-500/20'
                                    : 'bg-purple-600 border-purple-500 text-white hover:bg-purple-500 shadow-purple-500/20'
                                }`}
                        >
                            Return to Dashboard
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MapBoard;
