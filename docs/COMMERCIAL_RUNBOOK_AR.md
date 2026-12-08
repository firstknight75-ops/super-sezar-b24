# تشغيل SUPER SEZAR لشركة واحدة

## إعداد الخدمة

تحتاج نسخة الشركة إلى تفعيل التطبيق وإلى الأكواد المستقلة للميزات المختارة. راجع [دليل التفعيل المحلي](ON_PREMISE_LICENSING_AR.md) قبل تشغيل الخدمة.

استخدم Node.js 22 أو أحدث مع دعم SQLite وPython بحسب دليل التشغيل. أنشئ مجلد بيانات خاصًا بحساب الخدمة، واختر مسارين مطلقين مختلفين لقاعدتي البيانات. ثبّت المتطلبات وابنِ النسخة وشغّلها خلف وكيل HTTPS تابع للشركة. سجل الاستيراد جزء من قاعدة القرار، ولا يحتاج Postgres.

```sh
npm ci --ignore-scripts
npm run build
export SEZAR_COMMERCIAL=1
export SEZAR_SECURE_COOKIES=1
export SEZAR_TRUST_CADDY=1
export SEZAR_MFA_KEY_FILE=/srv/sezar/secrets/mfa.key
export SEZAR_ACCOUNTS_DB=/srv/sezar/data/accounts.sqlite
export SEZAR_CYCLE_DB=/srv/sezar/data/decision-cycle.sqlite
npm start
```

يبقى خادم التطبيق على `127.0.0.1`. اضبط اسم النطاق وملف مفتاح المصادقة وإعداد Caddy حسب [دليل الأمان والاستجابة للحوادث](SECURITY_OPERATIONS_AR.md). يحافظ الوكيل على `Origin` و`Sec-Fetch-Site` ويستبدل رأس عنوان العميل. يعيد `GET /api/health` الحالة `{"ok":true}` مع 200 عند الجاهزية أو `{"ok":false}` مع 503. يتأكد اختبار القبول من الوضع التجاري عبر قراءة سجل القرار بجلسة مخوّلة. في أول دخول لحساب إداري، فعّل تطبيق المصادقة واحفظ رموز الاسترداد وغيّر كلمة المرور الأولية.

## تحميل البيانات وقراءة الأثر

1. سجّل الفروع والأصناف والعملاء والموردين قبل الحركات المرجعية. في الفواتير والمصروفات وتسليمات الموردين يجب أن يعرّف زوج المستند والسطر حركة واحدة على مستوى المصدر. إذا تكرر التسلسل بين الفروع استخدم معرّف المصدر الفريد المتفق عليه مع المالية. استورد الأهداف والميزانيات الشهرية، ثم الفواتير والمرتجعات والمصروفات. طابق أعداد البنود ومجاميعها في صفحة الميزانية مع مقطع مطابق من المصدر للفترة والفروع نفسها.
2. استخدم رمز موضوع ثابتًا لكل نطاق فرع أو منطقة عند إرسال الرصد. ابدأ بقضيتي مخزون وتحصيل حقيقيتين. راجع الإجراء والأدوار وتاريخ التكليف، وتحقق من إثبات كل مهمة من الحساب المكلّف باستخدام مرجع مستقل. خصص مسؤولًا يوميًا لمتابعة المهام المتأخرة في «متابعة التنفيذ».
3. طابق فترتي المستند والقياس قبل الإغلاق. راجع نتائج المختبر مقابل ما حدث بالفعل قبل استخدام الاحتمالات ونطاقات الأثر في حدود التمويل. محاكاة الوردية توصف بوصول متساوٍ وخدمة حسب أسبقية الوصول. استخدم المخرجات لمراجعة فرضية السعة المدخلة.
4. راجع معيار المورد على بنود الاستلام التي وصلت في الموعد وبالكمية المقبولة. سجّل أوامر التوريد التي لم تصل في سجل المصدر وراجعها ضمن متابعة المورد.
5. بعد قبول التمويل وإغلاق القضية بدليل مالي، يسجّل المدير العام من بطاقة العمل معرّف القضية وأساس نسبة أثرها للعمل واعتماد التمويل. يمنع النظام إسناد دليل القضية نفسه مرة ثانية. يبقى قياس النتيجة الرئيسية صادرًا عن مصدر المؤشر المسجّل.
6. انشر نسخة البداية بعد مطابقة شهر مالي مكتمل وتحقق مستخدمي التشغيل من الصلاحيات ومساري المخزون والتحصيل. قِس زمن الاستجابة عند حجم بيانات الشركة ونفّذ استعادة قبل تحديد موعد الإطلاق، ثم شغّل `npm run acceptance -- health|load|month|journey` على بيئة القبول وسجّل نتيجة كل أمر ودليلها كما في `docs/RELEASE_READINESS_AR.md`.

## النسخ الاحتياطي والاستعادة

النسخ يعمل والقاعدة تخدم: يستخدم `node:sqlite backup()` لقطة متسقة لكل قاعدة WAL أثناء التشغيل، والتحقق يفحص البصمات وسلامة كل قاعدة. تُلتقط القاعدتان تحت قفل الاقتران الموثق في `scripts/commercial-backup.mjs`. نفّذ النسخ بحساب الخدمة بعد ضبط مساري القاعدتين، ونفّذ الأوامر الآتية فقط على وحدة تخزين مشفّرة عند الفحص أو الاستعادة. للنسخ المجدول استخدم الأرشيف المشفّر الموصوف في دليل الأمان.

```sh
node scripts/commercial-backup.mjs backup /srv/sezar/backups/before-release
node scripts/commercial-backup.mjs verify /srv/sezar/backups/before-release
node scripts/commercial-backup.mjs restore /srv/sezar/backups/before-release /srv/sezar/restore/rehearsal
```

يعيد أمر الاستعادة القاعدتين في مجلد جديد ويلغي جلساتهما السابقة على نسخة الحسابات المستعادة. جرّب تسجيل الدخول وسجل القرار والحوكمة على المسارين المستعادين. عند الاستعادة الفعلية أوقف الخدمة قبل تبديل المسارات ثم أعد تشغيلها وراجع الجاهزية.

### النسخ المجدول

الوحدتان `deploy/sezar-backup.service` (المولّدة من `deploy/sezar-backup.service.in`) و`deploy/sezar-backup.timer` تنفذان النسخ كل ليلة الساعة 02:15 بتوقيت الخادم مع تأخير عشوائي حتى 20 دقيقة، وتكتبان أرشيفًا مشفّرًا لكل ليلة باسم `YYYYMMDDTHHMMSS.tar.gpg` بعد التحقق من البصمات وسلامة القاعدتين. مسارات التثبيت وحساب الخدمة في ملف إعداد واحد بدل كتابتها داخل الوحدة:

```sh
cp deploy/sezar-backup.env.example deploy/sezar-backup.env
"${EDITOR:-vi}" deploy/sezar-backup.env   # SEZAR_BACKUP_USER وGROUP وAPP_DIR وDATA_DIR وBACKUP_DIR وNODE وSTAGE_DIR وRECIPIENT
```

لا يقبل systemd متغيرات البيئة داخل `User=` و`Group=` و`WorkingDirectory=`، لذلك يقرأ `deploy/install-backup-units.sh` ملف الإعداد ويكتب القيم داخل الوحدة:

```sh
DESTDIR=/tmp/sezar-units deploy/install-backup-units.sh   # معاينة الناتج دون تثبيت
sudo deploy/install-backup-units.sh
sudo systemctl daemon-reload
sudo systemctl enable --now sezar-backup.timer
systemctl list-timers sezar-backup.timer
sudo systemctl start sezar-backup.service   # تجربة فورية، ثم افحص أحدث أرشيف
sudo journalctl -u sezar-backup.service -n 20
```

احتفظ بنسخة أسبوعية خارج الخادم، وطبّق سياسة مدة الاحتفاظ على ملفات `*.tar.gpg` بعد مراجعة قائمة الأرشيفات التي يشملها الحذف. نفّذ استعادة مشفّرة إلى مجلد جديد كل ربع سنة وراجع الجاهزية بما في ذلك تسجيل الدخول.

## إشعارات المهام المتأخرة وفحص القبول

- كل قراءة لسجل القرار تفحص المهام المتأخرة وتكتب إشعارًا واحدًا للمكلّف (مفتاح فريد لكل قضية/مهمة)، وتصعيدًا لصاحب `approvals` بعد يومين ثم بعد ٧ أيام. إعادة التشغيل أو القراءات المتوازية لا تُكرر الصف ولا سطر التصعيد، وإكمال المهمة أو إعادة إسنادها يغلق الإشعار. الإشعارات تظهر في «المطلوب مني».
- التشغيل المجدول لا ينتظر فتح شاشة. انسخ إعداد الوحدة وثبّتها؛ المؤقت يعمل كل ١٥ دقيقة ويستدرك بعد التوقف:

```sh
cp deploy/sezar-overdue.env.example deploy/sezar-overdue.env
"${EDITOR:-vi}" deploy/sezar-overdue.env   # الحساب والمسار والرمز وحالة التشغيل
sudo deploy/install-overdue-units.sh
sudo systemctl daemon-reload
sudo systemctl enable --now sezar-overdue.timer
systemctl list-timers sezar-overdue.timer
sudo systemctl start sezar-overdue.service        # تشغيل فوري
node scripts/overdue-sweep.mjs --status           # آخر نجاح/فشل والتقادم
journalctl -u sezar-overdue.service -n 20
```

`SEZAR_OVERDUE_TOKEN` في ملف الإعداد (صلاحية `600`) يجب أن يطابق ما يقرأه التطبيق. الوسيط يكتب `SEZAR_OVERDUE_STATUS` بعد كل تشغيل: `ok`، `lastSuccessAt`، `consecutiveFailures`، وآخر ٢٠ محاولة؛ و`--status` يعيد رمزًا غير صفري إذا فشل آخر تشغيل أو تجاوز آخر نجاح `SEZAR_OVERDUE_MAX_AGE_MINUTES`. النداء بلا مفتاح أو بمفتاح خاطئ يُرجع `401`، ولا يُنشئ صفًا. الاستدعاءات المتقاطعة آمنة لأن الكنس idempotent. يمكن استخدام cron بدلًا من المؤقت بالنداء نفسه.
- سجل تمارين الاستيراد داخل زوج SQLite الحيّ (`import_runs`)، للقراءة فقط في `demo` (`409` عند الكتابة)، ويكتب في `live` فقط. لا يحتاج `DATABASE_URL` ولا خدمة Postgres، ويُنسخ ويُستعاد مع القضايا.

  إن وُجد سجل قديم في Postgres فانقله مرة واحدة قبل التسليم. صدّره بـ`psql` (يفضّل JSON لأن `jsonb` يبقى كائنًا)، ثم شغّل الأداة على قاعدة القرار، وتحقق بعدها:

  ```sh
  psql "$LEGACY_DATABASE_URL" -tA -c "select coalesce(json_agg(t), '[]'::json) from import_runs t" > import-runs.json
  node scripts/import-runs-migrate.mjs --source import-runs.json --target /srv/sezar/data/decision-cycle.sqlite
  node scripts/import-runs-migrate.mjs --source import-runs.json --target /srv/sezar/data/decision-cycle.sqlite --verify
  ```

  الأداة آمنة التكرار: المفتاح هو `id`، والصف المطابق يُعدّ `identical` ولا يُكتب ثانية، والصف الذي تغيّر محتواه يوقف الترحيل بدل طمسه. تقبل أيضًا CSV أو NDJSON، أو `--source-url` مباشرة إن ثبّت `pg` لهذه الأداة وحدها (`npm install --no-save pg`). استخدم `--dry-run` للمعاينة، و`--report file.json` لحفظ الحصيلة.
- النسخ المجدول يمسك قفل كتابة على القاعدتين قبل النسخ ويفحص المراجع المشتركة (`case_tasks.ownerId`, `decision_log.actor_id`, `task_notifications.assignee_id`, `notification_recipients.account_id`)؛ لا يحتاج إيقاف التطبيق.
- قبل إعلان القبول على المضيف، على أربع خطوات:

```sh
node scripts/production-acceptance.mjs health --base https://host --cookie-file session.txt
node scripts/production-acceptance.mjs load   --base https://host --cookie-file session.txt --requests 400 --concurrency 20 --max-p95 800
node scripts/production-acceptance.mjs load   --base https://host --cookie-file session.txt --requests 120 --concurrency 12 --mix \
  --import-cookie-file admin-session.txt --max-p95 5000
node scripts/production-acceptance.mjs month  --base https://host --cookie-file session.txt --month 2026-11 --expected finance.json
node scripts/production-acceptance.mjs journey --base https://host --cookie-file session.txt --manifest journey.json
```

`health` يفشل على HTTP بلا `--allow-http` أو على قاعدة/إدارة غير جاهزة. `month` يفشل على أي فرق في الحقول أو الصفوف الموقّعة؛ ملف المالية يقبل `fields` و`rows` (فرع/صنف مع `revenue` و`returns` و`returnedUnits` و`expense`) و`missing.count`/`missing.rows`، كما في `deploy/finance-month.example.json`. `load --mix` يخلط القراءة والاستيراد والقرار، ويحتاج `--import-cookie-file` لحساب يملك `sources_admin`؛ القرارات تُباعد ٢.٦ث تلقائيًا احترامًا لحد الحساب. `journey` يفشل إن لم تكن قضيتا المخزون والتحصيل مغلقتين بدليل نهائي موثق أو إن لم تكن حزمة التمويل مربوطة بأثر قضية موثق.

## تمرين الاستعادة

بعد ضبط مساري القاعدتين على مضيف القبول، وقبل الإعلان، شغّل التمرين على مجموعة منفصلة:

```sh
node scripts/restore-drill.mjs \
  --data /srv/sezar/data \
  --work /srv/sezar/data/staging/sezar-drill-$(date +%Y%m%dT%H%M%S) \
  --credentials /srv/sezar/accept/drill-credentials.json
```

`--credentials` ملف خاص بصيغة `{"username":"…","password":"…"}`، مع الحقل `code` لرمز المصادقة أو رمز استرداد مخصص للتمرين إن كان الحساب إداريًا ولا يُطبع. يأخذ التمرين نسخة متسقة أثناء الخدمة، يتحقق منها، يستعيد الزوج في مجلد جديد، يشغّل الخادم عليه، يتحقق من `/api/health`، يسجّل الدخول ويقرأ سجل القضايا، ثم يقارن الحسابات والمديرين الفعّالين وبصمات الصلاحيات والمدن والقضايا حسب المرحلة والأدلة وأحداث القرار والاعتمادات وحصص التمويل والإشعارات. أي اختلاف يفشل التمرين. راجع `--work/restored` ثم أعد التمرين ربع سنويًا وأبقِ نسخة أسبوعية خارج الخادم.
