# جاهزية الإطلاق التجاري — SUPER SEZAR B24

آخر تحديث: 2026-12-07 · الفرع `main` · خط الأساس: `312d3875` (بعد دفعة `0372b8d7`). لا تُعلن 100٪ قبل اجتياز البوابات الميدانية الثلاث في آخر الملف.

## خط الأساس المثبّت

| البند | النتيجة |
|---|---|
| `npm run build` | ناجح |
| `npm run lint` و`npx tsc --noEmit` | ناجحان |
| `npm test` (Node + tsx) | 33 اختبار Node + اختبار tsx، بلا فشل |
| فحص Chromium | نُفّذ عبر متصفح السحابة على 1440×900 و390×844؛ لقطتان في `artifacts/identity-desktop.png` و`artifacts/identity-mobile.png` |

حُفظت الأعمال السابقة كما هي: تصحيحات الرصد بإصدارات، سجل حصص الأثر `funded_impact_share` ومشغّل 100٪، الحل الدقيق/التقريبي للمحفظة وحد 100، وفصل `database`/`administrator` في `/api/health`.

## ما تغيّر في هذه الدفعة

| الفجوة | التغيير | الملفات | الدليل |
|---|---|---|---|
| الإشعار المخزَّن لم يكن موجَّهًا | جدول `notification_recipients` يوجّه الإشعار إلى المكلّف بحسابه (أو حامل الدور بصلاحية `tasks` عند غياب حساب)، ويضيف صاحب التصعيد عند المستوى ٢ و٣ من `raid_owner`/`role_holder` لسياق `action_completion`، وإلا حساب المالك بصلاحية الموافقات. الإعادة تقلب المستقبل | `src/lib/cycle/overdue.ts`, `src/lib/cycle/repository.ts`, `src/app/api/cycle/route.ts` | `tests/overdue-notifications.test.mjs` |
| لا مسار لإعادة إسناد مهمة جارية | `assign` مسموح من `assigned` إلى `assigned` بحدث «إعادة تكليف التنفيذ»، والواجهة تعرض «أعد تكليف الفريق» | `src/lib/cycle/transitions.ts`, `src/lib/cycle/actions.ts`, `src/components/cycle/ui.tsx` | `tests/overdue-notifications.test.mjs` |
| سجل تمارين الاستيراد كان يُقرأ ويكتب لأي حساب مسجَّل | `sources_admin` على `GET` و`POST` في `/api/import-runs` | `src/app/api/import-runs/route.ts` | `tests/access.test.mjs` (403 لغير المدير) |
| النسخ يطلب إيقاف الكتابة | `node:sqlite backup()` للقطة WAL متسقة مع `busy_timeout`، والتعليمات توضح أن القاعدتين لقطتان متقاربتان لا معاملة واحدة | `scripts/commercial-backup.mjs`, `docs/COMMERCIAL_RUNBOOK_AR.md` | `tests/backup-restore.test.mjs`, `tests/backup-online.test.mjs` (نسخ أثناء الخدمة، استعادة، فتح قضية ودليلها) |
| الواجهة لا تفرّق الحل الدقيق من التقريبي | ملاحظة صريحة تحت نتائج التخصيص: دقيق حتى 16 مرشحًا، وتقريبي حتمي فوقه مع حد 100 | `src/components/cycle/strategy-portfolio.tsx` | `tests/strategy-portfolio.test.mjs` (طريقة `heuristic` وحد 100) |
| الهوية البصرية انحرفت عن القيم المعتمدة | الخلفية `#f5f5f4`، الإجراء `#059669`، محاور الرسوم 11px، والشبكة أفقية متقطعة فقط | `src/app/globals.css`, `src/app/cycle.css`, `src/lib/chart-theme.ts` | فحص Chromium: القيم المقروءة أدناه |
| لا أدوات قبول إنتاج قابلة للتشغيل | أمر `npm run acceptance` بأربعة أوامر: `health` و`load` و`month` و`journey` | `scripts/production-acceptance.mjs`, `package.json` | تشغيل `health` و`load` محليًا: نجاح |

## الترحيلات

- جدولان جديدان: `task_notifications` (إشعار واحد لكل `case_id,task_seq`) و`notification_recipients` (مستقبل لكل نوع: assignee/escalation). إشعارات الدفعة السابقة تُرقّى بإضافة عمود `assignee_id` عند أول تشغيل.
- لا حذف ولا إعادة تسمية لأي جدول أو عمود؛ النسخ الاحتياطية القديمة تعمل بعد الترقية.
- التصعيد يبقى في `decision_log` غير القابل للتعديل بمعرّف حدث حتمي `task-overdue:<case>:<seq>:<level>`.

## مصفوفة القبول

الرموز: **آلي** = يثبته اختبار في المستودع · **مقروء** = قيم مقروءة من Chromium في هذه الجلسة · **ميداني** = يحتاج بيئة الشركة أو توقيعها.

### 1. البيانات والاكتشاف (15٪)

| البند | التغيير/الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| إعادة استيراد الدفعة لا تضاعف الأثر | بصمة دفعة + معرفة مفتاح الصف | `tests/intake.test.mjs` | آلي | بلا فشل |
| رصد الموضوع نفسه في فرعين | فهرس `active_subject` وبوابة النطاق | `tests/location-identity.test.mjs`, `tests/observation-gate.test.mjs` | آلي | بلا فشل |
| التصحيح المتأخر يعيد الاحتساب | إصدارات الرصد + إعادة احتساب المقياس والكشف | `tests/commercial-release.test.mjs` | آلي | 160→150، إصدار 2 |
| أعداد البنود والمجاميع | تسوية الفواتير والهدف الشهري | `tests/plan-kpis.test.mjs` | آلي | بلا فشل |
| مطابقة شهر مالي حقيقي | أداة `acceptance month` تقارن حقول `/api/plan-kpis` بملف المالية | `scripts/production-acceptance.mjs` | ميداني | يلزم `finance.json` موقّع |

### 2. دورة القضية والتنفيذ (20٪)

| البند | التغيير/الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| قوالب المهام والموعد والدليل | مهام بحسب المجال + شروط إثبات | `tests/decision-cycle.test.mjs` | آلي | بلا فشل |
| رفض إثبات غير مطابق | فصل الأدوار والمراجع المستقلة | `tests/decision-cycle.test.mjs`, `tests/proof-separation-modes.test.mjs` | آلي | بلا فشل |
| الإغلاق بالقياس أو دورة تصحيح | `correction_archive` وتاريخ الدورات | `tests/decision-cycle.test.mjs` | آلي | بلا فشل |
| أول إشعار متأخر يصل المكلّف فقط | مستقبل `assignee` في قاعدة البيانات | `tests/overdue-notifications.test.mjs` | آلي | 8 قراءات متكررة/متزامنة ⇒ صف واحد |
| منع التكرار عند إعادة التشغيل والفحص المتزامن | مفتاح فريد + `BEGIN IMMEDIATE` + معرّف حدث حتمي | `tests/overdue-notifications.test.mjs` | آلي | إعادة تشغيل الخادم تُبقي صفًا واحدًا وسجل تصعيد واحدًا |
| إكمال المهمة يغلق الإشعار | `resolved_at` عند إثبات التنفيذ | `tests/overdue-notifications.test.mjs` | آلي | الإشعار يختفي بعد `proof` |
| إعادة الإسناد تنقل الإشعار | تحديث المستقبلين كل كنس | `tests/overdue-notifications.test.mjs` | آلي | المكلّف السابق لا يستلم، الجديد يستلم |
| تصعيد واحد فقط لكل حد | ٣ أيام ثم ٧ أيام في `decision_log` | `tests/overdue-notifications.test.mjs` | آلي | مستوى 2 ⇒ سجل واحد مع 8 قراءات |

### 3. مختبر القرارات ومحفظة الفروع (20٪)

| البند | التغيير/الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| البدائل السبعة | مخطط يشترط «الاستمرار» | `tests/case-lab.test.mjs` | آلي | بلا فشل |
| رصيد مشترك وطابور وردية | تحقق القيود | `tests/case-lab.test.mjs` | آلي | بلا فشل |
| محفظة أكبر من 16 | دقيق حتى 16، تقريبي حتمي حتى 100 | `tests/strategy-portfolio.test.mjs` | آلي | 20 ⇒ 18 اختيارًا، 1647، تكرار مطابق |
| وضوح الفرق بين الدقيق والتقريبي في الواجهة | ملاحظة `method` و`candidateLimit` تحت النتائج | `src/components/cycle/strategy-portfolio.tsx` | مقروء | النص يظهر مع نتيجة التخصيص |
| تقرير خطأ النموذج التاريخي | غير مطبق | — | مفتوح | لا دليل |

### 4. الاستراتيجية وOKR (20٪)

| البند | التغيير/الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| ربط العمل بنتيجة قابلة للقياس | تحقق KR والوحدة والاتجاه | `tests/strategy.test.mjs` | آلي | بلا فشل |
| إسناد 60٪ + 40٪ ورفض >100٪ | سجل الحصص + مشغّل المجموع | `tests/commercial-release.test.mjs`, `tests/funded-impact-migration.test.mjs` | آلي | المجموع = 1، رفض 110٪ |
| تصحيح الإسناد قابل للتدقيق | نسخة جديدة مع بقاء السابقة | `tests/funded-impact-migration.test.mjs` | آلي | نسخة 2 و0.55 |
| قياس النتيجة من مصدر المؤشر | `monthlyKpis` والقراءة اليدوية | `tests/strategy.test.mjs` | آلي | بلا فشل |

### 5. الحوكمة والصلاحيات (10٪)

| البند | التغيير/الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| مصفوفة الأدوار في الواجهة والخادم | `canGrantPermissions`, `mayRevoke` | `tests/access.test.mjs`, `tests/access-browser.py` | آلي (متصفح عبر CI) | 422 للمالك، 403 للآخرين |
| زر «استعادة صلاحياتي الأساسية» | يظهر للمالك فقط عند نقص حزمة دوره، ويختفي بعد الاستعادة | `tests/access-browser.py` | آلي (متصفح عبر CI) | غياب عند الاكتمال، ظهور عند النقص، اختفاء بعد الاستعادة، غياب لأي دور آخر |
| صلاحية طلب الاستعادة على الخادم | المالك فقط، ويستعيد حزمة دوره ويصفّر نطاقه | `tests/access.test.mjs` | آلي | `restoredUser.permissions` = baseline |
| صلاحيات سجل تمارين الاستيراد | `sources_admin` على القارئ والكاتب | `tests/access.test.mjs` | آلي | 403 لغير المدير |
| تغطية سجل التمارين والتدقيق | `import_runs` و`account_audit` | — | مفتوح جزئيًا | يلزم تقرير تدقيق فترة |

### 6. الهوية البصرية (5٪)

قيم Chromium المقروءة بعد الإصلاح (1440×900 و390×844) على `/me` و`/command-room`:

| البند | القيمة المقروءة | النتيجة | الدليل |
|---|---|---|---|
| العربية والاتجاه | `dir=rtl`, `lang=ar` | مقروء | فحص DOM |
| الخط | `"IBM Plex Sans Arabic", system-ui…` | مقروء | `font-family` المحسوب |
| خلفية التطبيق | `rgb(245,245,244)` = `#f5f5f4` | مقروء | `body` background |
| لون الإجراء | `rgb(5,150,105)` = `#059669` على الزر الأساسي | مقروء | `.cc-btn` background |
| نص المحاور | `11px` | مقروء | `.recharts-cartesian-axis-tick text` |
| الشبكة | أفقية فقط، `stroke-dasharray: 3px, 3px` | مقروء | لا خطوط شبكة رأسية |
| درجات الخطورة | حمراء `rgb(248,224,229)`/`rgb(176,33,58)`، عنبرية `rgb(247,236,208)`/`rgb(128,87,6)` | مقروء | شارات `cc-red`/`cc-amber` |
| ألوان الاستثناءات | رموز `--danger` و`--warn` و`--ok` و`--info` مع أيقونة لكل نبرة | مقروء | `components/ui/alert.tsx` |
| ثبات التنقل | صندوق القائمة نفسه قبل/بعد الانتقال، و`aria-current` يتغير | مقروء | إحداثيات متطابقة، CLS ≈ 0.016 |
| وميض شاشة الدخول | لا يظهر `.erp-login` مع جلسة صحيحة عند إعادة التحميل | مقروء | مراقب DOM قبل التحميل |
| الهاتف | لا تجاوز أفقي، قائمة الدرج تعمل | مقروء | 390×844، `scrollWidth-clientWidth=0` |

الإصلاحات: كانت الخلفية `#f3f0e8` والإجراء نحاسيًا `#a8832a` والمحاور 12px، فحُوّلت إلى القيم المعتمدة أعلاه. يبقى توقيع المالك على اللقطتين ضمن محضر القبول.

### 7. التشغيل التجاري (10٪)

| البند | التغيير/الموجود | الاختبار | النتيجة | الدليل |
|---|---|---|---|---|
| تثبيت أول بدخول إداري | `SEZAR_BOOTSTRAP` مرة واحدة | `tests/account-upgrade.test.mjs` | آلي | بلا فشل |
| فصل جاهزية القاعدة عن حساب الإدارة | `database`/`administrator`/`mode` | `tests/commercial-release.test.mjs` | آلي | `ready=true` فقط عند الاثنين |
| نسخ أثناء التشغيل | لقطة WAL متسقة لكل قاعدة | `tests/backup-restore.test.mjs`, `tests/backup-online.test.mjs` | آلي | نسخ مع 6 قراءات متزامنة ثم استعادة |
| استعادة المجموعة وفتح قضية معتمدة بدليلها | جلسة جديدة بعد الاستعادة (تُلغى الجلسات) | `tests/backup-online.test.mjs` | آلي | القضية `assigned` ودليل `sales` محفوظ |
| أدوات القبول | `health` و`load` و`month` و`journey` | `scripts/production-acceptance.mjs` | قابلة للتشغيل | `health` و`load` نجحا محليًا (20 طلبًا، p95 93ms) |
| الحمل على حجم الشركة | يلزم قاعدة بحجم التشغيل | `acceptance load` | ميداني | يلزم تقرير p95/الأخطاء |
| HTTPS ومساري القضيتين وحزمة التمويل | يلزم بيئة القبول والبيانات | `acceptance health` و`journey` | ميداني | يلزم محضر قبول |

## قبول الإنتاج — كيف يُشغَّل

على بيئة القبول عبر HTTPS، بعد أخذ قيمة كوكي `sezar_session` لحساب القبول في ملف خاص (لا يُرفع للمستودع):

```bash
npm run acceptance -- health  --base https://sezar.example --cookie-file /srv/sezar/accept/session.txt
npm run acceptance -- load    --base https://sezar.example --cookie-file /srv/sezar/accept/session.txt \
  --requests 400 --concurrency 20 --max-p95 800
npm run acceptance -- month   --base https://sezar.example --cookie-file /srv/sezar/accept/session.txt \
  --month 2026-11 --expected /srv/sezar/accept/finance.json
npm run acceptance -- journey --base https://sezar.example --cookie-file /srv/sezar/accept/session.txt \
  --manifest /srv/sezar/accept/journey.json
```

- `finance.json`: خريطة حقول `/api/plan-kpis` التي وقّعتها المالية، مثل `{"reconciliation.sourceRevenue":41850000,"reconciliation.incomplete":0}`.
- `journey.json`: `{"stockCase":"…","collectionCase":"…","fundingId":"…"}` بعد إكمال قضية مخزون وقضية تحصيل حتى القياس النهائي، وربط حزمة تمويل معتمدة بأثر قضية موثق.
- الدليل المطلوب لكل بوابة: مخرجات الأمر (`PASS` مع الأرقام) + ملف المالية الموقّع + تقرير الحمل + محضر قبول HTTPS.

## إعادة التقييم المرجّح

| المحور | الوزن | الدرجة | الأساس |
|---|---:|---:|---|
| البيانات والاكتشاف | 15٪ | 90 | كل الفحوص الآلية ناجحة؛ ينقص مطابقة شهر مالي حقيقي |
| دورة القضية والتنفيذ | 20٪ | 97 | الإشعارات موجّهة، أحادية التسجيل، تتحرك بالإسناد وتُغلق بالإثبات؛ ينقص إشعار خارج التطبيق |
| مختبر القرارات | 20٪ | 86 | المحفظة والحل الدقيق/التقريبي موثقان؛ تقرير خطأ النموذج مفقود |
| الاستراتيجية وOKR | 20٪ | 95 | الحصص والتصحيح والقياس مُختبرة |
| الحوكمة والصلاحيات | 10٪ | 94 | الاستعادة والصلاحيات وسجل الاستيراد مُختبرة؛ تغطية تدقيق الفترة جزئية |
| الهوية البصرية | 5٪ | 90 | القيم المعتمدة مقروءة على الحاسوب والهاتف بعد الإصلاح؛ يبقى توقيع اللقطات |
| التشغيل التجاري | 10٪ | 78 | النسخ أثناء التشغيل والاستعادة مُختبران؛ الحمل وHTTPS ميدانيان |
| **المجموع المرجّح** | 100٪ | **90.8** | 13.5 + 19.4 + 17.2 + 19 + 9.4 + 4.5 + 7.8 |

## البوابات المفتوحة

1. **شهر مالي حقيقي**: شغّل `acceptance month` بملف المالية الموقّع؛ الدليل ملف المطابقة.
2. **الحمل على حجم الشركة**: شغّل `acceptance load` على قاعدة بحجم التشغيل وحدود p95 المتفق عليها؛ الدليل تقرير الأداء.
3. **HTTPS ومساري القضيتين وحزمة التمويل**: شغّل `acceptance health` و`journey` على بيئة القبول؛ الدليل محضر القبول مع مخرجات `PASS`.

بهذه البوابات المفتوحة لا يجوز إعلان 100٪؛ المثبت آليًا أو مقروءًا في هذه الجلسة يغطي 90.8 من الأوزان.
