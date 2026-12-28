# دليل تفعيل نظام الأصدقاء والدعوات والإشعارات (مجاني 100%)

يدعم تطبيق **ليلة المافيا** نظام أصدقاء متكاملاً مع إشعارات فورية تعمل داخل التطبيق وخارجه (حتى والتطبيق مغلق) على الويب والآيفون (PWA) والأندرويد (APK) باستخدام الباقة المجانية من **Supabase** و**Web Push (VAPID)**.

> **ملاحظة**: التطبيق يعمل بشكل طبيعي 100% بدون هذه الخطوات (اللعب على جهاز واحد + الغرف الجماعية بالرمز وQR + دعوة واتساب). تفعيل هذا الدليل يضيف قائمة الأصدقاء، حالة «متصل الآن»، وإشعارات الدعوات الفورية.

---

## الخطوة 1: إنشاء مشروع Supabase وتجهيز الجداول (دقيقتان)

1. أنشئ حساباً مجانياً على [supabase.com](https://supabase.com) واضغط **New Project**.
2. من القائمة الجانبية، افتح **SQL Editor ← New query**، انسخ محتوى الملف `supabase/schema.sql` بالكامل والصقه ثم اضغط **Run**.
   - سيؤدي هذا إلى إنشاء الجداول الخمسة (`profiles`, `friendships`, `recent_players`, `push_subscriptions`, `room_invites`) وتفعيل الحماية الصارمة (RLS) ومنع السبام (30 ثانية) وRealtime تلقائياً.
3. من **Authentication ← Providers ← Anonymous Sign-Ins**: فعّل خيار **Allow anonymous sign-ins** ثم اضغط **Save** (هذا يسمح بالهوية الصامتة التلقائية بدون أي شاشة تسجيل دخول).
4. من **Project Settings ← API**: انسخ قيمتي `Project URL` و`anon public key`.

---

## الخطوة 2: توليد مفاتيح VAPID المجانية ورفع دالة الإشعارات

1. من الطرفية (PowerShell)، ولّد زوج مفاتيح VAPID مجاني بأمر واحد:
   ```powershell
   npx web-push generate-vapid-keys
   ```
   سيطبع لك `Public Key` و`Private Key`.

2. أنشئ ملف `.env` في جذر المشروع (بناءً على `.env.example`) وضع فيه القيم التالية:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_PUBLIC_KEY
   VITE_VAPID_PUBLIC_KEY=YOUR_VAPID_PUBLIC_KEY
   ```
   *(ملف `.env` مضاف تلقائياً في `.gitignore` ولن يُرفع إلى GitHub).*

3. ارفع دالة الإشعارات `send-invite-push` واضبط الأسرار في Supabase عبر Supabase CLI:
   ```powershell
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase secrets set VAPID_PUBLIC_KEY="YOUR_VAPID_PUBLIC_KEY" VAPID_PRIVATE_KEY="YOUR_VAPID_PRIVATE_KEY" VAPID_SUBJECT="mailto:your@email.com"
   npx supabase functions deploy send-invite-push
   ```

4. للرفع على **GitHub Pages**: أضف المتغيرات الثلاثة (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`) داخل **Repository Settings ← Secrets and variables ← Actions** لتُحقن تلقائياً أثناء البناء.

---

## الخطوة 3 (اختيارية): تفعيل إشعارات أندرويد APK عبر Firebase (FCM)

1. أنشئ مشروعاً مجانياً على [console.firebase.google.com](https://console.firebase.google.com) وأضف تطبيق Android بمعرّف الحزمة:
   `io.opensource.laylatalmafia`
2. حمّل ملف `google-services.json` وضعه في المسار:
   `android/app/google-services.json`
3. من **Project Settings ← Service accounts ← Generate new private key** في Firebase، حمّل ملف الـ JSON واضبطه كسر في Supabase:
   ```powershell
   npx supabase secrets set FCM_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
   ```
4. شغّل `npm run cap:sync` وابنِ نسخة APK جديدة.

---

## ملاحظة لمستخدمي الآيفون (iOS)
تعمل إشعارات Web Push على iOS 16.4+ بشرط إضافة اللعبة إلى الشاشة الرئيسية أولاً عبر **زر المشاركة ← إضافة إلى الشاشة الرئيسية**؛ ويعرض التطبيق هذا التلميح تلقائياً لمستخدمي Safari على الآيفون.
