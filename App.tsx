import React, { useState } from 'react';
import { Lobby } from './components/Lobby';
import { GameSession } from './components/GameSession';

const App: React.FC = () => {
  const [currentRoomId, setCurrentRoomId] = useState<string | null>(null);
  const [playerRole, setPlayerRole] = useState<'nationalist' | 'republican'>('nationalist');

  const handleJoinGame = (roomId: string, role: 'nationalist' | 'republican') => {
    setCurrentRoomId(roomId);
    setPlayerRole(role);
  };

  const handleLeaveGame = () => {
    setCurrentRoomId(null);
  };

  return (
    <div className="w-full h-screen bg-slate-900 overflow-hidden">
      {!currentRoomId ? (
        <Lobby onJoinGame={handleJoinGame} />
      ) : (
        <GameSession
          roomId={currentRoomId}
          playerRole={playerRole}
          onLeave={handleLeaveGame}
        />
      )}
    </div>
  );
};

export default App;
