# تشغيل SUPER SEZAR لشركة واحدة

## إعداد الخدمة

استخدم Node.js 22 أو أحدث مع دعم SQLite وPython بحسب دليل التشغيل. أنشئ مجلد بيانات خاصًا بحساب الخدمة، واختر مسارين مطلقين مختلفين لقاعدتي البيانات. ثبّت المتطلبات وابنِ النسخة وشغّلها خلف وكيل HTTPS تابع للشركة. سجل الاستيراد جزء من قاعدة القرار، ولا يحتاج Postgres.

```sh
npm ci
npm run build
export SEZAR_COMMERCIAL=1
export SEZAR_SECURE_COOKIES=1
export SEZAR_ACCOUNTS_DB=/srv/sezar/data/accounts.sqlite
export SEZAR_CYCLE_DB=/srv/sezar/data/decision-cycle.sqlite
npm start
```

يبقى خادم التطبيق على عنوان محلي افتراضيًا. استخدم اسم نطاق وشهادة الشركة في الوكيل.

الوكيل يمرّر الطلبات المتغيرة كما هي: التطبيق يرفض `Sec-Fetch-Site: cross-site` و`Origin` غير المطابق، ويقبل الطلب الذي يعلن المتصفح نفسه `same-origin` حتى لو أعاد الوكيل كتابة `Host` إلى عنوان داخلي. لا تحذف `Sec-Fetch-Site` ولا `Origin` في الوكيل؛ و`SEZAR_DEV_ORIGIN` يخصّ أصول التطوير ولا يوسّع الثقة في الإنتاج. راقب `GET /api/health`: يفصل `database` (فتح القاعدتين) عن `administrator` (وجود حساب إدارة فعّال) عن `mode` (live في الوضع التجاري). يعيد 200 فقط عند اكتمال الثلاثة و503 عند نقص أي منها. راقب زمن الطلبات ومعدل الأخطاء وزمن آخر دفعة استيراد. ملف الحسابات الأولية حساس ويُستخدم للتسليم المحلي. غيّر كلمات المرور الأولية وأمّن الملف وفق إجراءات الشركة قبل فتح الخدمة للمستخدمين.

## تحميل البيانات وقراءة الأثر

1. سجّل الفروع والأصناف والعملاء والموردين قبل الحركات المرجعية. استورد الأهداف والميزانيات الشهرية، ثم الفواتير والمرتجعات والمصروفات. طابق أعداد البنود ومجاميعها في صفحة الميزانية مع مقطع مطابق من المصدر للفترة والفروع نفسها.
2. استخدم رمز موضوع ثابتًا لكل نطاق فرع أو منطقة عند إرسال الرصد. ابدأ بقضيتي مخزون وتحصيل حقيقيتين. راجع الإجراء والأدوار وتاريخ التكليف، وتحقق من إثبات كل مهمة من الحساب المكلّف باستخدام مرجع مستقل. خصص مسؤولًا يوميًا لمتابعة المهام المتأخرة في «متابعة التنفيذ».
3. طابق فترتي المستند والقياس قبل الإغلاق. راجع نتائج المختبر مقابل ما حدث بالفعل قبل استخدام الاحتمالات ونطاقات الأثر في حدود التمويل. محاكاة الوردية توصف بوصول متساوٍ وخدمة حسب أسبقية الوصول. استخدم المخرجات لمراجعة فرضية السعة المدخلة.
4. راجع معيار المورد على بنود الاستلام التي وصلت في الموعد وبالكمية المقبولة. سجّل أوامر التوريد التي لم تصل في سجل المصدر وراجعها ضمن متابعة المورد.
5. بعد قبول التمويل وإغلاق القضية بدليل مالي، يسجّل المدير العام من بطاقة العمل معرّف القضية وأساس نسبة أثرها للعمل واعتماد التمويل. يمنع النظام إسناد دليل القضية نفسه مرة ثانية. يبقى قياس النتيجة الرئيسية صادرًا عن مصدر المؤشر المسجّل.
6. انشر نسخة البداية بعد مطابقة شهر مالي مكتمل وتحقق مستخدمي التشغيل من الصلاحيات ومساري المخزون والتحصيل. قِس زمن الاستجابة عند حجم بيانات الشركة ونفّذ استعادة قبل تحديد موعد الإطلاق، ثم شغّل `npm run acceptance -- health|load|month|journey` على بيئة القبول وسجّل نتيجة كل أمر ودليلها كما في `docs/RELEASE_READINESS_AR.md`.

## النسخ الاحتياطي والاستعادة

النسخ يعمل والقاعدة تخدم: يستخدم `node:sqlite backup()` لقطة متسقة لكل قاعدة WAL أثناء التشغيل، والتحقق يفحص البصمات وسلامة كل قاعدة. القاعدتان منفصلتان، فقد تختلف لقطتاهما بمللي ثوانٍ؛ سجّل čas النسخ إن احتجت مطابقة أدق. نفّذ النسخ بحساب الخدمة بعد ضبط مساري القاعدتين، واحفظ المجموعة في تخزين خاص بالشركة.

```sh
node scripts/commercial-backup.mjs backup /srv/sezar/backups/before-release
node scripts/commercial-backup.mjs verify /srv/sezar/backups/before-release
node scripts/commercial-backup.mjs restore /srv/sezar/backups/before-release /srv/sezar/restore/rehearsal
```

يعيد أمر الاستعادة القاعدتين في مجلد جديد ويلغي جلساتهما السابقة على نسخة الحسابات المستعادة. جرّب تسجيل الدخول وسجل القرار والحوكمة على المسارين المستعادين. عند الاستعادة الفعلية أوقف الخدمة قبل تبديل المسارات ثم أعد تشغيلها وراجع الجاهزية.

### النسخ المجدول

الوحدتان `deploy/sezar-backup.service` (المولّدة من `deploy/sezar-backup.service.in`) و`deploy/sezar-backup.timer` تنفذان النسخ كل ليلة الساعة 02:15 بتوقيت الخادم مع تأخير عشوائي حتى 20 دقيقة، وتكتبان مجلدًا لكل ليلة باسم `YYYYMMDDTHHMMSS` بعد التحقق من البصمات وسلامة القاعدتين. مسارات التثبيت وحساب الخدمة في ملف إعداد واحد بدل كتابتها داخل الوحدة:

```sh
cp deploy/sezar-backup.env.example deploy/sezar-backup.env
"${EDITOR:-vi}" deploy/sezar-backup.env   # SEZAR_BACKUP_USER وGROUP وAPP_DIR وDATA_DIR وBACKUP_DIR وNODE
```

لا يقبل systemd متغيرات البيئة داخل `User=` و`Group=` و`WorkingDirectory=`، لذلك يقرأ `deploy/install-backup-units.sh` ملف الإعداد ويكتب القيم داخل الوحدة:

```sh
DESTDIR=/tmp/sezar-units deploy/install-backup-units.sh   # معاينة الناتج دون تثبيت
sudo deploy/install-backup-units.sh
sudo systemctl daemon-reload
sudo systemctl enable --now sezar-backup.timer
systemctl list-timers sezar-backup.timer
sudo systemctl start sezar-backup.service   # تجربة فورية، ثم افحص آخر مجلد
sudo journalctl -u sezar-backup.service -n 20
```

احتفظ بنسخة أسبوعية خارج الخادم واحذف الأقدم من 30 يومًا بجدولة منفصلة: `find "$SEZAR_BACKUP_DIR" -maxdepth 1 -type d -mtime +30 -exec rm -rf {} +` بعد تحميل ملف الإعداد. النسخة لا تفيد قبل تجربة استعادة: نفّذ `restore` إلى مجلد جديد كل ربع سنة وراجع الجاهزية كما في الأعلى.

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
  --work /tmp/sezar-drill-$(date +%Y%m%dT%H%M%S) \
  --credentials /srv/sezar/accept/drill-credentials.json
```

`--credentials` ملف خاص بصيغة `{"username":"…","password":"…"}` ولا يُطبع. يأخذ التمرين نسخة متسقة أثناء الخدمة، يتحقق منها، يستعيد الزوج في مجلد جديد، يشغّل الخادم عليه، يتحقق من `/api/health`، يسجّل الدخول ويقرأ سجل القضايا، ثم يقارن الحسابات والمديرين الفعّالين وبصمات الصلاحيات والمدن والقضايا حسب المرحلة والأدلة وأحداث القرار والاعتمادات وحصص التمويل والإشعارات. أي اختلاف يفشل التمرين. راجع `--work/restored` ثم أعد التمرين ربع سنويًا وأبقِ نسخة أسبوعية خارج الخادم.
