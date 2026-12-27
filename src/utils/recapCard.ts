import { APP_CONFIG } from '../config/app';
import type { GameAward } from '../engine/awards';
import { ROLES } from '../engine/roles';
import type { Player, WinnerInfo } from '../engine/types';

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Generates an offline Dark Mafia RTL PNG recap card via HTML5 Canvas.
 */
export async function generateRecapPngBlob(params: {
  winner: WinnerInfo;
  players: Player[];
  roundsPlayed: number;
  awards: GameAward[];
}): Promise<Blob | null> {
  const { winner, players, roundsPlayed, awards } = params;

  const width = 1080;
  const rows = Math.ceil(players.length / 2);
  const awardsHeight = awards.length > 0 ? 110 + awards.length * 76 : 0;
  const height = Math.max(1220, 560 + rows * 92 + awardsHeight + 120);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const fontFamily = "'IBM Plex Sans Arabic', system-ui, -apple-system, sans-serif";

  // Background
  ctx.fillStyle = '#0d0c0e';
  ctx.fillRect(0, 0, width, height);

  // Subtle top crimson radial glow
  const glow = ctx.createRadialGradient(width / 2, 160, 20, width / 2, 160, 420);
  glow.addColorStop(0, 'rgba(200, 55, 55, 0.22)');
  glow.addColorStop(1, 'rgba(13, 12, 14, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, 560);

  // Outer brass frame
  drawRoundRect(ctx, 36, 36, width - 72, height - 72, 28);
  ctx.strokeStyle = 'rgba(198, 159, 89, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Brand header
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c69f59';
  ctx.font = `600 34px ${fontFamily}`;
  ctx.fillText(APP_CONFIG.name, width / 2, 114);

  // Winner Banner
  drawRoundRect(ctx, 76, 150, width - 152, 210, 24);
  ctx.fillStyle =
    winner.type === 'mafia'
      ? 'rgba(200, 55, 55, 0.16)'
      : winner.type === 'citizens'
      ? 'rgba(79, 154, 111, 0.16)'
      : 'rgba(198, 159, 89, 0.16)';
  ctx.fill();
  ctx.strokeStyle =
    winner.type === 'mafia'
      ? 'rgba(200, 55, 55, 0.42)'
      : winner.type === 'citizens'
      ? 'rgba(79, 154, 111, 0.42)'
      : 'rgba(198, 159, 89, 0.42)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#f4f0ec';
  ctx.font = `600 54px ${fontFamily}`;
  ctx.fillText(winner.title, width / 2, 232);

  ctx.fillStyle = '#b5ada6';
  ctx.font = `400 28px ${fontFamily}`;
  ctx.fillText(winner.reason, width / 2, 286);

  ctx.fillStyle = '#c69f59';
  ctx.font = `500 24px ${fontFamily}`;
  ctx.fillText(`عدد الجولات: ${roundsPlayed}  •  عدد اللاعبين: ${players.length}`, width / 2, 334);

  // Players section title
  let y = 424;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f4f0ec';
  ctx.font = `600 32px ${fontFamily}`;
  ctx.fillText('الأدوار السرية', width - 76, y);
  y += 28;

  const colW = (width - 152 - 24) / 2;
  players.forEach((p, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    // RTL: col 0 on right, col 1 on left
    const cardX = col === 0 ? width - 76 - colW : 76;
    const cardY = y + row * 92;

    drawRoundRect(ctx, cardX, cardY, colW, 76, 16);
    ctx.fillStyle = '#151317';
    ctx.fill();
    ctx.strokeStyle = winner.winnerPlayerIds.includes(p.id)
      ? 'rgba(198, 159, 89, 0.45)'
      : 'rgba(244, 240, 236, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const role = ROLES[p.role];
    ctx.textAlign = 'right';
    ctx.fillStyle = p.alive ? '#f4f0ec' : '#7d7570';
    ctx.font = `600 26px ${fontFamily}`;
    ctx.fillText(p.name, cardX + colW - 22, cardY + 38);

    ctx.fillStyle = '#7d7570';
    ctx.font = `400 20px ${fontFamily}`;
    ctx.fillText(
      p.alive ? 'على قيد الحياة' : `أُقصي جولة ${p.eliminatedRound ?? 1}`,
      cardX + colW - 22,
      cardY + 64
    );

    ctx.textAlign = 'left';
    ctx.fillStyle =
      role.team === 'mafia'
        ? '#e46b6b'
        : role.team === 'citizens'
        ? '#4f9a6f'
        : '#c69f59';
    ctx.font = `600 24px ${fontFamily}`;
    ctx.fillText(role.name, cardX + 22, cardY + 46);
  });

  y += rows * 92 + 36;

  // Awards section
  if (awards.length > 0) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f4f0ec';
    ctx.font = `600 32px ${fontFamily}`;
    ctx.fillText('ألقاب الجولة', width - 76, y);
    y += 24;

    awards.forEach((aw) => {
      drawRoundRect(ctx, 76, y, width - 152, 64, 14);
      ctx.fillStyle = 'rgba(198, 159, 89, 0.1)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(198, 159, 89, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillStyle = '#c69f59';
      ctx.font = `600 26px ${fontFamily}`;
      ctx.fillText(aw.title, width - 102, y + 40);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#f4f0ec';
      ctx.font = `600 26px ${fontFamily}`;
      ctx.fillText(aw.playerName, 102, y + 40);

      y += 76;
    });
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7d7570';
  ctx.font = `400 22px ${fontFamily}`;
  ctx.fillText(
    `${APP_CONFIG.name} • نسخة مفتوحة المصدر ومجانية بالكامل`,
    width / 2,
    height - 64
  );

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}

export async function shareOrDownloadRecapCard(params: {
  winner: WinnerInfo;
  players: Player[];
  roundsPlayed: number;
  awards: GameAward[];
}): Promise<'shared' | 'downloaded' | 'failed'> {
  const blob = await generateRecapPngBlob(params);
  if (!blob) return 'failed';

  const file = new File([blob], 'laylat-almafia-recap.png', {
    type: 'image/png',
  });

  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.share &&
      navigator.canShare &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: `${APP_CONFIG.name} — ${params.winner.title}`,
        text: `${params.winner.title}: ${params.winner.reason}`,
        files: [file],
      });
      return 'shared';
    }
  } catch {
    // Fall through to PNG download if share cancelled or unsupported
  }

  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'laylat-almafia-recap.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
