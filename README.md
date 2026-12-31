<div dir="rtl">

<div align="center">

<img src="build/icon.png" width="112" alt="أيقونة مقصاص: قاف نقطتاها حلقتا مقص">

# مقصاص

**شاهد لقطات ألعابك، قصها على المشهد، وسمّها. أو استبعدها.**

تطبيق Windows مجاني يفرّغ قرصك من تسجيلات الألعاب الطويلة، مقطعاً بعد مقطع، في شاشة واحدة.

<a href="https://github.com/HamoudOsama/miqsas/releases/download/v1.2.3/Miqsas-Setup-1.2.3.exe"><img src="docs/download.png" width="330" alt="حمّل مقصاص لنظام Windows"></a>

Windows 10 و11 · مجاني ومفتوح المصدر

[كل الإصدارات](../../releases) · [الاستخدام](#الاستخدام) · [سلامة ملفاتك](#كيف-تُحفظ-ملفاتك) · [الأمان](SECURITY.md) · [English](#english)

<img src="docs/demo.gif" width="800" alt="قص مقطع وتسميته، ثم استبعاد آخر والتراجع عنه">

</div>

## لماذا مقصاص؟

تسجّل خمس دقائق لأجل عشر ثوانٍ، فيمتلئ القرص. مقصاص يعرض مقاطعك واحداً تلو الآخر، وتقرر في كل منها قراراً واحداً:

- **قصه وسمّه:** يبقى المشهد فقط بالاسم الذي تكتبه، في المجلد نفسه وبتاريخ الأصل وكل مسارات الصوت.
- **استبعده:** إلى سلة المحذوفات، لا حذفاً نهائياً.
- **أبقه** أو **أجّله:** ولا يظهر لك ما راجعته مرة أخرى.

ويتراجع عن آخر قرار بـ `Ctrl+Z`، حتى بعد إغلاق التطبيق. وتسترجع أي مقطع مستبعد من قائمته ما دام في السلة. يعمل مع تسجيلات NVIDIA وOBS وغيرها، بصيغ MP4 وMKV وMOV وWebM وAVI وFLV وTS وWMV.

**لا يتصل بالإنترنت.** لا حساب ولا إعلانات ولا جمع بيانات، ومقاطعك لا تغادر جهازك.

## لقطات

| | |
| --- | --- |
| ![شاشة البداية](docs/start.png) | ![تحديد المشهد وتسميته](docs/trim.png) |
| ![بعد الحفظ ينتقل إلى المقطع التالي](docs/saved.png) | ![ملخص المساحة التي وفرتها](docs/finish.png) |

## التنزيل

نزّل `Miqsas-Setup-….exe` من [صفحة الإصدارات](../../releases/latest)، لنظام Windows 10 و11 (‏64 بت). لا يطلب التثبيت صلاحيات المسؤول.

التطبيق غير موقّع رقمياً، فقد يعرض Windows رسالة SmartScreen أول مرة: اختر «مزيد من المعلومات» ثم «تشغيل على أي حال». نزّله من هذه الصفحة وحدها، وقارن بصمته بما في `SHA256SUMS.txt` المرفق مع كل إصدار:

```powershell
Get-FileHash .\Miqsas-Setup-*.exe
```

## الاستخدام

1. اختر مجلد اللقطات أو اسحبه إلى النافذة. تُقرأ المجلدات التي بداخله أيضاً.
2. شاهد، ثم اضغط `I` عند البداية و`O` عند النهاية. أو اضغط `1` أو `2` أو `3` لتحديد آخر 15 أو 30 أو 60 ثانية من المقطع.
3. اضغط `Enter`، اكتب الاسم، ثم `Enter`.

| المفتاح | العمل |
| --- | --- |
| مسافة | تشغيل وإيقاف |
| `←` `→` | 5 ثوانٍ، ومع `Shift` ثانية |
| `,` `.` | إطار واحد |
| `X` / `M` | السرعة / كتم الصوت |
| `F` | تكبير المقطع |
| عجلة الفأرة على الشريط | تكبير |
| `Delete` | استبعده |
| `K` | أبقه كما هو |
| `S` | لاحقاً |
| `Ctrl+Z` | تراجع |

**سريع أم دقيق؟** القص السريع ينسخ المشهد بجودته الأصلية في لحظات، وقد يبدأ قبل موضعك بثانية أو أكثر. الدقيق يبدأ من موضعك تماماً، لكنه يعيد ترميز الصورة فيستغرق وقتاً أطول. تختار بينهما من الإعدادات.

## كيف تُحفظ ملفاتك

- يُكتب المقطع الجديد في ملف مؤقت، ثم تُفحص مدته ومسارات صوته وتُفك صور من أوله وآخره. بعدها فقط يُنقل الأصل إلى سلة المحذوفات ويأخذ الجديد اسمه.
- يمحو Windows نهائياً ما لا تتسع له السلة. لذلك يمسك التطبيق الملف برابط ثانٍ أثناء النقل: إن لم يصل إلى السلة فعلاً، وُضع في مجلد `_للحذف` داخل المجلد المختار.
- الأقراص التي لا تدعم الروابط الصلبة (‏exFAT وFAT32) وأقراص الشبكة بلا سلة: يذهب الأصل فيها مباشرة إلى `_للحذف`.
- إن انطفأ الجهاز في منتصف العملية، يكملها التطبيق أو يلغيها عند فتحه.
- المساحة تتحرر عند إفراغ السلة أو حذف `_للحذف`. وعندما تمتلئ السلة يحذف Windows أقدم ما فيها، فلا يعود التراجع عنه ممكناً.

## التطوير

```bash
npm ci
npm run ffmpeg:win     # على Windows، مرة واحدة. على غيره يكفي ffmpeg في PATH
npm run dev
npm test               # القص والسلة والتراجع والاسترداد على ملفات حقيقية
npm run test:e2e       # يقود التطبيق كاملاً ويتحقق من القرص
npm run dist:win       # المثبّت في dist/
```

- `src/main/core`: كل ما يمس الملفات. `disposer.ts` للسلة، و`operations.ts` لترتيب الاستبدال والتراجع والاسترداد، و`media.ts` لأوامر FFmpeg.
- `src/renderer/src`: الواجهة. `lib/fx.ts` لمشاهد القص، و`ui/icons.tsx` لعائلة الأيقونات.
- `build/icon.svg` أيقونة التطبيق، و`icon-small.svg` نسختها المبسطة للمقاسات الصغيرة.

**إصدار جديد:** ارفع رقم الإصدار في `package.json`، ثم شغّل سير «Windows» يدوياً من صفحة Actions. يبني ويختبر، ثم يجهز مسودة إصدار بالملفات وبصماتها لتراجعها وتنشرها.

## الرخصة

كود مقصاص برخصة [MIT](LICENSE). أما FFmpeg وElectron والخطوط فلأصحابها وبرخصها، والتفاصيل في [THIRD-PARTY.md](THIRD-PARTY.md).

</div>

---

## English

**Miqsas** (مقصاص, "scissors") is a free, offline Windows app for clearing out game recordings. It shows your clips one at a time: trim to the good part and name it, or send it to the Recycle Bin. The interface is in Arabic.

- Lossless fast trim, or frame-accurate trim with re-encoding (NVENC, AMF, QSV or software).
- Keeps the folder, original dates and every audio track.
- Each new file is verified before the original goes to the Recycle Bin, and undo works even after a restart.
- No network access, no account, no telemetry.

Download it from [Releases](../../releases/latest). Builds are not code-signed, so check them against `SHA256SUMS.txt`.

Miqsas code is [MIT licensed](LICENSE). FFmpeg, Electron and the fonts keep [their own licenses](THIRD-PARTY.md).
