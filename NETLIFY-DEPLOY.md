# رفع مشروع الأهلي على Netlify

## 1) رفع الملفات (مهم: مع الدوال)

السحب والإفلات فقط **لا يكفي** لتشغيل `/api` — استخدم أحد الخيارين:

**أ) Netlify CLI (موصى به)**

```powershell
cd C:\Users\0moha\Desktop\ahli
npm install
npx netlify-cli login
npx netlify-cli deploy --prod --dir=.
```

**ب) Git** — اربط المستودع مع Netlify؛ يقرأ `netlify.toml` ويبني الـ Functions تلقائياً.

الإعدادات تلقائية من `netlify.toml`:
- **Publish directory:** `.` (جذر المشروع)
- **Functions:** `netlify/functions`

## 2) كلمة سر لوحة التحكم

الافتراضي في الكود: **`5147770000`**

لتغييرها على Netlify (اختياري):

**Site settings → Environment variables**

| المتغير | القيمة |
|---------|--------|
| `ADMIN_PASSWORD` | كلمة المرور الجديدة |
| `ADMIN_SECRET` | سلسلة عشوائية طويلة (لتوقيع الكوكي) |

## 3) بعد النشر

| الصفحة | الرابط |
|--------|--------|
| الموقع | `https://اسمك.netlify.app/` |
| اللوحة | `https://اسمك.netlify.app/admin.html` |

سجّل دخول اللوحة بكلمة المرور.

## 4) ملاحظات

- بيانات الزوار تُحفظ في **Netlify Blobs** (ليست ملفًا على جهازك).
- على Netlify اللوحة تستخدم **تحديث سريع (~350ms)** بدل البث المباشر.
- صفحات الزوار (بدون كلمة سر): `index.html` → `login.html` → `verify.html` → `waiting.html`

## 5) تشغيل محلي (اختياري)

```powershell
cd ahli
npm install
npm start
```

ثم: `http://localhost:3780/admin.html` — نفس كلمة المرور.