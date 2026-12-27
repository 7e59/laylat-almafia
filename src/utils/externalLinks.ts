import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';

export const KOFI_URL = 'https://ko-fi.com/deadlyi';
export const GITHUB_ISSUES_URL =
  'https://github.com/7e59/laylat-almafia/issues/new/choose';

/**
 * Opens an external URL in the native system browser (Chrome Custom Tabs / Safari)
 * on Android & iOS so Apple Pay / Google Pay work and the active game session stays intact.
 */
export async function openExternalUrl(url: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Browser.open({ url });
      return;
    } catch {
      // Fallback to window.open if Browser plugin is unavailable
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
