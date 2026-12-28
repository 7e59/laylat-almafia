/// <reference types="vite/client" />

declare const __ANDROID_FIREBASE_CONFIGURED__: boolean;

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_VAPID_PUBLIC_KEY?: string;
  readonly VITE_ANDROID_FIREBASE_CONFIGURED?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
