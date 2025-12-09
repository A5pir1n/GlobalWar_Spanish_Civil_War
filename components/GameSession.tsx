import React, { useEffect, useState, useRef } from 'react';
import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';
import { MapBoard } from './MapBoard'; // Will be refactored to accept props
import { GameState, Unit, BattleRequest, RecruitmentState, UnitType } from '../types';
import { INITIAL_ARMY, UNIT_STATS } from '../constants';

// Initial Mock Units (Copied from MapBoard for now, usually should be centralized)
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

const INITIAL_OWNERS: Record<string, 'nationalist' | 'republican' | 'neutral'> = {
    "Galicia_Leon": "nationalist",
    "Chris": "nationalist",
    "West_Andalucia": "nationalist",
    "East_Andalucia": "republican",
    "Madrid": "republican",
    "Catalonia": "republican",
    "Basque": "republican",
    "Upper_Ebro": "republican",
    "Portugal": "neutral",
    "Balearic_Islands": "nationalist",
    "Morocco": "nationalist",
    "France": "neutral",

    // Seas (Owner checks usually require logic, but we can init as neutral)
    "Sea_0": "neutral",
    "Sea_1": "neutral",
    "Sea_2": "neutral",
    "Sea_3": "neutral",
    "Sea_4": "neutral",
    "Sea_5": "neutral",
};

interface GameSessionProps {
    roomId: string;
    playerRole: 'nationalist' | 'republican';
    onLeave: () => void;
}

export const GameSession: React.FC<GameSessionProps> = ({ roomId, playerRole, onLeave }) => {
    const channelRef = useRef<RealtimeChannel | null>(null);

    const [gameState, setGameState] = useState<GameState>({
        units: INITIAL_UNITS,
        regionOwners: INITIAL_OWNERS,
        winner: null,
        currentTurn: 'nationalist', // Nationalist starts
        currentPhase: 1,
        battleQueue: [],
        recruitmentState: { active: false, roll: null, target: 0, success: false, bonusClaimed: false, isRolling: false },
        placementQueue: {},
        startOfTurnOwners: INITIAL_OWNERS, // Initially same
        capturedRegionsThisTurn: [],
        purchasedUnit: null,
        purchaseTab: 'land',
        retreatState: { active: false, units: [], sourceRegion: '' },
        aircraftReturnState: { active: false, units: [], sourceRegion: '' }
    });

    // Subscribe to Room
    useEffect(() => {
        const channel = supabase.channel(`room:${roomId}`, {
            config: {
                broadcast: { self: true }, // receive own broadcasts? usually false, but explicit updates helpful? No, we update optimistic.
            },
        });

        channel
            .on('broadcast', { event: 'GAME_UPDATE' }, (payload) => {
                console.log("Received Update:", payload);
                if (payload.payload) {
                    setGameState(payload.payload as GameState);
                }
            })
            .subscribe((status) => {
                if (status === 'SUBSCRIBED') {
                    console.log(`Joined room ${roomId} as ${playerRole}`);
                    // If we are host (nationalist), we broadcast initial state to ensure late joiners get it?
                    // Broadcast typically doesn't persist.
                    // For now, assume both start with INITIAL.
                    // Ideally, Host sends 'SYNC_REQUEST' or Joiner sends 'SYNC_REQUEST'.
                    if (playerRole === 'republican') {
                        channel.send({
                            type: 'broadcast',
                            event: 'REQUEST_SYNC',
                            payload: {},
                        });
                    }
                }
            });

        // Listen for sync request
        channel.on('broadcast', { event: 'REQUEST_SYNC' }, () => {
            if (playerRole === 'nationalist') {
                console.log("Sending Sync State to Joiner");
                channel.send({
                    type: 'broadcast',
                    event: 'GAME_UPDATE',
                    // We need current state. 
                    // WARNING: stale closure if we use 'gameState' here inside useEffect?
                    // We need a ref or functional update.
                });
            }
        });

        channelRef.current = channel;

        return () => {
            supabase.removeChannel(channel);
        };
    }, [roomId, playerRole]);

    // Independent Effect to handle Sync Respond (using ref to avoid stale state in effect)
    const stateRef = useRef(gameState);
    useEffect(() => { stateRef.current = gameState; }, [gameState]);

    useEffect(() => {
        if (!channelRef.current) return;
        const channel = channelRef.current;

        const sub = channel.on('broadcast', { event: 'REQUEST_SYNC' }, () => {
            if (playerRole === 'nationalist') {
                console.log("Sending Sync State (Ref)");
                channel.send({
                    type: 'broadcast',
                    event: 'GAME_UPDATE',
                    payload: stateRef.current,
                });
            }
        });

        return () => {
            // Unsub local listener if needed? Supabase .on returns ref?
            // Actually .on mutation adds listener. Hard to remove specific without removing channel.
            // We'll rely on channel cleanup.
        };
    }, []); // Run once to attach late listeners? Or just rely on above?

    // Broadcast function
    const broadcastUpdate = (newState: GameState) => {
        setGameState(newState); // Optimistic local update
        if (channelRef.current) {
            channelRef.current.send({
                type: 'broadcast',
                event: 'GAME_UPDATE',
                payload: newState,
            });
        }
    };

    return (
        <div className="relative">
            {/* Role Indicator */}
            <div className="absolute top-4 left-4 z-50 bg-black/80 text-amber-500 p-2 rounded border border-amber-500/50 pointer-events-none">
                Room: <span className="text-white font-mono">{roomId}</span> | You are: <span className="font-bold uppercase">{playerRole}</span>
            </div>

            <MapBoard
                gameState={gameState}
                onUpdateState={broadcastUpdate}
                playerRole={playerRole}
                onLeave={onLeave}
            />
        </div>
    );
};
