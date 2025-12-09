import React from 'react';
import { ArmyComposition, UnitType } from '../types';
import { UNIT_STATS } from '../constants';
import { Button } from './ui/Button';
import { Swords, Shield, Plus, Minus } from 'lucide-react';
import { motion } from 'framer-motion';

interface WarRoomProps {
  attacker: ArmyComposition;
  defender: ArmyComposition;
  setAttacker: React.Dispatch<React.SetStateAction<ArmyComposition>>;
  setDefender: React.Dispatch<React.SetStateAction<ArmyComposition>>;
  onStart: () => void;
}

const UnitRow = ({ 
  type, 
  count, 
  onChange, 
  side 
}: { 
  type: UnitType; 
  count: number; 
  onChange: (val: number) => void;
  side: 'attacker' | 'defender';
}) => {
  const stat = UNIT_STATS[type];
  const colorClass = side === 'attacker' ? 'text-red-400' : 'text-blue-400';
  const borderClass = side === 'attacker' ? 'border-red-900/30' : 'border-blue-900/30';

  return (
    <motion.div 
      initial={{ opacity: 0, x: side === 'attacker' ? -20 : 20 }}
      animate={{ opacity: 1, x: 0 }}
      className={`flex items-center justify-between p-3 bg-slate-900/50 border ${borderClass} mb-2 rounded-sm`}
    >
      <div className="flex flex-col">
        <span className={`font-bold font-mono tracking-widest ${colorClass}`}>
          {stat.name}
        </span>
        <span className="text-xs text-slate-500 font-mono">
          ATK: {stat.attack ?? '-'} | DEF: {stat.defense}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <button 
          onClick={() => onChange(Math.max(0, count - 1))}
          className="p-1 hover:bg-slate-700 rounded text-slate-400 hover:text-white transition-colors"
        >
          <Minus size={16} />
        </button>
        <span className={`font-mono text-xl w-8 text-center font-bold ${count > 0 ? 'text-white' : 'text-slate-600'}`}>
          {count}
        </span>
        <button 
           onClick={() => onChange(count + 1)}
           className="p-1 hover:bg-slate-700 rounded text-slate-400 hover:text-white transition-colors"
        >
          <Plus size={16} />
        </button>
      </div>
    </motion.div>
  );
};

export const WarRoom: React.FC<WarRoomProps> = ({ 
  attacker, defender, setAttacker, setDefender, onStart 
}) => {
  
  const updateArmy = (side: 'attacker' | 'defender', type: UnitType, val: number) => {
    const setter = side === 'attacker' ? setAttacker : setDefender;
    setter(prev => ({ ...prev, [type]: val }));
  };

  const calculatePower = (army: ArmyComposition, type: 'attack' | 'defense') => {
    return Object.entries(army).reduce((total, [key, count]) => {
      const stats = UNIT_STATS[key as UnitType];
      const val = type === 'attack' ? (stats.attack || 0) : stats.defense;
      return total + (val * count); // Rough "power" estimation, not probability
    }, 0);
  };

  const attackerCount = Object.values(attacker).reduce((a, b) => a + b, 0);
  const defenderCount = Object.values(defender).reduce((a, b) => a + b, 0);
  const ready = attackerCount > 0 && defenderCount > 0;

  return (
    <div className="flex flex-col h-full w-full max-w-6xl mx-auto p-4 gap-4">
      <header className="text-center mb-4">
        <h1 className="text-4xl font-bold uppercase tracking-widest text-slate-100">War Room</h1>
        <p className="text-slate-500 font-mono text-sm">Configure forces for simulation</p>
      </header>

      <div className="flex flex-col md:flex-row gap-6 flex-1 overflow-hidden">
        {/* Attacker Panel */}
        <div className="flex-1 bg-slate-800/50 border-t-4 border-red-600 p-4 rounded-b-lg flex flex-col">
          <div className="flex items-center justify-between mb-6 border-b border-slate-700 pb-2">
            <h2 className="text-2xl font-bold text-red-500 flex items-center gap-2">
              <Swords size={24} /> ATTACKER
            </h2>
            <div className="text-right">
              <div className="text-xs text-slate-500">POWER RATING</div>
              <div className="text-xl font-mono text-red-400">{calculatePower(attacker, 'attack')}</div>
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto pr-2">
            {(Object.keys(UNIT_STATS) as UnitType[]).map(type => (
              <UnitRow 
                key={type} 
                type={type} 
                count={attacker[type]} 
                side="attacker"
                onChange={(v) => updateArmy('attacker', type, v)} 
              />
            ))}
          </div>
        </div>

        {/* VS Divider */}
        <div className="flex items-center justify-center md:flex-col">
          <div className="h-full w-px bg-slate-700 hidden md:block"></div>
          <div className="bg-slate-900 p-2 rounded-full border border-slate-700 z-10 my-2">
            <span className="font-bold text-slate-500 text-xs">VS</span>
          </div>
          <div className="h-full w-px bg-slate-700 hidden md:block"></div>
        </div>

        {/* Defender Panel */}
        <div className="flex-1 bg-slate-800/50 border-t-4 border-blue-600 p-4 rounded-b-lg flex flex-col">
          <div className="flex items-center justify-between mb-6 border-b border-slate-700 pb-2">
            <h2 className="text-2xl font-bold text-blue-500 flex items-center gap-2">
              <Shield size={24} /> DEFENDER
            </h2>
            <div className="text-right">
              <div className="text-xs text-slate-500">DEFENSE RATING</div>
              <div className="text-xl font-mono text-blue-400">{calculatePower(defender, 'defense')}</div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto pr-2">
            {(Object.keys(UNIT_STATS) as UnitType[]).map(type => (
              <UnitRow 
                key={type} 
                type={type} 
                count={defender[type]} 
                side="defender"
                onChange={(v) => updateArmy('defender', type, v)} 
              />
            ))}
          </div>
        </div>
      </div>

      <footer className="mt-4 flex justify-center pb-8">
        <Button 
          size="lg" 
          variant={ready ? "danger" : "secondary"} 
          disabled={!ready}
          onClick={onStart}
          className="w-full md:w-auto min-w-[300px]"
        >
          {ready ? "COMMENCE ASSAULT" : "AWAITING DEPLOYMENT"}
        </Button>
      </footer>
    </div>
  );
};