import React from 'react';
import type { Player } from '../../engine/types';

interface SeatingRingProps {
  players: Player[];
}

export const SeatingRing: React.FC<SeatingRingProps> = ({ players }) => {
  const count = players.length;
  const size = 304;
  const center = size / 2;
  const radius = count > 12 ? 114 : 108;

  return (
    <div className="seating-ring-wrap" aria-label="مخطط الجلوس الدائري">
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${size} ${size}`}
        style={{ position: 'absolute', inset: 0 }}
        aria-hidden="true"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="rgba(198, 159, 89, 0.24)"
          strokeWidth="1.5"
          strokeDasharray="4 6"
        />
        <circle
          cx={center}
          cy={center}
          r={radius - 32}
          fill="none"
          stroke="rgba(244, 240, 236, 0.05)"
          strokeWidth="1"
        />
      </svg>

      {players.map((player, index) => {
        // Start from top (-90 deg) and move clockwise
        const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
        const xPct = ((center + radius * Math.cos(angle)) / size) * 100;
        const yPct = ((center + radius * Math.sin(angle)) / size) * 100;

        return (
          <div
            key={player.id}
            className="seating-node"
            style={{
              left: `${xPct}%`,
              top: `${yPct}%`,
            }}
          >
            <div className="seating-circle">{player.seatNumber}</div>
            <span className="seating-name">
              <bdi>{player.name}</bdi>
            </span>
          </div>
        );
      })}
    </div>
  );
};
