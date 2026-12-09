# تطبيق نبراس (آيفون وأندرويد)

تطبيق واحد للعملاء وفريق العمل، مبني بـ **React Native + Expo (SDK 58)**. الحساب هو اللي بيحدد الشاشات:
العميل يشوف برامجه ومحاضراته وشهاداته، والموظف يشوف الـ CRM بنفس صلاحيات البوابة.

## التشغيل على الكمبيوتر

```bash
cd mobile
npm install
npx expo start --web      # يفتح التطبيق في المتصفح
npx expo start            # وامسح الكود بتطبيق Expo Go على الموبايل
```

`mobile/.env.local` بيحدد السيرفر اللي التطبيق بيكلمه وقت التجربة (السيرفر التجريبي المحلي، مش الموقع الحقيقي):

```
EXPO_PUBLIC_API_URL=http://localhost:3300
```

من غيره، التطبيق بيكلّم `https://www.nibras-ac.com` (القيمة في `app.json` → `extra.apiUrl`).

## الدخول

- `POST /api/auth/app/login` بيرجّع token بدل الكوكي، والتطبيق بيحفظه في الخزنة الآمنة للتليفون (`expo-secure-store`).
- كل طلب بيبعت `Authorization: Bearer <token>`. جلسة التطبيق 30 يوم، وبتظهر في «الأمان والأجهزة» باسم «Nibras app».
- تسجيل الخروج وتغيير كلمة السر بيقفلوا الجلسة زي البوابة بالظبط.

## الملفات

- `src/app/` الشاشات (Expo Router): `sign-in`، `(customer)/…`، `(staff)/…`
- `src/lib/` الاتصال بالسيرفر، الجلسة، الترجمة (عربي من اليمين وإنجليزي)، المحاضرات
- `src/components/` مكونات بهوية نبراس
- `src/constants/brand.ts` الألوان والخطوط

## قبل أي تسليم

```bash
npx tsc --noEmit
```

البناء للمتاجر بيتعمل بـ EAS (`npx eas-cli@latest build`) بعد ما حسابات Apple وGoogle تجهز.
