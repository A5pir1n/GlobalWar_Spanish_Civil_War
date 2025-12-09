import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArmyComposition, UnitType, RollResult } from '../types';
import { UNIT_STATS } from '../constants';
import { useBattle } from '../hooks/useBattle';
import { Button } from './ui/Button';
// 1. Add the specific unit icons to the import
import { Shield, Swords, Skull, AlertCircle, Users, Target, Plane, Bomb, Anchor, Ship, Waves } from 'lucide-react';

// 2. Create the mapping object
const UNIT_ICONS: Record<string, React.ElementType> = {
  Users: Users,     // Militia
  Shield: Shield,   // Infantry
  Swords: Swords,   // Cavalry (Reuse Swords)
  Target: Target,   // Artillery
  Plane: Plane,     // Fighter
  Bomb: Bomb,       // Bomber
  Anchor: Anchor,   // Destroyer
  Ship: Ship,       // Cruisers, Battleship
  Waves: Waves,     // Submarines
};


export interface BattleArenaProps {
  initialAttacker: ArmyComposition;
  initialDefender: ArmyComposition;
  onReset: () => void;
  onBattleComplete: (survivingAttacker: ArmyComposition, survivingDefender: ArmyComposition, winner: 'attacker' | 'defender' | 'draw' | 'retreat') => void;
  regionName: string;
  isMountain?: boolean;
  isCity?: boolean;
  isSurrounded?: boolean;
}

const Die: React.FC<{ result: RollResult; delay: number }> = ({ result, delay }) => {
  const isCrit = result.roll === 1; // Optional flavor

  return (
    <motion.div
      initial={{ scale: 0, rotate: 180, opacity: 0 }}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={{
        type: 'spring',
        stiffness: 260,
        damping: 20,
        delay: delay
      }}
      className={`
        relative w-12 h-12 flex items-center justify-center rounded-lg font-mono text-xl font-bold border-2 shadow-lg
        ${result.isHit
          ? result.isAirSuperiority
            ? 'bg-cyan-600 text-white border-cyan-400 shadow-[0_0_15px_rgba(8,145,178,0.6)] z-10'
            : 'bg-war-red text-white border-red-400 shadow-[0_0_15px_rgba(239,68,68,0.6)] z-10'
          : 'bg-slate-800 text-slate-500 border-slate-700'
        }
      `}
    >
      {result.roll}
      {result.isHit && (
        <motion.div
          initial={{ opacity: 0, scale: 1.5 }}
          animate={{ opacity: 1, scale: 1 }}
          className="absolute inset-0 border-2 border-yellow-400 rounded-lg animate-ping"
        />
      )}
    </motion.div>
  );
};

interface UnitCardProps {
  type: UnitType;
  count: number;
  side: 'attacker' | 'defender';
  canRemove: boolean;
  onRemove: () => void;
}

const UnitCard: React.FC<UnitCardProps> = ({
  type,
  count,
  side,
  canRemove,
  onRemove
}) => {
  const stat = UNIT_STATS[type];
  const isDefender = side === 'defender';
  const baseColor = isDefender ? 'text-blue-400' : 'text-red-400';

  // 3. Resolve the icon component
  const IconComponent = UNIT_ICONS[stat.icon] || Shield;

  const borderColor = canRemove
    ? (isDefender ? 'border-red-500 animate-pulse bg-red-900/20' : 'border-blue-500 animate-pulse bg-blue-900/20')
    : 'border-slate-800 bg-slate-800/40';

  if (count === 0) return null;

  return (
    <motion.button
      layout
      whileTap={canRemove ? { scale: 0.95 } : {}}
      onClick={canRemove ? onRemove : undefined}
      disabled={!canRemove}
      className={`
        flex items-center justify-between p-3 border rounded mb-2 w-full transition-all group
        ${borderColor}
        ${canRemove ? 'cursor-pointer hover:bg-slate-700' : 'cursor-default'}
      `}
    >
      <div className="flex items-center gap-4">
        {/* 4. Render the Icon with a nice background container */}
        <div className={`
          p-2.5 rounded-md bg-slate-950 border border-slate-700 
          ${baseColor} shadow-sm group-hover:border-slate-500 transition-colors
        `}>
          <IconComponent size={20} strokeWidth={2.5} />
        </div>

        <div className="flex flex-col items-start">
          <span className="font-bold text-sm tracking-widest text-slate-200 uppercase">
            {stat.name}
          </span>
          <span className="text-xs text-slate-500 font-mono">
            {isDefender ? `DEF ${stat.defense}` : `ATK ${stat.attack ?? '-'}`}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {canRemove && <Skull size={18} className="text-red-500/50 animate-pulse" />}
        <span className="text-2xl font-mono font-bold text-white bg-slate-900 px-3 py-1 rounded border border-slate-700">
          {count}
        </span>
      </div>
    </motion.button>
  );
};

export const BattleArena: React.FC<BattleArenaProps> = ({
  initialAttacker,
  initialDefender,
  onReset,
  onBattleComplete,
  regionName,
  isMountain = false,
  isCity = false,
  isSurrounded = false
}) => {
  const {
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
  } = useBattle(initialAttacker, initialDefender, isMountain, isCity, isSurrounded);

  // Auto-advance phase if allocation is done but phase is still allocation
  useEffect(() => {
    if ((phase === 'PHASE_3_ALLOCATION' || phase === 'PHASE_0_FIRST_STRIKE_ALLOCATION') && pendingAttackerCasualties === 0 && pendingDefenderCasualties === 0) {
      finishAllocation();
    }
  }, [pendingAttackerCasualties, pendingDefenderCasualties, phase, finishAllocation]);

  const attackerCount = Object.values(attackerArmy).reduce((a: number, b: number) => a + b, 0);
  const defenderCount = Object.values(defenderArmy).reduce((a: number, b: number) => a + b, 0);

  const attackerWon = defenderCount === 0 && attackerCount > 0;
  const defenderWon = attackerCount === 0; // Defender wins if attacker is wiped out (even if mutual destruction usually favors defender)

  return (
    <div className="flex flex-col h-screen max-h-screen overflow-hidden bg-slate-950">

      {/* HUD Header */}
      <header className="flex-none h-16 border-b border-slate-800 bg-slate-900/80 backdrop-blur flex items-center justify-between px-6 z-20">
        <div className="flex items-center gap-4">
          <div className="px-3 py-1 bg-slate-800 border border-slate-700 rounded text-slate-300 font-mono text-sm">
            ROUND <span className="text-white font-bold text-lg">{round}</span>
          </div>
          <div className="flex items-center gap-2">
            {phase === 'PHASE_0_FIRST_STRIKE' && <span className="text-amber-500 font-bold animate-pulse">ARTILLERY BARRAGE INBOUND...</span>}
            {phase === 'PHASE_0_FIRST_STRIKE_ALLOCATION' && <span className="text-red-500 font-bold animate-pulse">FIRST STRIKE CASUALTIES</span>}
            {phase === 'PHASE_1_ATTACKER_ROLL' && <span className="text-red-400 font-bold animate-pulse">ATTACKER ROLLING...</span>}
            {phase === 'PHASE_2_DEFENDER_ROLL' && <span className="text-blue-400 font-bold animate-pulse">DEFENDER RETURNING FIRE...</span>}
            {phase === 'PHASE_3_ALLOCATION' && <span className="text-yellow-500 font-bold animate-pulse">CASUALTIES DETECTED</span>}
            {phase === 'PHASE_4_DECISION' && <span className="text-white font-bold">AWAITING ORDERS</span>}
          </div>
        </div>

        {/* Simple Log Ticker */}
        <div className="hidden md:flex flex-col items-end overflow-hidden max-h-12 w-96">
          <AnimatePresence mode='popLayout'>
            {logs.slice(0, 2).map((log, idx) => (
              <motion.span
                key={`${log.round}-${idx}-${log.message}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`text-xs font-mono mb-1 ${log.type === 'danger' ? 'text-red-400' :
                  log.type === 'success' ? 'text-green-400' : 'text-slate-400'
                  }`}
              >
                [R{log.round}] {log.message}
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      </header>

      {/* Main Battlefield */}
      <main className="flex-1 flex overflow-hidden relative">

        {/* Attacker Zone */}
        <section className={`flex-1 flex flex-col border-r border-slate-800 transition-colors duration-500 ${phase === 'PHASE_1_ATTACKER_ROLL' || phase === 'PHASE_0_FIRST_STRIKE' ? 'bg-red-900/5' : ''}`}>
          <div className="p-4 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
            <h2 className="text-red-500 font-bold flex items-center gap-2"><Swords size={18} /> ATTACK FORCE</h2>
            <span className="font-mono text-2xl text-red-500">{attackerCount}</span>
          </div>

          {/* Unit List */}
          <div className="flex-1 overflow-y-auto p-4">
            {pendingAttackerCasualties > 0 && (
              <div className="mb-4 p-3 bg-red-900/20 border border-red-500/50 rounded flex flex-col gap-1 animate-pulse">
                <div className="flex items-center gap-3">
                  <AlertCircle className="text-red-500" />
                  <span className="text-red-200 text-sm font-bold">TAKE {pendingAttackerCasualties} CASUALTIES</span>
                </div>
                {pendingAttackerAirSupHits > 0 && (
                  <div className="text-cyan-400 text-xs font-mono ml-8">
                    * {pendingAttackerAirSupHits} MUST BE AIRCRAFT (Air Superiority)
                  </div>
                )}
              </div>
            )}
            <AnimatePresence>
              {(Object.keys(UNIT_STATS) as UnitType[]).map(type => (
                <UnitCard
                  key={type}
                  type={type}
                  count={attackerArmy[type]}
                  side="attacker"
                  canRemove={pendingAttackerCasualties > 0 && attackerArmy[type] > 0}
                  onRemove={() => removeUnit('attacker', type)}
                />
              ))}
            </AnimatePresence>
          </div>

          {/* Dice Tray */}
          <div className="h-1/3 border-t border-slate-800 bg-slate-900/30 p-4 relative overflow-y-auto">
            <div className="absolute top-2 left-2 text-xs text-slate-600 font-mono uppercase">Attack Rolls</div>
            <div className="flex flex-wrap gap-2 mt-4 content-start">
              {attackerRolls.map((roll, i) => (
                <Die key={roll.id} result={roll} delay={i * 0.05} />
              ))}
            </div>
          </div>
        </section>

        {/* Defender Zone */}
        <section className={`flex-1 flex flex-col transition-colors duration-500 ${phase === 'PHASE_2_DEFENDER_ROLL' || phase === 'PHASE_0_FIRST_STRIKE' ? 'bg-blue-900/5' : ''}`}>
          <div className="p-4 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
            <h2 className="text-blue-500 font-bold flex items-center gap-2"><Shield size={18} /> DEFENSE FORCE</h2>
            <span className="font-mono text-2xl text-blue-500">{defenderCount}</span>
          </div>

          {/* Unit List */}
          <div className="flex-1 overflow-y-auto p-4">
            {pendingDefenderCasualties > 0 && (
              <div className="mb-4 p-3 bg-blue-900/20 border border-blue-500/50 rounded flex flex-col gap-1 animate-pulse">
                <div className="flex items-center gap-3">
                  <AlertCircle className="text-blue-500" />
                  <span className="text-blue-200 text-sm font-bold">TAKE {pendingDefenderCasualties} CASUALTIES</span>
                </div>
                {pendingDefenderAirSupHits > 0 && (
                  <div className="text-cyan-400 text-xs font-mono ml-8">
                    * {pendingDefenderAirSupHits} MUST BE AIRCRAFT (Air Superiority)
                  </div>
                )}
              </div>
            )}
            <AnimatePresence>
              {(Object.keys(UNIT_STATS) as UnitType[]).map(type => (
                <UnitCard
                  key={type}
                  type={type}
                  count={defenderArmy[type]}
                  side="defender"
                  canRemove={pendingDefenderCasualties > 0 && defenderArmy[type] > 0}
                  onRemove={() => removeUnit('defender', type)}
                />
              ))}
            </AnimatePresence>
          </div>

          {/* Dice Tray */}
          <div className="h-1/3 border-t border-slate-800 bg-slate-900/30 p-4 relative overflow-y-auto">
            <div className="absolute top-2 left-2 text-xs text-slate-600 font-mono uppercase">Defense Rolls</div>
            <div className="flex flex-wrap gap-2 mt-4 content-start">
              {defenderRolls.map((roll, i) => (
                <Die key={roll.id} result={roll} delay={i * 0.05} />
              ))}
            </div>
          </div>
        </section>

      </main>

      {/* Control Footer */}
      <footer className="flex-none p-6 border-t border-slate-800 bg-slate-900 flex justify-center items-center gap-4 z-30">

        {phase === 'PHASE_0_FIRST_STRIKE' && (
          <Button size="lg" variant="danger" onClick={resolveFirstStrike} className="w-full max-w-md shadow-lg shadow-amber-900/20 border-amber-500 text-amber-500 hover:bg-amber-900/20">
            FIRE ARTILLERY BARRAGE
          </Button>
        )}

        {phase === 'PHASE_1_ATTACKER_ROLL' && (
          <Button size="lg" variant="danger" onClick={rollForAttacker} className="w-full max-w-md shadow-lg shadow-red-900/20">
            ROLL ATTACK (D12)
          </Button>
        )}

        {phase === 'PHASE_2_DEFENDER_ROLL' && (
          <Button size="lg" variant="primary" onClick={rollForDefender} className="w-full max-w-md shadow-lg shadow-blue-900/20">
            ROLL DEFENSE (D12)
          </Button>
        )}

        {(phase === 'PHASE_3_ALLOCATION' || phase === 'PHASE_0_FIRST_STRIKE_ALLOCATION') && (
          <div className="text-slate-400 font-mono text-sm animate-pulse">
            COMMANDERS: RESOLVE CASUALTIES TO PROCEED
          </div>
        )}

        {phase === 'PHASE_4_DECISION' && (
          <div className="flex gap-4 w-full max-w-xl">
            <Button variant="secondary" onClick={retreat} className="flex-1">
              RETREAT
            </Button>
            <Button variant="danger" onClick={nextRound} className="flex-1">
              PRESS THE ATTACK
            </Button>
          </div>
        )}

        {phase === 'GAME_OVER' && (
          <div className="flex flex-col items-center gap-4 w-full">
            <div className="text-3xl font-bold uppercase tracking-widest mb-2">
              {attackerWon ? <span className="text-red-500">ATTACKER VICTORY</span> :
                defenderWon ? <span className="text-blue-500">DEFENDER VICTORY</span> :
                  <span className="text-slate-400">DRAW / RETREAT</span>}
            </div>
            <Button variant="ghost" onClick={() => {
              // Determine winner or retreat
              let winner: 'attacker' | 'defender' | 'draw' | 'retreat' = 'draw';
              if (phase === 'GAME_OVER' && logs.some(l => l.message.includes('retreated'))) {
                winner = 'retreat';
              } else if (attackerWon) {
                winner = 'attacker';
              } else if (defenderWon) {
                winner = 'defender';
              }

              onBattleComplete(attackerArmy, defenderArmy, winner);
              onReset();
            }}>
              RETURN TO WAR ROOM
            </Button>
          </div>
        )}
      </footer>
    </div>
  );
};
