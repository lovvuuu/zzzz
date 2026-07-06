# ZD Strike Arena

لعبة شوتر منظور أول على المتصفح، ستايل سريع وأونلاين بروم كود.

> ملاحظة: اللعبة أصلية ومستلهمة من ألعاب الشوتر السريعة. ليست نسخة من Krunker ولا تستخدم أي اسم/أصول/خرائط/شخصيات تابعة لها.

## المميزات

- منظور أول FPS داخل المتصفح.
- لعب أونلاين عن طريق Room Code.
- سيرفر Node.js مدمج.
- WebSocket بدون مكتبات خارجية.
- تصويب بالماوس + Pointer Lock.
- حركة WASD و Sprint.
- إطلاق Hitscan.
- صحة HP، Kills، Deaths، Scoreboard.
- Respawn تلقائي.
- Minimap.
- تجربة Local Practice مع Bots.
- دعم مبدئي للجوال بأزرار لمس.

## التشغيل محليًا

### Windows

افتح الملف:

```bat
start-windows.bat
```

ثم افتح:

```text
http://localhost:3000
```

### Terminal

```bash
npm start
```

ثم افتح:

```text
http://localhost:3000
```

## اللعب مع صديق على نفس الشبكة

1. شغّل السيرفر على جهازك.
2. اعرف IP جهازك المحلي.
3. خويك يفتح:

```text
http://YOUR-IP:3000
```

4. اكتبوا نفس Room Code.

## الرفع على Railway

1. ارفع محتوى هذا المجلد على GitHub.
2. تأكد أن `package.json` و `server.js` موجودين في جذر الريبو.
3. في Railway اختر New Project.
4. اختر Deploy from GitHub repo.
5. اختر الريبو.
6. بعد النشر افتح Settings → Networking → Generate Domain.
7. افتح الرابط والعب.

## التحكم

- WASD: حركة
- Mouse: تصويب
- Left Click: إطلاق
- Shift: Sprint
- Enter: شات
- Esc: تحرير الماوس

## ملفات مهمة

- `server.js`: سيرفر اللعبة والأونلاين.
- `public/index.html`: واجهة اللعبة.
- `public/client.js`: محرك اللعبة والرندر.
- `public/styles.css`: التصميم.

## تطوير لاحق

أفكار ممكن إضافتها:

- أسلحة متعددة.
- Skins.
- خرائط أكثر.
- نظام حسابات.
- Matchmaking.
- Anti-cheat أقوى.
- Leaderboard بقاعدة بيانات.
- أصوات ومؤثرات.
- متجر داخل اللعبة.
