import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function hasAndroidGoogleServicesJson(): boolean {
  try {
    const filePath = path.resolve(__dirname, 'android/app/google-services.json');
    if (!fs.existsSync(filePath)) return false;
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { project_info?: unknown; client?: unknown[] };
    return Boolean(parsed?.project_info && Array.isArray(parsed?.client) && parsed.client.length > 0);
  } catch {
    return false;
  }
}

export default defineConfig({
  plugins: [react()],
  base: './',
  define: {
    __ANDROID_FIREBASE_CONFIGURED__: JSON.stringify(hasAndroidGoogleServicesJson()),
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          supabase: ['@supabase/supabase-js'],
          qrcode: ['qrcode'],
          capacitor: [
            '@capacitor/core',
            '@capacitor/app',
            '@capacitor/browser',
            '@capacitor/haptics',
            '@capacitor/push-notifications',
          ],
        },
      },
    },
  },
});
