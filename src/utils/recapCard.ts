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
 * Generates an offline vertical Editorial Noir "جريدة الفجر" PNG recap card via HTML5 Canvas.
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
  const height = Math.max(1340, 620 + rows * 92 + awardsHeight + 130);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const uiFont = "'IBM Plex Sans Arabic', system-ui, -apple-system, sans-serif";
  const editorialFont = "'Amiri', 'Traditional Arabic', Georgia, serif";

  // Matte Editorial Noir cardstock background (no radial glow slop)
  ctx.fillStyle = '#0d0c0e';
  ctx.fillRect(0, 0, width, height);

  // Double editorial newspaper border
  ctx.strokeStyle = 'rgba(198, 159, 89, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, width - 72, height - 72);
  ctx.strokeStyle = 'rgba(244, 240, 236, 0.1)';
  ctx.lineWidth = 1;
  ctx.strokeRect(46, 46, width - 92, height - 92);

  // Newspaper Masthead
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c69f59';
  ctx.font = `700 44px ${editorialFont}`;
  ctx.fillText('جريدة الفجر  •  طبعة خاصة', width / 2, 118);

  // Double hairline masthead rule
  ctx.strokeStyle = 'rgba(198, 159, 89, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(76, 144);
  ctx.lineTo(width - 76, 144);
  ctx.stroke();

  ctx.fillStyle = '#b5ada6';
  ctx.font = `500 22px ${uiFont}`;
  ctx.fillText(
    `${APP_CONFIG.name}   |   عدد الجولات: ${roundsPlayed}   |   عدد اللاعبين: ${players.length}`,
    width / 2,
    182
  );

  ctx.strokeStyle = 'rgba(244, 240, 236, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(76, 202);
  ctx.lineTo(width - 76, 202);
  ctx.stroke();

  // Editorial Winner Headline Block
  drawRoundRect(ctx, 76, 228, width - 152, 190, 14);
  ctx.fillStyle = '#151317';
  ctx.fill();
  ctx.strokeStyle =
    winner.type === 'mafia'
      ? 'rgba(200, 55, 55, 0.52)'
      : winner.type === 'citizens'
      ? 'rgba(79, 154, 111, 0.52)'
      : 'rgba(198, 159, 89, 0.52)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Accent top bar inside headline box
  ctx.fillStyle =
    winner.type === 'mafia'
      ? '#c83737'
      : winner.type === 'citizens'
      ? '#4f9a6f'
      : '#c69f59';
  ctx.fillRect(width / 2 - 64, 248, 128, 4);

  ctx.fillStyle = '#f4f0ec';
  ctx.font = `700 58px ${editorialFont}`;
  ctx.fillText(winner.title, width / 2, 326);

  ctx.fillStyle = '#b5ada6';
  ctx.font = `400 26px ${uiFont}`;
  ctx.fillText(winner.reason, width / 2, 382);

  // Dossier Players Section
  let y = 478;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#c69f59';
  ctx.font = `600 30px ${uiFont}`;
  ctx.fillText('كشف الأدوار النهائية', width - 76, y);
  y += 24;

  const colW = (width - 152 - 24) / 2;
  players.forEach((p, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cardX = col === 0 ? width - 76 - colW : 76;
    const cardY = y + row * 92;

    drawRoundRect(ctx, cardX, cardY, colW, 76, 12);
    ctx.fillStyle = '#151317';
    ctx.fill();
    ctx.strokeStyle = winner.winnerPlayerIds.includes(p.id)
      ? 'rgba(198, 159, 89, 0.45)'
      : 'rgba(244, 240, 236, 0.1)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    const role = ROLES[p.role];
    ctx.textAlign = 'right';
    ctx.fillStyle = p.alive ? '#f4f0ec' : '#7d7570';
    ctx.font = `600 25px ${uiFont}`;
    ctx.fillText(p.name, cardX + colW - 20, cardY + 36);

    ctx.fillStyle = '#7d7570';
    ctx.font = `400 19px ${uiFont}`;
    ctx.fillText(
      p.alive ? 'ناجٍ حتى الفجر' : `أُقصي جولة ${p.eliminatedRound ?? 1}`,
      cardX + colW - 20,
      cardY + 62
    );

    ctx.textAlign = 'left';
    ctx.fillStyle =
      role.team === 'mafia'
        ? '#e46b6b'
        : role.team === 'citizens'
        ? '#4f9a6f'
        : '#c69f59';
    ctx.font = `600 23px ${uiFont}`;
    ctx.fillText(role.name, cardX + 20, cardY + 46);
  });

  y += rows * 92 + 34;

  // Awards section
  if (awards.length > 0) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#c69f59';
    ctx.font = `600 30px ${uiFont}`;
    ctx.fillText('ألقاب الجولة', width - 76, y);
    y += 22;

    awards.forEach((aw) => {
      drawRoundRect(ctx, 76, y, width - 152, 64, 12);
      ctx.fillStyle = 'rgba(198, 159, 89, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(198, 159, 89, 0.28)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillStyle = '#c69f59';
      ctx.font = `600 25px ${uiFont}`;
      ctx.fillText(aw.title, width - 102, y + 40);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#f4f0ec';
      ctx.font = `600 25px ${uiFont}`;
      ctx.fillText(aw.playerName, 102, y + 40);

      y += 76;
    });
  }

  // Newspaper Footer with link
  ctx.strokeStyle = 'rgba(244, 240, 236, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(76, height - 104);
  ctx.lineTo(width - 76, height - 104);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#b5ada6';
  ctx.font = `500 22px ${uiFont}`;
  ctx.fillText(
    `${APP_CONFIG.name}  •  7e59.github.io/laylat-almafia`,
    width / 2,
    height - 64
  );

  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        try {
          const dataUrl = canvas.toDataURL('image/png', 0.95);
          const byteStr = atob(dataUrl.split(',')[1] ?? '');
          const arr = new Uint8Array(byteStr.length);
          for (let i = 0; i < byteStr.length; i++) {
            arr[i] = byteStr.charCodeAt(i);
          }
          resolve(new Blob([arr], { type: 'image/png' }));
        } catch {
          resolve(null);
        }
      }, 'image/png', 0.95);
    } catch {
      resolve(null);
    }
  });
}

export interface ShareRecapOptions {
  generateBlob?: typeof generateRecapPngBlob;
  canShareFiles?: (file: File) => boolean;
  shareFile?: (data: ShareData) => Promise<void>;
  downloadBlob?: (blob: Blob, filename: string) => void;
}

const DAWN_CARD_FILENAME = 'laylat-almafia-dawn.png';

function defaultDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export async function shareOrDownloadRecapCard(
  params: {
    winner: WinnerInfo;
    players: Player[];
    roundsPlayed: number;
    awards: GameAward[];
  },
  options?: ShareRecapOptions
): Promise<'shared' | 'downloaded' | 'cancelled' | 'failed'> {
  const blobGenerator = options?.generateBlob ?? generateRecapPngBlob;
  let blob: Blob | null = null;
  try {
    blob = await blobGenerator(params);
  } catch {
    return 'failed';
  }
  if (!blob) return 'failed';

  const file =
    typeof File !== 'undefined'
      ? new File([blob], DAWN_CARD_FILENAME, { type: 'image/png' })
      : null;

  const canShareCheck =
    options?.canShareFiles ??
    ((f: File) =>
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [f] }));

  const doShare =
    options?.shareFile ??
    ((data: ShareData) => navigator.share(data));

  if (file) {
    try {
      if (canShareCheck(file)) {
        await doShare({
          title: `جريدة الفجر — ${params.winner.title}`,
          text: `${APP_CONFIG.name}: ${params.winner.title} — ${params.winner.reason}`,
          files: [file],
        });
        return 'shared';
      }
    } catch (err) {
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Any other Web Share failure falls through cleanly to PNG download
    }
  }

  try {
    const doDownload = options?.downloadBlob ?? defaultDownloadBlob;
    doDownload(blob, DAWN_CARD_FILENAME);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
