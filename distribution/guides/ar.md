# Ting Distribution SDK · تحديثات الألعاب عبر مشغّلك الخاص

[README](../README.md) · [Ting.gg](https://ting.gg/ar/distribution-sdk) · [تنزيل حزمة التطوير](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0)

احتفظ بواجهتك واربطها بخدمة Ting Cloud. يتحقق برنامج التحديث من الإصدارات الموقّعة وينزّل فقط الملفات المفقودة أو المعدّلة، كل ملف بالكامل. الشيفرة المصدرية لحزمة التطوير مجانية. تتطلب استضافة نسخ اللعبة ونشرها وترقيتها والعودة إلى إصدار سابق خطة مدفوعة.

## صدّر إعدادات موثوقة

افتح مصمّم المشغّل في Ting Studio ثم اختر التصدير. حدّد Windows x64 أو Linux x64 وصدّر ملف JSON الخام باسم `Ting.Config.json`. يتيح Linux أيضًا تنزيل الإعدادات مباشرةً. ضمّن الملف المطابق وبرنامج التحديث في حزمة المشغّل الموثوقة.

استخدم مسارات مطلقة. عند التثبيت الأول يجب أن يكون المجلد الأب موجودًا، وألّا يكون المجلد الفرعي للعبة قد أُنشئ بعد. أبقِ برنامج التحديث والإعدادات خارج مجلد اللعبة. شغّل برنامج التحديث كعملية مستقلة بوسائط منفصلة.

تحتاج إلى إصدار نشط على قناة Stable لمنصتك. ضع برنامج التحديث الذي نزّلته وملف الإعدادات المطابق في مجلد جديد باسم `launcher` داخل `Orbit`. تحقّق من توقيع البرنامج قبل تغيير اسمه أو تشغيله. توقّف إذا فشل التحقق. عدّل المسارات ونفّذ أوامر منصتك. لا ترسل مفاتيح النشر أو رموز Studio إلى اللاعبين أبدًا.

### Windows x64 · PowerShell

```powershell
Rename-Item -LiteralPath "C:\Orbit\launcher\ting-updater-windows-x64.exe" -NewName "ting-updater.exe" -ErrorAction Stop
& "C:\Orbit\launcher\ting-updater.exe" update `
  --config "C:\Orbit\launcher\Ting.Config.json" `
  --dir "C:\Orbit\game" `
  --locale ar
```

### Linux x64 · Bash

```bash
mv -- "/home/player/Orbit/launcher/ting-updater-linux-x64" "/home/player/Orbit/launcher/ting-updater" &&
chmod +x "/home/player/Orbit/launcher/ting-updater" &&
"/home/player/Orbit/launcher/ting-updater" update \
  --config "/home/player/Orbit/launcher/Ting.Config.json" \
  --dir "/home/player/Orbit/game" \
  --locale ar
```

## اربط عناصر التحكّم

- `check` — قارن الإصدار الموقّع على قناة Stable بالنسخة المثبّتة محليًا.
- `update` — ثبّت الإصدار النشط أو نزّل الملفات المعدّلة واعرض التقدم في واجهتك.
- `repair` — تحقّق من بصمات الملفات المحلية واستعد الملفات المفقودة أو التالفة.
- `launch` — شغّل اللعبة بعد التحقق منها. إذا تطلّب الأمر تحديثًا، نفّذ update أولًا.
- `news` — اجلب أخبار المشغّل باللغة المحددة واعرضها كنص عادي.

استخدم `keyId` و`publicKeyPem` من ملف `Ting.Config.json` الموثوق. فك ترميز payload وsignature من `base64url` وتحقّق من توقيع `RSA-SHA256` على البايتات الأصلية قبل تحليل المحتوى. طابق `projectId` والقناة والمنصة. يغيب حقل platform في Windows x64 ويظهر في Linux x64 بالقيمة "linux-x64".

## انشر من خادم البناء

احتفظ بمفاتيح النشر الخاصة بالرفع عبر سطر الأوامر على الخادم أو في بيئة التكامل المستمر. للترقية أو التراجع استخدم رمز Studio بصلاحية `releases:activate`. إذا تلقيت `202 approval_required`، احصل على الموافقة في Ting Studio وأعد الطلب مع `approvalId` الذي يُستخدم مرة واحدة.

- ملفات قناة Stable وبيانات إصداراتها متاحة للعامة حتى لو كانت صفحة اللعبة خاصة. يستخدم برنامج التحديث قناة Stable.
- تتطلب قناة Test جلسة في Studio. يمكن للمالك والمشرفين قراءة بيان الإصدار، ويحق للمالك وحده تنزيل الملفات.
- تحتفظ كل قناة على كل منصة بالإصدار النشط وإصدارين سابقين كحد أقصى. يغيّر التراجع الإصدار النشط ويحصل عليه اللاعبون عند التحديث التالي.
