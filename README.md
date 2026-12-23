# غريبين (Ghareeben)

## التشغيل
    npm install
    npm start
ثم افتح http://localhost:3000 (ومن الموبايل على نفس الشبكة: http://IP-الكمبيوتر:3000).

## الهيكل
- server.js — Express + WebSocket
- public/ — index.html, app.js, styles.css

## متغيرات البيئة (اختيارية)
- PORT — المنفذ (3000)
- TRUST_PROXY=1 — لو وراه nginx/Cloudflare
- ALLOWED_ORIGINS — دومينات إضافية مسموح لها بالاتصال، مفصولة بفاصلة
- MAX_CONN_PER_IP — أقصى اتصالات لكل IP (10)

## للنشر
محتاج استضافة Node.js تدعم WebSocket (Render / Railway / Fly.io / VPS) مع HTTPS.

## النشر المجاني على Render
1. ارفع المشروع على GitHub (من غير node_modules، الملف .gitignore بيتكفل بده).
2. في render.com: New → Blueprint (أو Web Service) واختار الـ repository. الملف render.yaml فيه كل الإعدادات.
3. بعد كده أي تعديل: `git add . && git commit -m "وصف التعديل" && git push` والموقع بيتحدث لوحده.

## الملفات الأساسية
- server.js — السيرفر (WebSocket، المطابقة، الأصدقاء، التسجيل الصوتي)
- games.js — محرك الألعاب على السيرفر (في الفولدر الرئيسي)
- public/app.js — منطق الشات | public/games.js — واجهة الألعاب | public/extras.js — الصوت والإيموجي والأصدقاء

## ملاحظات
- التسجيل الصوتي بيحتاج HTTPS (بيشتغل على رابط Render أو localhost، مش على http://IP-الشبكة).
- قائمة الأصدقاء محفوظة على جهاز كل مستخدم، لو مسح بيانات المتصفح بتضيع.

## ظهور الموقع في جوجل
متغيرات بيئة اختيارية على Render:
- `SITE_URL` — رابط الموقع النهائي (مثال: https://ghareeben.com). بيتحط في الـ canonical وsitemap وrobots.
- `GOOGLE_SITE_VERIFICATION` — كود التحقق من Google Search Console (قيمة content فقط).
الصفحات: `/about` (تعريفية)، `/robots.txt`، `/sitemap.xml`.
