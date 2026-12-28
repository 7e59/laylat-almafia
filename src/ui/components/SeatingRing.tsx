import React from 'react';
import type { Player } from '../../engine/types';

interface SeatingRingProps {
  players: Player[];
}

export const SeatingRing: React.FC<SeatingRingProps> = ({ players }) => {
  const count = players.length;
  const size = 340;
  const center = size / 2;
  // Keep inner ring compact enough so radial outer name pills never clip or collide even with 10–16 players
  const ringRadius = count >= 13 ? 106 : count >= 10 ? 102 : 96;
  const labelRadius = count >= 13 ? 142 : count >= 10 ? 138 : 132;
  const circlePx = count >= 13 ? 30 : count >= 10 ? 34 : 38;
  const labelMaxWidth = count >= 13 ? 58 : count >= 10 ? 68 : 82;
  const labelFontSize = count >= 13 ? 10.5 : count >= 10 ? 11 : 12;

  return (
    <div
      className="seating-ring-wrap"
      style={{ maxWidth: 340 }}
      aria-label="مخطط الجلوس الدائري"
    >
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
          r={ringRadius}
          fill="none"
          stroke="rgba(198, 159, 89, 0.24)"
          strokeWidth="1.5"
          strokeDasharray="4 6"
        />
        <circle
          cx={center}
          cy={center}
          r={ringRadius - 28}
          fill="none"
          stroke="rgba(244, 240, 236, 0.05)"
          strokeWidth="1"
        />
      </svg>

      {players.map((player, index) => {
        // Start from top (-90 deg) and move clockwise
        const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);

        const circleX = ((center + ringRadius * cos) / size) * 100;
        const circleY = ((center + ringRadius * sin) / size) * 100;

        // Push name radially outward from the circle center to prevent overlaps
        const labelX = ((center + labelRadius * cos) / size) * 100;
        const labelY = ((center + labelRadius * sin) / size) * 100;

        return (
          <React.Fragment key={player.id}>
            <div
              className="seating-circle"
              style={{
                position: 'absolute',
                left: `${circleX}%`,
                top: `${circleY}%`,
                transform: 'translate(-50%, -50%)',
                width: circlePx,
                height: circlePx,
                borderRadius: circlePx / 2,
                fontSize: count >= 13 ? 12 : 13.5,
              }}
            >
              {player.seatNumber}
            </div>
            <span
              className="seating-name"
              style={{
                position: 'absolute',
                left: `${labelX}%`,
                top: `${labelY}%`,
                transform: 'translate(-50%, -50%)',
                maxWidth: labelMaxWidth,
                fontSize: labelFontSize,
                whiteSpace: 'nowrap',
              }}
            >
              <bdi>{player.name}</bdi>
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
};
