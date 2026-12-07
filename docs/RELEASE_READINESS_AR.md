# جاهزية الإطلاق التجاري — SUPER SEZAR B24

آخر تحديث: 2026-12-07 · الفرع `release-baseline-0372` · خط الأساس `0372b8d` مدمجًا مع `main` عند `8783775`.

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
| محفظة أكبر من 16 مرشحًا | حل دقيق ≤16، وجشع+تبديل حتمي فوقه، حد 100 | `tests/strategy-portfolio.test.mjs` | آلي | `method="heuristic"` |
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
| سجل تمارين الاستيراد على الخادم | `sources_admin` + قيد وضع العرض | `tests/access.test.mjs`, `tests/import-runs-mode.test.mjs` | آلي | 401/403 للغير، 409 في demo، 422 في live |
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
| فحص جاهزية يفصل القواعد عن الإدارة | `/api/health` | `tests/commercial-release.test.mjs` | آلي | `ready/database/administrator/mode` |
| نسخ/استعادة متسقة أثناء التشغيل | قفل الاثنتين + فحص مراجع مشتركة (`case_tasks.ownerId`, `decision_log.actor_id`, `task_notifications.assignee_id`, `notification_recipients.account_id`) | `tests/backup-restore.test.mjs`, `tests/backup-online.test.mjs` | آلي | `consistency=paired-writer-lock` |
| استعادة المجموعة وفتح قضية معتمدة ودليلها | نسخ ثم استعادة ثم تشغيل التطبيق | `tests/backup-online.test.mjs`, `tests/commercial-release.test.mjs` | آلي | القضية `approved` بعد الاستعادة مع دليلها، و`caseImpact` بعد استعادة المجموعة الكاملة |
| مسار التحصيل وحزمة التمويل حتى الأثر الموثق | قضية `cash` تُغلق بقياس، وحزمة معتمدة تُربط بأثر 400 ونسخة 0.6 | `tests/commercial-release.test.mjs` | آلي (بيانات اختبار) | `stage=closed` + `caseImpact[0].reference=AR-FINAL` |
| مسار المخزون حتى الإغلاق | لا اختبار مخصص لقضية `stock` | — | مفتوح | يحتاج بيانات مخزون شركة؛ `journey` يتحقق منه عند توفره |
| مطابقة شهر مالي وحمل على حجم الشركة | `production-acceptance` | `scripts/production-acceptance.mjs` | ميداني | yلزم مضيف HTTPS وملف مطابقة وحمل |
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

شُغّل على بناء الإنتاج في **وضع live** (`SEZAR_DEMO=0`, `SEZAR_COMMERCIAL=1`، قاعدة فارغة، `/api/health` = `ready:true, mode:live`) عبر HTTP محلي، لأن مضيف HTTPS للشركة غير متاح:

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
3. **HTTPS وبيئة live**: `health` بلا `--allow-http`، مع `ready=true` و`mode=live`.
4. **المسارات الثلاثة**: مسار التحصيل وحزمة التمويل مُثبتان آليًا في `commercial-release`؛ يبقى مسار **المخزون** حتى الإغلاق على بيانات الشركة، ثم
   `journey --base https://host --cookie-file session.txt --manifest journey.json` بمفاتيح `stockCase` و`collectionCase` و`fundingId`.
5. **ألوان الاستثناءات**: إنشاء استثناء حقيقي في بيئة القبول ولقطة للشاشة.
6. **التباين**: إمّا قبول 3.77 لنص الزر، أو تحويل خلفية الأزرار إلى `#047857` (5.48) وإعادة القياس.
7. ~~**CI**~~: نُفّذت الوظائف الثلاث على الالتزام الفعلي `7fdc1bc` ونجحت جميعها، ومنها فحص المتصفح الذي يثبت زر «استعادة صلاحياتي الأساسية» لمالك ناقص الصلاحية وغيابه لغيره. لا يبقى إلا فتح طلب الدمج: رمز الوصول الحالي يدفع إلى المستودع لكنه لا يسمح بإنشاء Pull Request.

## تشغيل ما أُضيف

```bash
SEZAR_PYTHON=$PWD/.venv/bin/python npm test            # 35 + 1 اختبارًا
node --test tests/overdue-sweep.test.mjs               # المجدول وحده
node --test tests/import-runs-mode.test.mjs            # demo مقابل live
# التشغيل المجدول (نفس منطق منع التكرار):
curl -fsS -H "Authorization: Bearer $SEZAR_OVERDUE_TOKEN" https://host/api/overdue
```
