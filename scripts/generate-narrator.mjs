#!/usr/bin/env node
/**
 * Studio Narrator Generator for "ليلة المافيا"
 * Uses Gemini TTS + ffmpeg studio mastering:
 *   - English-only style direction separated cleanly from Arabic text (prevents prompt leakage)
 *   - Natural Arabic pause (الوقف) without final-letter diacritics at sentence endings
 *   - Automatic duration sanity check (>11.5s triggers automatic regeneration)
 *   - Silence trim (start & end) + loudnorm=I=-16:TP=-1.5:LRA=11 + 128kbps 44.1kHz mono MP3
 *
 * Usage (PowerShell):
 *   $env:GEMINI_API_KEY="YOUR_KEY_HERE"
 *   node scripts/generate-narrator.mjs
 *
 * Optional flags:
 *   --force              Regenerate all MP3 files
 *   --only mafia_wake    Generate a single clip ID only
 */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'audio', 'narrator');

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts';
const VOICE_NAME = process.env.GEMINI_TTS_VOICE || 'Charon';
const FFMPEG_BIN = process.env.FFMPEG_PATH || 'ffmpeg';
const MAX_ALLOWED_SECONDS = 11.5;

const STYLE_DIRECTION =
  'Read aloud in a deep, calm, mysterious Arabic film-noir narrator voice, slow and steady, respecting dramatic pauses:';

const CLIPS = [
  ['night_start', 'حَلَّ اللَّيْلُ عَلَى المَدِينَة... أَغْمِضُوا أَعْيُنَكُمْ جَمِيعاً... وَلَا يَتَحَرَّكْ أَحَد.'],
  ['city_sleep', 'تَغْرَقُ المَدِينَةُ فِي صَمْتٍ عَمِيق... وَالظِّلَالُ تَبْدَأُ بِالتَّحَرُّك.'],
  ['mafia_wake', 'أَفْرَادُ المَافْيَا... افْتَحُوا أَعْيُنَكُمْ بِهُدُوء... وَاخْتَارُوا ضَحِيَّتَكُمْ لِهَذِهِ اللَّيْلَة.'],
  ['mafia_sleep', 'أَفْرَادُ المَافْيَا... عُودُوا إِلَى الظِّلّ... وَأَغْمِضُوا أَعْيُنَكُم.'],
  ['godfather_wake', 'العَرَّاب... افْتَحْ عَيْنَيْكَ فِي صَمْت... وَحَدِّدْ قَرَارَكَ الأَخِير.'],
  ['godfather_sleep', 'العَرَّاب... أَغْمِضْ عَيْنَيْك.'],
  ['silencer_wake', 'المُعَطِّل... افْتَحْ عَيْنَيْك... وَأَوْقِفْ قُدْرَةَ مَنْ تَشَاءُ هَذِهِ اللَّيْلَة.'],
  ['silencer_sleep', 'المُعَطِّل... أَغْمِضْ عَيْنَيْك.'],
  ['muter_wake', 'المُخْرِس... افْتَحْ عَيْنَيْك... مَنْ سَتَمْنَعُهُ مِنَ الكَلَامِ طَوَالَ النَّهَارِ القَادِم؟'],
  ['muter_sleep', 'المُخْرِس... أَغْمِضْ عَيْنَيْك.'],
  ['spy_wake', 'الجَاسُوس... افْتَحْ عَيْنَيْك... هَلْ تَخْتَارُ القَتْل... أَمِ التَّجَسُّسَ وَكَشْفَ الأَسْرَار؟'],
  ['spy_sleep', 'الجَاسُوس... احْتَفِظْ بِالسِّرّ... وَأَغْمِضْ عَيْنَيْك.'],
  ['serial_killer_wake', 'القَاتِلُ المُتَسَلْسِل... افْتَحْ عَيْنَيْك... وَاخْتَرْ ضَحِيَّتَكَ وَحْدَكَ فِي الظَّلَام.'],
  ['serial_killer_sleep', 'القَاتِلُ المُتَسَلْسِل... اخْتَفِ فِي الظَّلَام... وَأَغْمِضْ عَيْنَيْك.'],
  ['sniper_wake', 'القَنَّاص... افْتَحْ عَيْنَيْك... هَلْ سَتُطْلِقُ رَصَاصَتَكَ الوَحِيدَةَ هَذِهِ اللَّيْلَة؟'],
  ['sniper_sleep', 'القَنَّاص... أَغْمِضْ عَيْنَيْك.'],
  ['doctor_wake', 'الطَّبِيب... افْتَحْ عَيْنَيْك... مَنْ سَتَمُدُّ لَهُ يَدَ الحِمَايَةِ هَذِهِ اللَّيْلَة؟'],
  ['doctor_sleep', 'الطَّبِيب... أَغْمِضْ عَيْنَيْك.'],
  ['bodyguard_wake', 'الحَارِس... افْتَحْ عَيْنَيْك... وَاخْتَرِ اللَّاعِبَ الَّذِي سَتَحْمِيهِ بِحَيَاتِك.'],
  ['bodyguard_sleep', 'الحَارِس... أَغْمِضْ عَيْنَيْك.'],
  ['detective_wake', 'المُحَقِّق... افْتَحْ عَيْنَيْك... مَنْ تَشُكُّ فِي أَمْرِهِ هَذِهِ اللَّيْلَة؟'],
  ['detective_sleep', 'المُحَقِّق... أَغْمِضْ عَيْنَيْك.'],
  ['gambler_wake', 'المُرَاهِن... افْتَحْ عَيْنَيْك... وَاخْتَرْ رِهَانَكَ السِّرِّيَّ لِهَذِهِ الجَوْلَة.'],
  ['gambler_sleep', 'المُرَاهِن... أَغْمِضْ عَيْنَيْك.'],
  ['lovers_wake', 'العَفْوِيُّون... افْتَحُوا أَعْيُنَكُمْ لِلَحْظَة... مَصِيرُكُمَا مُرْتَبِطٌ حَتَّى النِّهَايَة.'],
  ['lovers_sleep', 'العَفْوِيُّون... أَغْمِضُوا أَعْيُنَكُم.'],
  ['morning_wake', 'بَزَغَ الفَجْر... افْتَحُوا أَعْيُنَكُمْ جَمِيعاً... وَلْنَرَ مَنْ نَجَا مِنْ هَذِهِ اللَّيْلَة.'],
  ['morning_muted', 'تَنْبِيه... هُنَاكَ لَاعِبٌ مُخْرَسٌ هَذَا النَّهَار... لَا يَحِقُّ لَهُ الكَلَام.'],
  ['discussion_start', 'يَبْدَأُ النِّقَاشُ الآن... ابْحَثُوا عَنِ التَّنَاقُض... وَاحْذَرُوا الخِدَاع.'],
  ['voting_start', 'حَانَ وَقْتُ التَّصْوِيت... اخْتَارُوا المَشْبُوه... فَقَرَارُكُمْ قَدْ يَحْسِمُ المَصِير.'],
  ['game_over', 'انْتَهَتِ اللَّيْلَة... وَانْكَشَفَتْ كُلُّ الأَقْنِعَةِ أَخِيراً.'],
];

function checkFfmpeg() {
  try {
    execFileSync(FFMPEG_BIN, ['-version'], { stdio: 'ignore' });
  } catch {
    console.error('ERROR: ffmpeg غير مثبّت في PATH. ثبّته عبر: winget install Gyan.FFmpeg');
    process.exit(1);
  }
}

function getAudioDurationSec(filePath) {
  if (!fs.existsSync(filePath)) return 0;
  const res = spawnSync(FFMPEG_BIN, ['-i', filePath], { encoding: 'utf8' });
  const stderr = res.stderr || '';
  const m = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

function pcmToWavBuffer(pcmBuf, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([header, pcmBuf]);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function synthesizeClip(text, attempt = 1) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(API_KEY)}`;
  const body = {
    contents: [
      {
        parts: [{ text: `${STYLE_DIRECTION}\n\n${text}` }],
      },
    ],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: VOICE_NAME,
          },
        },
      },
    },
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (res.status === 429 && attempt <= 5) {
    const errText = await res.text();
    const retryMatch =
      errText.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i) ||
      errText.match(/retry in (\d+(?:\.\d+)?)s/i);
    const waitSec = retryMatch ? Math.ceil(Number(retryMatch[1])) + 2 : 20 * attempt;
    if (errText.includes('PerDay') || errText.includes('per_day')) {
      throw new Error(`Gemini API 429 (Daily Quota): ${errText.slice(0, 800)}`);
    }
    process.stdout.write(`(429 — انتظار ${waitSec}ث...) `);
    await sleep(waitSec * 1000);
    return synthesizeClip(text, attempt + 1);
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 800)}`);
  }

  const json = await res.json();
  const inline = json?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
  if (!inline?.data) {
    if (attempt < 3) {
      process.stdout.write(`(استجابة فارغة — إعادة المحاولة ${attempt}/3...) `);
      await sleep(1500);
      return synthesizeClip(text, attempt + 1);
    }
    throw new Error('لم تُرجع الاستجابة بيانات صوتية صالحة');
  }

  const rawBuf = Buffer.from(inline.data, 'base64');
  const mime = (inline.mimeType || 'audio/L16;rate=24000').toLowerCase();
  if (mime.includes('l16') || mime.includes('pcm')) {
    const rateMatch = mime.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    return { buf: pcmToWavBuffer(rawBuf, sampleRate), ext: '.wav' };
  }
  const ext = mime.includes('mp3') || mime.includes('mpeg')
    ? '.mp3'
    : mime.includes('ogg') || mime.includes('opus')
    ? '.ogg'
    : '.wav';
  return { buf: rawBuf, ext };
}

function masterWithFfmpeg(inputPath, outputMp3Path) {
  const filterChain = [
    'silenceremove=start_periods=1:start_duration=0.04:start_threshold=-50dB:start_silence=0.04',
    'areverse',
    'silenceremove=start_periods=1:start_duration=0.04:start_threshold=-55dB:start_silence=0.22',
    'areverse',
    'apad=pad_dur=0.14',
    'loudnorm=I=-16:TP=-1.5:LRA=11',
  ].join(',');

  execFileSync(
    FFMPEG_BIN,
    [
      '-y',
      '-i',
      inputPath,
      '-af',
      filterChain,
      '-ac',
      '1',
      '-ar',
      '44100',
      '-b:a',
      '128k',
      outputMp3Path,
    ],
    { stdio: 'ignore' }
  );
}

async function generateVerifiedClip(id, text, tmpDir, outPath) {
  const maxTries = 2;
  for (let t = 1; t <= maxTries; t++) {
    const { buf, ext } = await synthesizeClip(text);
    const rawFile = path.join(tmpDir, `${id}_try${t}${ext}`);
    fs.writeFileSync(rawFile, buf);
    masterWithFfmpeg(rawFile, outPath);
    const dur = getAudioDurationSec(outPath);
    if (dur > 0 && dur <= MAX_ALLOWED_SECONDS) {
      return dur;
    }
    process.stdout.write(`[مدة غير طبيعية ${dur.toFixed(1)}ث — إعادة التوليد ${t}/${maxTries}] `);
  }
  const finalDur = getAudioDurationSec(outPath);
  if (finalDur > MAX_ALLOWED_SECONDS) {
    throw new Error(`الملف ${id}.mp3 تجاوز المدة المسموحة (${finalDur.toFixed(1)}ث) — يُرجى مراجعة النموذج`);
  }
  return finalDur;
}

async function main() {
  if (!API_KEY) {
    console.error('ERROR: يرجى تعيين GEMINI_API_KEY أولاً، مثال:\n  $env:GEMINI_API_KEY="YOUR_KEY"\n  node scripts/generate-narrator.mjs');
    process.exit(1);
  }
  checkFfmpeg();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const onlyIdx = args.indexOf('--only');
  const onlyId = onlyIdx >= 0 ? args[onlyIdx + 1] : null;

  const queue = onlyId ? CLIPS.filter(([id]) => id === onlyId) : CLIPS;
  if (queue.length === 0) {
    console.error(`لم يتم العثور على المعرّف: ${onlyId}`);
    process.exit(1);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mafia-tts-'));
  try {
    console.log(`توليد ${queue.length} مقطعاً عبر ${MODEL} (صوت: ${VOICE_NAME})...`);
    for (const [id, text] of queue) {
      const outPath = path.join(OUT_DIR, `${id}.mp3`);
      if (!force && fs.existsSync(outPath)) {
        const existingDur = getAudioDurationSec(outPath);
        if (existingDur > 0 && existingDur <= MAX_ALLOWED_SECONDS) {
          console.log(`- تخطي (سليم ${existingDur.toFixed(1)}ث): ${id}.mp3`);
          continue;
        }
        process.stdout.write(`- إعادة توليد ${id}.mp3 (مدته السابقة ${existingDur.toFixed(1)}ث > ${MAX_ALLOWED_SECONDS}ث) ... `);
      } else {
        process.stdout.write(`- جاري توليد ومعالجة ${id}.mp3 ... `);
      }
      const dur = await generateVerifiedClip(id, text, tmpDir, outPath);
      console.log(`تم (${dur.toFixed(1)}ث)`);
    }
    console.log(`\nاكتمل التوليد والمعالجة بنجاح داخل: ${OUT_DIR}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('\nفشل التوليد:', err.message);
  process.exit(1);
});
