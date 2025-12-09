import { useState, useCallback } from 'react';
import { ArmyComposition, GamePhase, RollResult, UnitType, BattleLog } from '../types';
import { UNIT_STATS } from '../constants';

const D12 = () => Math.floor(Math.random() * 12) + 1;

// ... imports

export const useBattle = (
  initialAttacker: ArmyComposition,
  initialDefender: ArmyComposition,
  isMountain: boolean = false,
  isCity: boolean = false,
  isSurrounded: boolean = false
) => {
  const hasArtillery = initialAttacker.Artillery > 0 || initialDefender.Artillery > 0;
  const [phase, setPhase] = useState<GamePhase>(hasArtillery ? 'PHASE_0_FIRST_STRIKE' : 'PHASE_1_ATTACKER_ROLL');
  const [round, setRound] = useState(1);
  const [attackerArmy, setAttackerArmy] = useState(initialAttacker);
  const [defenderArmy, setDefenderArmy] = useState(initialDefender);
  const [hasRetreated, setHasRetreated] = useState(false);

  // ... (state definitions same as before until rolls)
  const [attackerRolls, setAttackerRolls] = useState<RollResult[]>([]);
  const [defenderRolls, setDefenderRolls] = useState<RollResult[]>([]);
  const [pendingDefenderCasualties, setPendingDefenderCasualties] = useState(0);
  const [pendingAttackerCasualties, setPendingAttackerCasualties] = useState(0);
  const [pendingDefenderAirSupHits, setPendingDefenderAirSupHits] = useState(0);
  const [pendingAttackerAirSupHits, setPendingAttackerAirSupHits] = useState(0);
  const [logs, setLogs] = useState<BattleLog[]>([]);

  const addLog = (message: string, type: 'info' | 'danger' | 'success' = 'info') => {
    setLogs(prev => [{ round, message, type }, ...prev]);
  };

  const checkWinCondition = useCallback(() => {
    const attackerCount = Object.values(attackerArmy).reduce((a: number, b: number) => a + b, 0);
    const defenderCount = Object.values(defenderArmy).reduce((a: number, b: number) => a + b, 0);

    if (attackerCount === 0 || defenderCount === 0) {
      setPhase('GAME_OVER');
      return true;
    }
    // Round limit check (Max 3 rounds)
    if (round > 3) {
      setPhase('GAME_OVER');
      setHasRetreated(true); // Forced retreat
      addLog('Combat duration limit reached! Attacker must retreat.', 'info');
      return true;
    }
    return false;
  }, [attackerArmy, defenderArmy, round]);

  const resolveFirstStrike = useCallback(() => {
    // ... (Same First Strike Logic)
    const atkRolls: RollResult[] = [];
    const defRolls: RollResult[] = [];
    let atkHits = 0;
    let defHits = 0;

    // Attacker Artillery
    const atkArtCount = attackerArmy.Artillery;
    if (atkArtCount > 0) {
      const stats = UNIT_STATS.Artillery;
      for (let i = 0; i < atkArtCount; i++) {
        const roll = D12();
        // Terrain Modifiers for Artillery Bombardment? 
        // Typically modifiers apply to standard combat steps. 
        // Let's assume standard rules apply here too? 
        // User rule: "Mountain gives all attacking land units a -1 effect."
        // Artillery is land unit.
        let attackStat = stats.attack || 0;

        let modifier = 0;
        // Mountain Penalty
        if (isMountain) modifier = -1;

        // City Penalty? (User only mentioned Cavalry -2).
        // So just -1 for Mountain.

        attackStat = Math.max(1, attackStat + modifier);

        const isHit = roll <= attackStat;
        if (isHit) atkHits++;
        atkRolls.push({
          id: `fs-atk-${round}-Artillery-${i}-${Math.random()}`,
          unitType: 'Artillery',
          roll,
          targetStats: attackStat, // Log modified stat
          isHit
        });
      }
    }
    // ... (rest of first strike same, maybe need to apply modifiers to subs? No terrain mentions for subs yet)

    // Attacker Submarines
    if (defenderArmy.Destroyer === 0) {
      ['CoastalSub', 'Submarine'].forEach(type => {
        // ... logic
        // Assume no terrain penalties for naval units explicitly mentioned yet for land/city battles
        // Actually, Subs don't attack land cities usually. But if it's a port attack?
        // Let's keep naval simpler for now unless specified.
        // Just copying existing logic for now.
        const count = attackerArmy[type as UnitType];
        if (count > 0) {
          const stats = UNIT_STATS[type as UnitType];
          for (let i = 0; i < count; i++) {
            const roll = D12();
            if (roll <= (stats.attack || 0)) atkHits++;
            atkRolls.push({
              id: `fs-atk-${round}-${type}-${i}-${Math.random()}`,
              unitType: type as UnitType,
              roll,
              targetStats: stats.attack,
              isHit: roll <= (stats.attack || 0)
            });
          }
        }
      });
    }

    // Defender First Strike (Artillery)
    if (defenderArmy.Artillery > 0) {
      // ...
      const count = defenderArmy.Artillery;
      const stats = UNIT_STATS.Artillery;
      for (let i = 0; i < count; i++) {
        const roll = D12();
        let defenseStat = stats.defense;

        // Defender Modifiers
        if (isSurrounded) {
          defenseStat -= 1;
        } else if (isCity) {
          // City gives infantry +1, not artillery usually?
          // "city gives infantry units a +1 bonus"
        }

        if (roll <= Math.max(1, defenseStat)) defHits++;
        defRolls.push({
          id: `fs-def-${round}-Artillery-${i}-${Math.random()}`,
          unitType: 'Artillery',
          roll,
          targetStats: defenseStat,
          isHit: roll <= Math.max(1, defenseStat)
        });
      }
    }

    // Defender Subs...
    if (attackerArmy.Destroyer === 0) {
      // ... existing logic
      ['CoastalSub', 'Submarine'].forEach(type => {
        const count = defenderArmy[type as UnitType];
        if (count > 0) {
          const stats = UNIT_STATS[type as UnitType];
          for (let i = 0; i < count; i++) {
            const roll = D12();
            let defStat = stats.defense;
            if (isSurrounded) defStat -= 1; // "all defending units receive a -1 Defense penalty"
            const isHit = roll <= Math.max(1, defStat);
            if (isHit) defHits++;
            defRolls.push({
              id: `fs-def-${round}-${type}-${i}-${Math.random()}`,
              unitType: type as UnitType,
              roll,
              targetStats: defStat,
              isHit
            });
          }
        }
      });
    }

    setAttackerRolls(atkRolls);
    setDefenderRolls(defRolls);

    const defenderCount = Object.values(defenderArmy).reduce((a: number, b: number) => a + b, 0);
    const attackerCount = Object.values(attackerArmy).reduce((a: number, b: number) => a + b, 0);

    const actualAtkHits = Math.min(atkHits, defenderCount);
    const actualDefHits = Math.min(defHits, attackerCount);

    setPendingDefenderCasualties(prev => prev + actualAtkHits);
    setPendingAttackerCasualties(prev => prev + actualDefHits);

    if (atkHits > 0 || defHits > 0) {
      addLog(`First Strike! Attacker: ${atkHits} hits, Defender: ${defHits} hits.`, 'danger');
    } else {
      addLog(`First Strike barrage missed completely.`, 'info');
    }

    setPhase('PHASE_0_FIRST_STRIKE_ALLOCATION');
  }, [attackerArmy, defenderArmy, round, isMountain, isCity, isSurrounded]);

  const rollForAttacker = useCallback(() => {
    setDefenderRolls([]);
    const rolls: RollResult[] = [];
    let hits = 0;

    Object.entries(attackerArmy).forEach(([type, count]) => {
      const stats = UNIT_STATS[type as UnitType];
      if (stats.attack === null) return;
      if (type === 'Artillery' && round === 1) return;

      for (let i = 0; i < count; i++) {
        const roll = D12();
        let attackStat = stats.attack as number;

        // --- Modifiers Logic ---
        // Rule: "effects are NON-CUMULATIVE... largest effect"
        const modifiers: number[] = [0];

        // 1. Mountain Penalty (Land Units)
        const isLand = ['Infantry', 'Militia', 'Cavalry', 'Artillery'].includes(type);
        if (isMountain && isLand) {
          modifiers.push(-1);
        }

        // 2. City Penalty (Cavalry)
        if (isCity && type === 'Cavalry') {
          modifiers.push(-2);
        }

        // Take largest magnitude negative (minimum value)
        const finalModifier = Math.min(...modifiers);

        attackStat = Math.max(1, attackStat + finalModifier);

        const isHit = roll <= attackStat;
        const isAirSup = round === 1 && type === 'Fighter' && isHit;

        if (isHit) hits++;
        rolls.push({
          id: `atk-${round}-${type}-${i}-${Math.random()}`,
          unitType: type as UnitType,
          roll,
          targetStats: attackStat,
          isHit,
          isAirSuperiority: isAirSup
        });
      }
    });

    setAttackerRolls(rolls);
    // ... (rest of function same: cap hits, set phase)
    const defenderCount = Object.values(defenderArmy).reduce((a: number, b: number) => a + b, 0);
    const actualHits = Math.min(hits, defenderCount);
    const airSupHits = rolls.filter(r => r.isAirSuperiority).length;

    setPendingDefenderCasualties(prev => prev + actualHits);
    setPendingDefenderAirSupHits(prev => prev + airSupHits);

    if (hits > 0) addLog(`Attacker scored ${hits} hits!`, 'danger');
    else addLog(`Attacker missed completely!`, 'info');

    setPhase('PHASE_2_DEFENDER_ROLL');
  }, [attackerArmy, defenderArmy, round, isMountain, isCity]);

  const rollForDefender = useCallback(() => {
    const rolls: RollResult[] = [];
    let hits = 0;

    Object.entries(defenderArmy).forEach(([type, count]) => {
      const stats = UNIT_STATS[type as UnitType];
      if (type === 'Artillery' && round === 1) return;

      for (let i = 0; i < count; i++) {
        const roll = D12();
        let defenseStat = stats.defense as number;

        // --- Modifiers Logic ---
        if (isSurrounded) {
          // Surrounded: All units -1 Defense. Bonuses negated.
          defenseStat -= 1;
        } else {
          // Not Surrounded
          if (isCity) {
            // City Bonus: Infantry/Militia +1
            if (['Infantry', 'Militia'].includes(type)) {
              defenseStat += 1;
            }
          }
        }

        defenseStat = Math.max(1, defenseStat);

        const isHit = roll <= defenseStat;
        const isAirSup = round === 1 && type === 'Fighter' && isHit;

        if (isHit) hits++;
        rolls.push({
          id: `def-${round}-${type}-${i}-${Math.random()}`,
          unitType: type as UnitType,
          roll,
          targetStats: defenseStat,
          isHit,
          isAirSuperiority: isAirSup
        });
      }
    });

    setDefenderRolls(rolls);
    // ... (rest of function same)
    const attackerCount = Object.values(attackerArmy).reduce((a: number, b: number) => a + b, 0);
    const actualHits = Math.min(hits, attackerCount);
    const airSupHits = rolls.filter(r => r.isAirSuperiority).length;

    setPendingAttackerCasualties(prev => prev + actualHits);
    setPendingAttackerAirSupHits(prev => prev + airSupHits);

    if (hits > 0) addLog(`Defender returned fire with ${hits} hits!`, 'danger');
    else addLog(`Defender missed completely!`, 'info');

    setPhase('PHASE_3_ALLOCATION');
  }, [defenderArmy, attackerArmy, round, isCity, isSurrounded]);

  // ... (removeUnit, finishAllocation same)
  const removeUnit = useCallback((side: 'attacker' | 'defender', type: UnitType) => {
    if (phase !== 'PHASE_3_ALLOCATION' && phase !== 'PHASE_0_FIRST_STRIKE_ALLOCATION') return;

    // ... (logic same as before)
    if (side === 'attacker') {
      if (pendingAttackerCasualties <= 0 || attackerArmy[type] <= 0) return;
      const totalAircraft = attackerArmy.Fighter + attackerArmy.Bomber;
      if (pendingAttackerAirSupHits > 0 && totalAircraft > 0) {
        if (type !== 'Fighter' && type !== 'Bomber') {
          alert("Air Superiority! You must assign casualties to aircraft first.");
          return;
        }
        setPendingAttackerAirSupHits(prev => prev - 1);
      }
      setAttackerArmy(prev => ({ ...prev, [type]: prev[type] - 1 }));
      setPendingAttackerCasualties(prev => prev - 1);
    } else {
      if (pendingDefenderCasualties <= 0 || defenderArmy[type] <= 0) return;
      const totalAircraft = defenderArmy.Fighter + defenderArmy.Bomber;
      if (pendingDefenderAirSupHits > 0 && totalAircraft > 0) {
        if (type !== 'Fighter' && type !== 'Bomber') {
          alert("Air Superiority! You must assign casualties to aircraft first.");
          return;
        }
        setPendingDefenderAirSupHits(prev => prev - 1);
      }
      setDefenderArmy(prev => ({ ...prev, [type]: prev[type] - 1 }));
      setPendingDefenderCasualties(prev => prev - 1);
    }
  }, [attackerArmy, defenderArmy, pendingAttackerCasualties, pendingDefenderCasualties, phase]);

  const finishAllocation = useCallback(() => {
    if (pendingAttackerCasualties > 0 || pendingDefenderCasualties > 0) return;
    if (checkWinCondition()) return;
    if (phase === 'PHASE_0_FIRST_STRIKE_ALLOCATION') {
      setPhase('PHASE_1_ATTACKER_ROLL');
      return;
    }
    setPhase('PHASE_4_DECISION');
  }, [pendingAttackerCasualties, pendingDefenderCasualties, checkWinCondition, phase]);

  const nextRound = useCallback(() => {
    setRound(prev => prev + 1);
    setAttackerRolls([]);
    setDefenderRolls([]);
    setPhase('PHASE_1_ATTACKER_ROLL');
    addLog(`Round ${round + 1} commencing...`, 'info');
  }, [round]);

  const retreat = useCallback(() => {
    setPhase('GAME_OVER');
    setHasRetreated(true);
    addLog('Attacker retreated from the battlefield.', 'info');
  }, []);

  return {
    phase,
    round,
    attackerArmy,
    defenderArmy,
    attackerRolls,
    defenderRolls,
    pendingAttackerCasualties,
    pendingDefenderCasualties,
    pendingAttackerAirSupHits,
    pendingDefenderAirSupHits,
    logs,
    rollForAttacker,
    rollForDefender,
    removeUnit,
    finishAllocation,
    nextRound,
    retreat,
    resolveFirstStrike
  };
};
