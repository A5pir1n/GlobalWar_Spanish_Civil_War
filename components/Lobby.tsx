import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { Swords, Users } from 'lucide-react';

interface LobbyProps {
    onJoinGame: (roomId: string, playerRole: 'nationalist' | 'republican') => void;
}

export const Lobby: React.FC<LobbyProps> = ({ onJoinGame }) => {
    const [roomId, setRoomId] = useState('');
    const [isJoining, setIsJoining] = useState(false);

    const handleCreateGame = () => {
        // Generate random room ID
        const newRoomId = Math.random().toString(36).substring(2, 8).toUpperCase();
        onJoinGame(newRoomId, 'nationalist'); // Host is Nationalist
    };

    const handleJoinGame = () => {
        if (!roomId) return;
        setIsJoining(true);
        // In a real app we might check if room exists via Presence or Table, 
        // but for Broadcast we just join.
        onJoinGame(roomId, 'republican'); // Joiner is Republican
    };

    return (
        <div className="flex flex-col items-center justify-center w-full h-screen bg-slate-950 font-['Cinzel'] text-amber-100">
            <div className="max-w-md w-full bg-slate-900/80 border border-amber-900/50 p-8 rounded-lg shadow-2xl backdrop-blur-md">
                <div className="flex flex-col items-center mb-10">
                    <Swords size={64} className="text-amber-500 mb-4" />
                    <h1 className="text-4xl font-bold uppercase tracking-widest text-center">
                        Frontline Commander
                    </h1>
                    <p className="text-slate-500 mt-2 uppercase tracking-wide text-sm">Online Multiplayer</p>
                </div>

                <div className="flex flex-col gap-6">
                    <div className="flex flex-col gap-2">
                        <label className="text-sm text-slate-400 uppercase tracking-widest font-bold">Host a Game</label>
                        <button
                            onClick={handleCreateGame}
                            className="w-full py-4 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded shadow-lg transition-all uppercase tracking-wider flex items-center justify-center gap-2"
                        >
                            <Users size={20} />
                            Create New Room
                        </button>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="h-px bg-slate-700 flex-1" />
                        <span className="text-slate-600 text-sm font-bold">OR</span>
                        <div className="h-px bg-slate-700 flex-1" />
                    </div>

                    <div className="flex flex-col gap-2">
                        <label className="text-sm text-slate-400 uppercase tracking-widest font-bold">Join a Game</label>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={roomId}
                                onChange={(e) => setRoomId(e.target.value.toUpperCase())}
                                placeholder="ENTER ROOM ID"
                                className="flex-1 bg-slate-950 border border-slate-700 rounded p-4 text-center text-xl font-mono tracking-widest uppercase text-amber-100 placeholder-slate-700 focus:border-amber-500 focus:outline-none transition-all"
                                maxLength={6}
                            />
                            <button
                                onClick={handleJoinGame}
                                disabled={!roomId || isJoining}
                                className={`px-6 bg-slate-800 border border-slate-600 text-slate-300 font-bold rounded transition-all uppercase tracking-wider ${roomId ? 'hover:bg-slate-700 hover:text-white hover:border-amber-500' : 'opacity-50 cursor-not-allowed'
                                    }`}
                            >
                                Join
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
