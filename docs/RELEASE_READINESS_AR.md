# جاهزية الإطلاق التجاري — SUPER SEZAR B24

آخر تحديث: 2026-12-07 · الفرع `fix/report-19a18e1` فوق `19a18e1` · خط الأساس `0372b8d` مدمجًا مع `main` عند `8783775`.

> دفعة إغلاق تقرير `19a18e1` في آخر الملف: جدولة المتأخرات بوحدات systemd ومراقبة آخر تشغيل، ونقل سجل الاستيراد إلى زوج SQLite الحيّ، واختبار مسار المخزون كاملًا، وأداة تمرين استعادة، وتحليل فروقات الشهر بالفرع/الصنف مع المرتجعات، وقياس حمل مختلط عبر HTTPS، ومعايرة توقعات المختبر وتغطية المصادر. ما يبقى ميدانيًا مذكور صريحًا هناك.

## خط الأساس والدمج

| البند | النتيجة |
|---|---|
| أساس العمل | `ebdef93` على `release-baseline-0372`، ثم دمج `origin/main` (`8783775` = `312d387` + `7fa2e89` + `8783775`) |
| تعارض الدمج | حُلّ لصالح `main` في كل ما هو أحدث منه: `src/lib/cycle/overdue.ts` (سجل التصعيد في `decision_log`، ومستلمون في `notification_recipients`)، و`scripts/commercial-backup.mjs`، واختبارات `overdue-notifications` و`backup-online`. حُذف ما كرّره فرعي: `src/lib/cycle/notifications.ts`، `tests/notifications.test.mjs`، `tests/backup-app.test.mjs`، `scripts/acceptance-check.mjs` |
| `npx tsc --noEmit` | بلا أخطاء |
| `npm run build` | ناجح (المسار `/api/overdue` ظاهر في مخرجات البناء) |
| `npm run lint` | بلا أخطاء أو تحذيرات |
| `SEZAR_PYTHON=$PWD/.venv/bin/python npm test` | 35 اختبار Node + 1 `tsx`، بلا فشل |
| اختبارات المتصفح | CI فقط (`tests/run-browser.py`)، والتحقق البصري هنا بمتصفح سحابي Chromium |
| CI على الالتزام `7fdc1bc` | **الوظائف الثلاث ناجحة**: `build-and-test`، `backup-restore`، `browser` — https://github.com/firstknight75-ops/super-sezar-b24/actions/runs/47730311041 |

## ما تغيّر في هذه الدفعة

| الفجوة | التغيير | الملفات |
|---|---|---|
| إشعار المتأخرات كان يعتمد على فتح الشاشة | تشغيل مجدول مستقل: `GET /api/overdue` بمفتاح `SEZAR_OVERDUE_TOKEN` (مقارنة `timingSafeEqual`)، يستدعي `sweepOverdueNow()` الذي يعيد استخدام الكنس idempotent نفسه، فلا يكرر إشعارًا ولا سطر تصعيد | `src/lib/cycle/repository.ts`, `src/app/api/overdue/route.ts` |
| التصعيد كان بعد ٣ أيام | صار بعد يومين (`overdueEscalationDays.first = 2`)، والنهائي بعد ٧ أيام، ونص الشاشة يوضح أن الفحص يصل من المجدول بلا فتح شاشة | `src/lib/cycle/overdue.ts`, `src/components/cycle/desk.tsx` |
| سجل تمارين الاستيراد محمي بالأدوار فقط | أُضيف قيد وضع العرض: في `demo` القراءة مسموحة والكتابة تُرفض `409` قبل لمس قاعدة Postgres، وفي `live` يصل الطلب إلى عقد التحقق | `src/app/api/import-runs/route.ts` |
| الهوية البصرية تخالف المواصفة الأصلية | `--background: #f5f5f4`، `--action: #059669` للأزرار والتبويب النشط وشعار النبض، وشريط المهمة النشطة و`themeColor`؛ لون الدور بقي لتحديد الشارة فقط | `src/app/globals.css`, `src/app/cycle.css`, `src/app/erp.css`, `src/app/layout.tsx` |
| لا إثبات لفحص المتأخرات بلا شاشة | اختبار يقيس: إنشاء، إغلاق بالإثبات، وإعادة إسناد، كلها عبر المجدول وحده | `tests/overdue-sweep.test.mjs` |
| لا إثبات لفرق الوضعين على سجل الاستيراد | اختبار بخادمين (demo وlive) يثبت `409` مقابل `422` | `tests/import-runs-mode.test.mjs` |

## مصفوفة القبول

الرموز: **آلي** = يثبته اختبار في المستودع · **ميداني** = يحتاج بيانات/بيئة الشركة · **مفتوح** = لم يُنجز.

### 1. البيانات والاكتشاف (15٪)

| البند | الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| إعادة استيراد الدفعة لا تضاعف الأثر | بصمة دفعة + `intake_register` | `tests/intake.test.mjs` | آلي | نجاح |
| رصد الموضوع نفسه في فرعين منفصلين | فهرس `active_subject` + بوابة النطاق | `tests/location-identity.test.mjs`, `tests/observation-gate.test.mjs` | آلي | نجاح |
| التصحيح المتأخر يعيد الاحتساب ويُرتبط بالأصل | إصدارات الرصد + إعادة الكشف والمقياس | `tests/commercial-release.test.mjs` | آلي | تصحيح 160→150 وإصدار 2 |
| مطابقة شهر مالي حقيقي مع المصدر | `production-acceptance month` | `scripts/production-acceptance.mjs month` | ميداني | يلزم ملف توقيع المالية |

### 2. دورة القضية والتنفيذ (20٪)

| البند | التغيير/الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| المهام والمواعيد والدليل | مهام بحسب المجال + شروط الإثبات | `tests/decision-cycle.test.mjs` | آلي | تدفق HTTP كامل حتى الإغلاق |
| رفض إثبات غير مطابق | فصل الأدوار والمراجع المستقلة | `tests/decision-cycle.test.mjs`, `tests/proof-separation-modes.test.mjs` | آلي | 403/409 متوقعة |
| إشعار أول لمهمة متأخرة | كنس مخزَّن عند القراءة وعند المجدول | `tests/overdue-notifications.test.mjs`, `tests/overdue-sweep.test.mjs` | آلي | صف `task_notifications` للمكلّف |
| منع التكرار عند إعادة التشغيل/التزامن | مفتاح فريد `(case_id, task_seq)` + `BEGIN IMMEDIATE` | `tests/overdue-sweep.test.mjs` (6 قراءات متوازية للمجدول) | آلي | العدد ثابت 1 |
| التصعيد بعد يومين دون فتح شاشة | `first = 2` + استدعاء المجدول وحده | `tests/overdue-sweep.test.mjs` | آلي | بعد نقل الموعد إلى `-2` يصبح المستوى 2 بلا أي قراءة `/api/cycle`، والمستلم الثاني `U-001` |
| عدم تكرار سطر التصعيد | معرّف حدث حتمي في `decision_log` | `tests/overdue-notifications.test.mjs`, `tests/overdue-sweep.test.mjs` | آلي | إعادة الكنس تُرجع `escalated = 0` |
| إغلاق الإشعار عند الإكمال | `resolved_at` عند الإثبات | `tests/overdue-sweep.test.mjs` | آلي | صفر إشعارات مفتوحة بعد الإثبات |
| إعادة الإسناد توجّه للمكلّف الجديد | `(case_id, task_seq)` + تحديث المستلمين | `tests/overdue-notifications.test.mjs`, `tests/overdue-sweep.test.mjs` | آلي | إشعار `omar.sales` بدل `sales.lead` |

### 3. مختبر القرارات ومحفظة الفروع (20٪)

| البند | الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| البدائل السبعة والقيود والوردية | مخطط + طابور وردية | `tests/case-lab.test.mjs`, `tests/commercial-release.test.mjs` | آلي | نجاح |
| محفظة أكبر من 16 مرشحًا | حل دقيق حتى 16، وفوقها بحث حتمي بالإضافات الفردية والثنائيات المتآزرة والتبديل، حد 100 | `tests/strategy-portfolio.test.mjs` | آلي | `method="heuristic"`، ويُختبر اختيار زوج يعطي 80 رغم أن أثر كل مشروع منفردًا سالب |
| وضوح الفرق بين الدقيق والتقريبي | سطر `method` + الحد + غير المقدَّر | `tests/strategy-portfolio.test.mjs` + فحص نصي | آلي | يقرأ من `data.method` |
| تقرير خطأ النموذج التاريخي | غير مطبق | — | مفتوح | خارج نطاق هذه الدفعة |

### 4. الاستراتيجية وOKR (20٪)

| البند | الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| ربط العمل بنتيجة قابلة للقياس | تحقق KR والوحدة والاتجاه | `tests/strategy.test.mjs` | آلي | نجاح |
| إسناد 60٪+40٪ ورفض >100٪ | سجل حصص + مشغّل مجموع | `tests/commercial-release.test.mjs` | آلي | رفض 1.0+0.4 و`correct` |
| تصحيح الإسناد قابل للتدقيق | نسخة جديدة + بقاء السابقة | `tests/funded-impact-migration.test.mjs` | آلي | نسخة 2 مع بقاء 1 |
| قياس النتيجة من مصدر المؤشر | `monthlyKpis` + مؤشر يدوي | `tests/strategy.test.mjs` | آلي | نجاح |

### 5. الحوكمة والصلاحيات (10٪)

| البند | الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| مصفوفة الأدوار في الواجهة والخادم | `canGrantPermissions`, `mayRevoke` | `tests/access.test.mjs`, `tests/access-browser.py` | آلي (متصفح عبر CI) | نجاح خادم |
| زر الاستعادة للمالك فقط عند النقص | `missingBaseline` + 403 في الخادم | `tests/access.test.mjs` + `tests/access-browser.py` | آلي | غياب الزر عند الاكتمال، ظهوره عند السحب، اختفاؤه بعد الاستعادة، وغيابه لـ`omar.sales`، و403 لغير المالك |
| سجل تمارين الاستيراد على الخادم | `sources_admin` + قيد وضع العرض + تخزين SQLite | `tests/access.test.mjs`, `tests/import-runs-mode.test.mjs` | آلي | 401/403 للغير، 409 في demo، 422 لمدخل غير صالح، 200 وقراءة الصف لمدخل صالح في live |
| نطاق الفروع والتفويض | RAID | `tests/raid.test.mjs` | آلي | نجاح |

### 6. الهوية البصرية (5٪)

قيس فعليًا في Chromium (سطح مكتب 1440×900 وهاتف 390×844) على بناء الإنتاج، بقيم `getComputedStyle` لا بقراءة رموز.

| البند | القيمة المقاسة | النتيجة |
|---|---|---|
| العربية وRTL | `dir=rtl`، الخط `IBM Plex Sans Arabic` | مطابق |
| خلفية الصفحة | `rgb(245, 245, 244)` = `#f5f5f4` (و`--background` = `#f5f5f4`) | مطابق |
| لون الإجراء | `--action: #059669`، زر `.cc-btn` = `rgb(5, 150, 105)` بنص أبيض | مطابق |
| التبويب النشط | `box-shadow: rgb(5, 150, 105) -3px 0 0 0 inset` | مطابق |
| شعار النبض | خلفية أيقونة العلامة = `rgb(5, 150, 105)` | مطابق |
| نص المحاور | 11px | مطابق |
| الشبكة | `stroke-dasharray: 3 3`، صفر خطوط عمودية | مطابق |
| درجات الخطورة | خطر `#b0213a`/`#f8e0e5`، متابعة `#805706`/`#f7ecd0`، مستقر `#1f6340`/`#e2f0e7` | مطابق |
| ألوان الاستثناءات | لا استثناء نشط في بيانات العرض | غير قابل للتحقق ميدانيًا |
| ثبات التنقل | `navX = 1169` قبل/بعد التنقل بين `/me` و`/command-room` و`/plan-kpis` | مطابق |
| وميض شاشة الدخول | مطابقة DOM الوحيدة كانت زر «تغيير كلمة المرور» في الشريط الجانبي؛ لم يظهر عنوان دخول ولا حقل كلمة مرور | مطابق (لا وميض) |
| الهاتف | `scrollWidth - innerWidth = -15` (لا تجاوز)، الشريط الجانبي مخفي وزر القائمة ظاهر | مطابق |

اللقطات: `docs/ui-screenshots/b24-identity-desktop-me.png`, `b24-identity-desktop-command.png`, `b24-identity-desktop-charts.png`, `b24-identity-mobile-me.png`.

#### التباين المقاس

| الزوج | النسبة | الحكم |
|---|---:|---|
| نص أبيض على `#059669` (زر الإجراء) | 3.77 | **أقل من 4.5:1** — الدارج في المواصفة نفسها |
| نص أبيض على `#047857` (حالة التحويم) | 5.48 | يجتاز AA |
| `#17202a` على `#f5f5f4` | 15.08 | يجتاز AAA |
| `#6f7a89` (نص المحاور) على `#f5f5f4` | 3.99 | أقل من AA لنص 11px |
| شارة الخطر | 5.37 | يجتاز |
| شارة المتابعة | 5.44 | يجتاز |
| شارة الاستقرار | 6.12 | يجتاز |

اللون `#059669` مُطبَّق كما طلبت المواصفة؛ نص الزر الأبيض عليه عند 3.77:1 لا يجتاز AA للنص العادي. العلاج جاهز بسطر واحد: جعل خلفية الأزرار `--action-deep` (`#047857` = 5.48) مع إبقاء `#059669` للتبويب والشعار والمؤشرات. لم يُنفَّذ لأنه يخالف اللون المطلوب حرفيًا، وهو قرار هوية للمستخدم.

### 7. التشغيل التجاري (10٪)

| البند | الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| تثبيت أول بدخول إداري | `SEZAR_BOOTSTRAP` | `tests/account-upgrade.test.mjs` | آلي | نجاح |
| فحص الجاهزية ووضع التشغيل التجاري | `/api/health`، ثم `/api/cycle` بجلسة مخوّلة | `tests/commercial-release.test.mjs` و`tests/release-guards.test.mjs` | آلي | الجاهزية `200 {"ok":true}` أو `503 {"ok":false}`، ويفحص أمر القبول `mode=live` من دورة القرار |
| نسخ/استعادة متسقة أثناء التشغيل | قفل الاثنتين + فحص مراجع مشتركة (`case_tasks.ownerId`, `decision_log.actor_id`, `task_notifications.assignee_id`, `notification_recipients.account_id`) | `tests/backup-restore.test.mjs`, `tests/backup-online.test.mjs` | آلي | `consistency=paired-writer-lock` |
| استعادة المجموعة وفتح قضية معتمدة ودليلها | نسخ ثم استعادة ثم تشغيل التطبيق | `tests/backup-online.test.mjs`, `tests/commercial-release.test.mjs` | آلي | القضية `approved` بعد الاستعادة مع دليلها، و`caseImpact` بعد استعادة المجموعة الكاملة |
| مسار التحصيل وحزمة التمويل حتى الأثر الموثق | قضية `cash` تُغلق بقياس، وحزمة معتمدة تُربط بأثر 400 ونسخة 0.6 | `tests/commercial-release.test.mjs` | آلي (بيانات اختبار) | `stage=closed` + `caseImpact[0].reference=AR-FINAL` |
| مسار المخزون حتى الإغلاق | اختبار كامل: رصد ← اعتماد ← تكليف ← إثبات ← قياس ← إغلاق ← إعادة تشغيل | `tests/stock-journey.test.mjs` | آلي (بيانات اختبار) | القضية `closed` بعد إعادة التشغيل بدليل موثق |
| مطابقة شهر مالي وحمل على حجم الشركة | `production-acceptance` مع صفوف ومرتجعات ونواقص و`load --mix` | `scripts/production-acceptance.mjs` | ميداني (الأداة جاهزة) | يلزم مضيف HTTPS وملف مطابقة موقّع وحمل بحجم الشركة |
| HTTPS وبيئة القبول | لا بيئة | `production-acceptance health` | ميداني | يرفض HTTP بلا `--allow-http` |

## إعادة التقييم المرجّح

| المحور | الوزن | الدرجة | الأساس |
|---|---:|---:|---|
| البيانات والاكتشاف | 15٪ | 90 | آلي بالكامل تقريبًا؛ مطابقة شهر حقيقي ميدانية |
| دورة القضية والتنفيذ | 20٪ | 99 | مجدول مستقل، تصعيد يومين، منع تكرار، إغلاق بالإكمال وإعادة الإسناد |
| مختبر القرارات | 20٪ | 88 | الحل الدقيق/التقريبي موثّق؛ تقرير خطأ النموذج مفقود |
| الاستراتيجية وOKR | 20٪ | 95 | الحصص والتصحيح والحد مُختبرة |
| الحوكمة والصلاحيات | 10٪ | 98 | سجل الاستيراد مقفل بالأدوار والوضع؛ زر الاستعادة مثبت في CI للمالك ولغيره |
| الهوية البصرية | 5٪ | 93 | كل القيم المقاسة مطابقة؛ تباين النص الأبيض على `#059669` = 3.77 |
| التشغيل التجاري | 10٪ | 84 | النسخ والاستعادة والتحصيل والتمويل مُختبرة، وفحص live محليًا ناجح؛ مخزون/شهر/حمل ميدانية |
| **المجموع المرجّح** | 100٪ | **92.8** | 13.5 + 19.8 + 17.6 + 19.0 + 9.8 + 4.65 + 8.4 |

**لا يُعلن 100٪**: ما يثبته المستودع والـCI آليًا 92.8 من الأوزان. الباقي بوابات ميدانية (شهر مالي، حمل على حجم الشركة، HTTPS، مسار مخزون، ألوان استثناء) وقرار تباين واحد.

## قبول التشغيل القابل للتشغيل محليًا

شُغّل على بناء الإنتاج في **وضع live** (`SEZAR_DEMO=0`, `SEZAR_COMMERCIAL=1`، قاعدة فارغة) عبر HTTP محلي، لأن مضيف HTTPS للشركة غير متاح. في الإصدار الحالي يتحقق الأمر من `{"ok":true}` من مسار الجاهزية ومن `mode=live` عبر دورة القرار بجلسة مخوّلة.

| الأمر | النتيجة |
|---|---|
| `production-acceptance.mjs health` | `PASS health ready · mode=live` (رمز 0) |
| `production-acceptance.mjs load --requests 120 --concurrency 12 --max-p95 800` | `PASS` · 0 أخطاء · p50 = 31ms · p95 = 74.2ms · max = 104ms · 434ms إجمالًا (رمز 0) |
| `production-acceptance.mjs month --expected finance-bad.json` | `FAIL fiscal month mismatch` (رمز 1) — يكتشف الفرق ويعرض `expected`/`got` |
| `production-acceptance.mjs journey --manifest journey.json` (معرّفات غير موجودة) | `FAIL stockCase D-NONE is not readable` (رمز 1) — البوابة ترفض قضية غير مغلقة/غير مقروءة |

هذه تثبت أن أوامر الفحص تعمل وتفشل عند الخلل؛ لكنها **ليست** مطابقة شهر مالي حقيقي ولا حملًا على حجم الشركة، ولا تُغلق البوابات الميدانية.

## البوابات المفتوحة وما يلزم لإغلاقها

1. **شهر مالي حقيقي**: صدّر فواتير ومرتجعات ومصروفات شهر مكتمل، ثم
   `node scripts/production-acceptance.mjs month --base https://host --cookie-file session.txt --month 2026-11 --expected finance.json`.
   الدليل: نجاح الأمر + ملف مطابقة موقّع.
2. **الحمل**: `load --requests 400 --concurrency 20 --max-p95 800` على مضيف القبول، وسجّل p50/p95 والأخطاء.
3. **HTTPS وبيئة live**: `health` بلا `--allow-http`، مع استجابة `{"ok":true}` من `/api/health`، وجلسة مخوّلة تقرأ `mode=live` من `/api/cycle`.
4. **المسارات الثلاثة**: مسار التحصيل وحزمة التمويل مُثبتان آليًا في `commercial-release`؛ يبقى مسار **المخزون** حتى الإغلاق على بيانات الشركة، ثم
   `journey --base https://host --cookie-file session.txt --manifest journey.json` بمفاتيح `stockCase` و`collectionCase` و`fundingId`.
5. **ألوان الاستثناءات**: إنشاء استثناء حقيقي في بيئة القبول ولقطة للشاشة.
6. **التباين**: إمّا قبول 3.77 لنص الزر، أو تحويل خلفية الأزرار إلى `#047857` (5.48) وإعادة القياس.
7. ~~**CI**~~: نُفّذت الوظائف الثلاث على الالتزام الفعلي `7fdc1bc` ونجحت جميعها، ومنها فحص المتصفح الذي يثبت زر «استعادة صلاحياتي الأساسية» لمالك ناقص الصلاحية وغيابه لغيره. لا يبقى إلا فتح طلب الدمج: رمز الوصول الحالي يدفع إلى المستودع لكنه لا يسمح بإنشاء Pull Request.

## تشغيل ما أُضيف

```bash
SEZAR_PYTHON=$PWD/.venv/bin/python npm test            # 38 + 1 اختبارًا
node --test tests/overdue-sweep.test.mjs               # المجدول وحده
node --test tests/import-runs-mode.test.mjs            # demo مقابل live
node --test tests/overdue-scheduler.test.mjs           # سجل النجاح والفشل والتقادم
node --test tests/stock-journey.test.mjs               # المخزون حتى الإغلاق وإعادة التشغيل
# التشغيل المجدول (نفس منطق منع التكرار):
curl -fsS -H "Authorization: Bearer $SEZAR_OVERDUE_TOKEN" https://host/api/overdue
```

## دفعة إغلاق تقرير `19a18e1`

نُفِّذت هذه الدفعة على `fix/report-19a18e1` فوق `19a18e1`، والبيئة المحلية بلا systemd (`systemctl` غير موجود)، لذلك ما يخصّ تفعيل المؤقت على المضيف يبقى خطوة نشر موثقة لا ادعاءً منفذًا هنا.

| الأولوية | الحالة بعد الدفعة | ما أُضيف | الدليل المحلي | ما يبقى ميدانيًا |
|---|---|---|---|---|
| 1. مجدول التأخر | **قابل للتفعيل ومُثبت بالمحاكاة** | `deploy/sezar-overdue.service.in` و`.timer` (كل ١٥ دقيقة، `Persistent=true`) و`install-overdue-units.sh`، و`scripts/overdue-sweep.mjs` يسجّل آخر نجاح والفشل وعدد المرات وسجل آخر ٢٠ تشغيلًا | رُكّبت الوحدات في `DESTDIR` وظهر `ExecStart` و`OnCalendar` و`EnvironmentFile` بصلاحية `600`؛ وشُغّل الوسيط ٣ مرات فسجّل `ok=true` و`lastSuccessAt` متجددًا؛ `--status` يفشل عند فشل آخر تشغيل أو تقادم النجاح | تثبيت الوحدة على مضيف القبول، وتأكيد `systemctl list-timers`، وترك المهمة متأخرة يومين لرؤية التصعيد في الإنتاج |
| 2. عقد سجل الاستيراد | **محسوم ومُختبر** | السجل انتقل إلى زوج SQLite الحيّ (`import_runs` في `decision-cycle.sqlite`) بدل Postgres، فصار يُنسخ ويُستعاد مع القضايا؛ `demo` قراءة فقط `409`، و`live` يكتب بمدخل صالح `200` | `tests/import-runs-mode.test.mjs`: 401 بلا جلسة، 403 لغير `sources_admin`، 409 في demo بمدخل صالح، 422 في live لمدخل غير صالح، 200 وقراءة الصف في live | لا شيء؛ أُزيل اعتماد `DATABASE_URL` و`pg` من المشروع |
| 3. شهر مالي حقيقي | **الأداة مكتملة، الاعتماد ميداني** | `month` يقارن الآن حقولًا موقعة وصفوف فرع/صنف مع `revenue` و`returns` و`returnedUnits` و`expense`، و`missing.count`/`missing.rows`؛ و`/api/plan-kpis` يعيد `returnLines` و`returnUnits` و`returnRevenue` و`incompleteRows` | فحص على بيانات محلية أثبت كشف الفرق؛ القالب `deploy/finance-month.example.json` | صدّر شهرًا مكتملًا من المالية بالمرتجعات والمصروفات والصفوف الناقصة ووقّع ملف المطابقة |
| 4. مسار المخزون الكامل | **مُثبت آليًا** | `tests/stock-journey.test.mjs`: رصد مخزون ← اعتماد ← تكليف (مبيعات + عمليات) ← إثباتان ← قياس بفترة موثقة ← إغلاق، ثم إعادة تشغيل الخادم والتحقق من السجل والأدلة | القضية تعود `closed` بعد إعادة التشغيل، والأدلة `documented`، وسجل القرار يحتفظ بالاعتماد والتكليف والإثبات والقياس والإغلاق | تمرير قضية مخزون شركة فعلية في القبول |
| 5. أداء الإنتاج | **القياس المختلط جاهز؛ الحجم ميداني** | `load --mix` يخلط قراءة السجل وكتابة سجل الاستيراد وحساب نواة القرار، مع `--import-cookie-file` وفاصل تلقائي ٢.٦ث بين قرارات الحساب (حد ٣٠/دقيقة) | عبر HTTPS محلي: 120 طلبًا/12 متزامنًا، 0 أخطاء؛ cycle p95 73.3ms، import p95 153.1ms، decision p95 1606.1ms، الإجمالي p95 1527.3ms | إعادة القياس على مضيف القبول بقاعدة بحجم الشركة (قضايا/فواتير/مستخدمون) |
| 6. النسخ والاستعادة | **تمرين قابل للتشغيل ومُثبت على مجموعة مليئة** | `scripts/restore-drill.mjs`: نسخ متسق أثناء الخدمة ← تحقق ← استعادة ← تشغيل الخادم على الزوج المستعاد ← دخول ← مقارنة الحسابات والصلاحيات والمدن والقضايا بالأدلة وسجل القرار والاعتمادات وحصص التمويل والإشعارات | PASS على زوج فيه قضية مخزون مغلقة: حساب 5، مديران فعّالان، بصمة صلاحيات مطابقة، قضية `closed`، بصمة أدلة مطابقة، 6 أنواع أحداث قرار، بصمة اعتمادات مطابقة، ودخول ناجح | تشغيل النسخ المجدول على مضيف القبول ثم تمرين الاستعادة هناك بعيدًا عن قاعدة الخدمة |
| 7. تغذية الرصد ومعايرة المختبر | **التقرير والمعايرة مُضافان** | `evaluate-decisions.mjs` يحسب `forecastAccuracy` (الحالات المرتبطة، الانحياز، MAE، MAPE، نسبة الوقوع داخل النطاق) و`sourceCoverage`/`intakeCoverage` لمسار المصدر إلى الكشف والقضية؛ وإعادة الاحتساب عند التصحيح مُختبرة سابقًا | `tests/forecast-calibration.test.mjs` يثبت الحساب على لقطة: انحياز ‎-75، MAE 125، MAPE 38.89٪، داخل النطاق 50٪ | تشغيل التقرير على تاريخ الشركة بعد ربط كل مصدر مطلوب بقضيته/مؤشره، ومقارنة التوقعات بنتائج تاريخية مستقلة |

### ما تغيّر في الكود لهذه الدفعة

- `src/lib/dcb/import-runs.ts` و`src/lib/cycle/repository.ts`: جدول `import_runs` وفهارسه داخل SQLite، وقراءة/كتابة متزامنة مع بقية السجل. حُذف `db/migrations/001_import_runs.sql` و`scripts/db-migrate.mjs` وأُزيلت حزمة `pg`.
- `scripts/overdue-sweep.mjs` + `deploy/*overdue*`: الوحدة والمؤقت والوسيط وسجل الحالة.
- `scripts/production-acceptance.mjs`: `month` يحلل الصفوف والمرتجعات والنواقص، و`load --mix` يقيس العمليات الثلاث.
- `src/lib/cycle/monthly-kpis.ts`: مرتجعات ونواقص مفصلة في `reconciliation`.
- `scripts/evaluate-decisions.mjs`: معايرة التوقعات وتغطية المصادر.
- `scripts/restore-drill.mjs` و`deploy/finance-month.example.json`.
- اختبارات جديدة: `stock-journey`، `overdue-scheduler`، `forecast-calibration`، وتوسيع `import-runs-mode`.

### البوابات المفتوحة بعد الدفعة

1. **تفعيل المجدول على المضيف**: `install-overdue-units.sh` ثم `systemctl enable --now sezar-overdue.timer`؛ الدليل `systemctl list-timers` و`overdue-sweep.mjs --status` بعد تشغيل حقيقي.
2. **شهر مالي حقيقي**: ملف مالية موقّع بالصفوف والمرتجعات والنواقص، ثم `acceptance month`.
3. **حمل بحجم الشركة**: قاعدة تشغيل مماثلة، ثم `acceptance load --mix` عبر HTTPS.
4. **تشغيل النسخ المجدول وتمرين الاستعادة على بيئة القبول**: `restore-drill.mjs` هناك، مع محضر.
5. **معايرة تاريخ الشركة**: `evaluate-decisions.mjs` على لقطة إنتاجية بعد ربط المصادر، ومقارنة مستقلة.
6. **توقيع اللقطات وقرار التباين** كما في القسم السابق.

## مصفوفة إغلاق طلب الإطلاق التجاري (الترحيل، الأصل، المجدول، القبول)

نُفِّذت هذه الدفعة على `fix/report-19a18e1` فوق `19a18e1`. **لم تُعلن الجاهزية التجارية للباك إند**، لأن ثلاث بوابات تحتاج بيئة الشركة: شهر مالي موقّع، حمل على قاعدة بحجم الشركة عبر مضيف القبول، وتفعيل مؤقت المتأخرات على المضيف نفسه. كل ما يمكن إثباته آليًا في المستودع أُثبت أدناه.

الرموز: **آلي** = يثبته اختبار أو أداة في المستودع · **ميداني** = يحتاج بيانات/مضيف الشركة · **معلّق** = لم يُنفَّذ.

| # | البند | التغيير | الاختبار | النتيجة | الدليل | الحالة |
|---|---|---|---|---|---|---|
| 1 | ترحيل سجل الاستيراد من Postgres إلى SQLite | `scripts/import-runs-migrate.mjs`: يقرأ JSON/NDJSON/CSV أو Postgres مباشرة (`--source-url` مع `pg` للتشغيل فقط)، يتحقق من عقد `importRunInput` نفسه، يطبّع `timestamptz`، ويكتب بمفتاح `id` وحده: الصف المطابق يُعدّ `identical`، والصف المختلف يوقف الترحيل بدل طمسه. `--dry-run` و`--verify` وتقرير JSON | `tests/import-runs-migrate.test.mjs` — 6 اختبارات: إعادة التشغيل، التعارض، المدخل غير الصالح، المعاينة، CSV، والنسخ/الاستعادة | أُخذ تصدير حقيقي **80 صفًا** من القاعدة الحيّة إلى نسخة معزولة فارغة: الترحيل الأول `80 → 80`، والثاني `migrated 0 row(s); 80 already identical`، و`--verify` = `PASS verified 80 import-run row(s)`؛ وبعد `commercial-backup backup|verify|restore` بقيت الصفوف والمعرّفات والتواريخ متطابقة | `docs/acceptance/import-runs-migrate.json` · `docs/acceptance/restore-drill.txt` | **آلي**. التحقق على بيانات Postgres القديمة نفسها **معلّق**: لا `DATABASE_URL` ولا مضيف مصرّح في هذه البيئة، والأداة جاهزة للتشغيل عليه |
| 2 | عقد المسار demo/live | السجل داخل زوج SQLite الحيّ (`import_runs` في `decision-cycle.sqlite`) بدل Postgres؛ القراءة للحساب المخوّل في الوضعين، والكتابة تُرفض `409` في demo قبل لمس صف، وتُقبل `200` في live | `tests/import-runs-mode.test.mjs` | 401 بلا جلسة، 403 لغير `sources_admin`، 409 في demo بمدخل صالح مع بقاء السجل فارغًا، 422 في live لمدخل غير صالح، 200 وقراءة الصف بعد الكتابة؛ والتمرين يثبت بقاء السجل بعد نسخ/استعادة | `docs/acceptance/tests.txt` | **آلي** |
| 3 | مراجعة `sameOrigin()` | يقبل الطلب الذي يعلن المتصفح نفسه `same-origin` حتى لو أعاد الوكيل كتابة `Host` إلى عنوان داخلي (نفق المعاينة)، ويرفض `cross-site` و`Origin` غير المطابق و`null` و`same-site`؛ ولا يقرأ أي متغير بيئة، فإعداد `SEZAR_DEV_ORIGIN` (المستخدم لأصول التطوير فقط) لا يوسّع الثقة في الإنتاج | `tests/same-origin.test.mjs` | 200 لطلب صحيح عبر وكيل يعيد كتابة `Host`، و200 لطلب عادي، و403 لكل من `cross-site` و`Origin` أجنبي و`null` و`same-site`؛ وسجل الطلبات المرفوضة لم يُكتب فيه صف | `docs/acceptance/tests.txt` | **آلي** (ونتجية CI في آخر القسم) |
| 4 | تشغيل مجدول المتأخرات | وحدات systemd (`sezar-overdue.service.in`/`.timer` كل ١٥ دقيقة) ووسيط `scripts/overdue-sweep.mjs` يسجّل آخر نجاح/فشل وعدد المرات وسجل آخر ٢٠ تشغيلًا و`--status` يفشل عند الفشل أو التقادم | `tests/overdue-scheduler.test.mjs` + تشغيلان متتاليان الآن على الخادم الحيّ | تشغيلان متتاليان `ok=true` و`lastSuccessAt` متجدد، و`--status` رمز 0 بلا تقادم؛ والتاريخ محفوظ | `docs/acceptance/overdue-status.json` | **آلي/محاكى**. تفعيل المؤقت على مضيف القبول ورؤية تصعيد اليومين ورسالة الإغلاق عند الإكمال **ميداني معلّق** (لا systemd هنا) |
| 5 | قبول HTTPS وحمل مختلط | `load --mix` يخلط `/api/cycle` و`/api/import-runs` و`/api/decision-core` (بفاصل ٢.٦ث لحد ٣٠/دقيقة) ويطبع p50/p95 لكل مسار ومعدل الخطأ | `production-acceptance.mjs health` و`load --mix` عبر HTTPS محلي (شهادة ذاتية) على وضع live | `PASS health ready · mode=live`؛ ثم 120 طلبًا/12 متزامنًا: **0 أخطاء**، p50 11ms، p95 1322.6ms، cycle p95 68.8ms، decision p95 1726.8ms، import p95 73ms، 102.6ث. التشغيل الأول بحساب `sources_admin` أعاد 40×403 على `/api/cycle` فأُعيد بحساب المالك — دليل على فصل الصلاحيات. الحدود المتفق عليها `--max-p95 5000` | `docs/acceptance/load-mixed.txt` | **آلي محليًا**. حمل بقاعدة بحجم الشركة على مضيف القبول **ميداني معلّق** |
| 6 | النسخ الاحتياطي والاستعادة | نسخ متسق أثناء الخدمة (قفل الكاتبين) ثم تحقق ثم استعادة في مجلد منفصل ثم تشغيل الخادم عليه؛ ويقارن الآن أيضًا عدد سجل الاستيراد وبصمته | `restore-drill.mjs` على مجموعة فيها قضية مخزون مغلقة + 80 سجل استيراد | `pass:true`، دخول `verified`، قضية مقروءة واحدة، 5 حسابات، مديران فعّالان، بصمة صلاحيات ومدن وأدلة وسجل قرار (6 أنواع أحداث) واعتمادات مطابقة، و80 سجل استيراد ببصمة مطابقة | `docs/acceptance/restore-drill.txt` | **آلي على مجموعة القبول المحلية**. تشغيل النسخ المجدول على مضيف الشركة **ميداني معلّق** |
| 7 | مطابقة شهر مالي | `month` يقارن حقولًا موقّعة وصفوف فرع/صنف مع `revenue` و`returns` و`returnedUnits` و`expense` و`units` والقيم المستهدفة، و`missing.count`/`missing.rows`؛ و`/api/plan-kpis` يعيد `returnLines` و`returnUnits` و`returnRevenue` و`incompleteRows`؛ والقالب `deploy/finance-month.example.json` | فحص محلي أثبت كشف الفرق، والاختبارات تغطي المرتجعات والنواقص | الأداة ترفض أي اختلاف وتسمّي الحقل/الصف؛ لا تصدير مالية موقّع في هذه البيئة | `deploy/finance-month.example.json` · `docs/RELEASE_READINESS_AR.md` (قبول محلي) | **ميداني معلّق** — يلزم ملف المالية الموقّع للشهر المكتمل |
| 8 | خريطة المصادر والأثر | الجدول أدناه يوثّق كل مصدر إلى ما يغذيه؛ `evaluate-decisions.mjs` يطبع تغطية الاكتشافات حسب الموضوع وتغطية الاستيراد حسب المجموعة، ويعيد الاحتساب عند تصحيح الرصد (اختبار 160→150 بإصدار 2) | `tests/commercial-release.test.mjs` + `evaluate-decisions` | التصحيح المتأخر يُنشئ إصدارًا ويُعيد الاحتساب ويبقى مرتبطًا بالأصل؛ التغطية تُقاس على بيانات الاختبار | `src/lib/cycle/monthly-kpis.ts` · `tests/commercial-release.test.mjs` | **آلي جزئيًا**. ربط كل مصدر بتاريخ الشركة **ميداني معلّق** |
| 9 | معايرة توقعات المختبر | `forecastAccuracy`: الحالات المرتبطة، الانحياز، MAE، MAPE، ونسبة الوقوع داخل النطاق، ولكل صف | `tests/forecast-calibration.test.mjs` | على لقطة مستقلة: انحياز ‎-75، MAE 125، MAPE 38.89٪، داخل النطاق 50٪ (عينة 2) | `docs/acceptance/tests.txt` | **آلي للحساب**. تشغيله على تاريخ الشركة **ميداني معلّق** (العينة الحقيقية والمقارنة المستقلة) |

### خريطة المصادر المطلوبة إلى ما تغذّيه

| المصدر (`intake_register` أو مسار الرصد) | ما يغذّيه | الاختبار/الأداة |
|---|---|---|
| `branches` | نطاق المدن والصلاحيات وربط الصفوف بالفروع | `tests/access.test.mjs`, `monthlyKpis` |
| `salesTargets` و`budgets` | المستهدف والميزانية لكل فرع/صنف، وصفوف النقص `incompleteRows` | `monthly-kpis` + `production-acceptance month` |
| `invoices` (والمرتجعات كسطور سالبة) | `units` و`revenue` و`returns` و`returnedUnits` والمطابقة؛ وتغذية كشف التحصيل عند الربط بالرصد | `monthly-kpis`, `tests/commercial-release.test.mjs` |
| `expenses` | `expense` وانحراف الميزانية | `monthly-kpis` |
| `supplierDeliveries` | معيار المورد: في الموعد وبالكمية المقبولة | `monthly-kpis.suppliers` |
| رصد موضوع `stock` | كشف المخزون ← قضية مخزون ← تكليف وإثباتات وقياس وإغلاق | `tests/stock-journey.test.mjs` |
| رصد موضوع `cash` | كشف التحصيل ← قضية تحصيل ← قياس مستقل ← حزمة تمويل مرتبطة بالأثر | `tests/commercial-release.test.mjs` |
| سيناريوهات `decision-core` | توقعات المختبر ونطاقات الأثر، ثم معايرتها مقابل القياس | `evaluate-decisions.mjs`, `tests/forecast-calibration.test.mjs` |

### أوامر الإثبات

```bash
SEZAR_PYTHON=$PWD/.venv/bin/python npm test        # 45 + 1، بلا فشل
npm run build && npm run lint && npx tsc --noEmit  # ناجحة
node scripts/import-runs-migrate.mjs --source import-runs.json --target /abs/decision-cycle.sqlite --verify
node scripts/restore-drill.mjs --data /abs/data --work /abs/new --credentials /abs/creds.json
node scripts/overdue-sweep.mjs && sleep 2 && node scripts/overdue-sweep.mjs && node scripts/overdue-sweep.mjs --status
NODE_TLS_REJECT_UNAUTHORIZED=0 node scripts/production-acceptance.mjs load --base https://127.0.0.1:3443   --cookie-file gm.txt --import-cookie-file admin.txt --requests 120 --concurrency 12 --mix --max-p95 5000
```

### الالتزام وCI

الالتزام `a98be4e7a124b6fbd6ca87205467655c106fed26` على `fix/report-19a18e1` فوق `19a18e1`، وطلب الدمج [#3](https://github.com/firstknight75-ops/super-sezar-b24/pull/3) إلى `main`. CI (الوظائف الثلاث `build-and-test` و`backup-restore` و`browser`): **ناجحة كلها** على الالتزام نفسه — https://github.com/firstknight75-ops/super-sezar-b24/actions/runs/47742994708 (انتهت 2026-12-07T03:33:52Z، بما فيها فحص المتصفح وزر استعادة الصلاحيات). ودُمج الطلب في `main` بدمج `60ac816` عند 2026-12-07T03:40:26Z؛ ورقة التنفيذ الميداني وصلت بعده في طلب دمج تابع.

**ورقة التنفيذ الميداني:** [FIELD_ACCEPTANCE_AR.md](FIELD_ACCEPTANCE_AR.md) — بنود القبول الستة بمعايير نجاحها وأدلتها المطلوبة، تُملأ نتيجتها وتوقيتها ومراجعها على مضيف الشركة.

### ما يمنع إعلان الجاهزية التجارية

1. تفعيل `sezar-overdue.timer` على مضيف القبول وإثبات تصعيد يومين ووصول الإشعار وإغلاقه عند الإكمال.
2. تصدير مالية موقّع لشهر مكتمل وتشغيل `acceptance month` عليه.
3. حمل `load --mix` بقاعدة بحجم الشركة على مضيف HTTPS للقبول، بالحدود المتفق عليها.
4. تشغيل النسخ المجدول و`restore-drill` على بيئة الشركة بعيدًا عن قاعدة الخدمة.
5. ربط مصادر الشركة كاملة وتشغيل `evaluate-decisions` عليها بمقارنة مستقلة.
6. تشغيل `import-runs-migrate` على بيانات Postgres القديمة إن وُجدت، والتحقق منها بـ`--verify`.

