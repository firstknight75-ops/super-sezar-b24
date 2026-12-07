# تشغيل SUPER SEZAR لشركة واحدة

## إعداد الخدمة

استخدم Node.js 22 أو أحدث مع دعم SQLite وPython بحسب دليل التشغيل. أنشئ مجلد بيانات خاصًا بحساب الخدمة، واختر مسارين مطلقين مختلفين لقاعدتي البيانات. ثبّت المتطلبات وابنِ النسخة وشغّلها خلف وكيل HTTPS تابع للشركة.

```sh
npm ci
npm run build
export SEZAR_COMMERCIAL=1
export SEZAR_SECURE_COOKIES=1
export SEZAR_ACCOUNTS_DB=/srv/sezar/data/accounts.sqlite
export SEZAR_CYCLE_DB=/srv/sezar/data/decision-cycle.sqlite
npm start
```

يبقى خادم التطبيق على عنوان محلي افتراضيًا. استخدم اسم نطاق وشهادة الشركة في الوكيل. راقب `GET /api/health`: يفصل `database` (فتح القاعدتين) عن `administrator` (وجود حساب إدارة فعّال) عن `mode` (live في الوضع التجاري). يعيد 200 فقط عند اكتمال الثلاثة و503 عند نقص أي منها. راقب زمن الطلبات ومعدل الأخطاء وزمن آخر دفعة استيراد. ملف الحسابات الأولية حساس ويُستخدم للتسليم المحلي. غيّر كلمات المرور الأولية وأمّن الملف وفق إجراءات الشركة قبل فتح الخدمة للمستخدمين.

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
- التشغيل المجدول لا ينتظر فتح شاشة. ضع مفتاحًا على الخادم ونداء واحدًا في cron:

```sh
# /etc/sezar/sezar.env
SEZAR_OVERDUE_TOKEN=<مفتاح عشوائي طويل>

# crontab — كل ١٥ دقيقة
*/15 * * * * curl -fsS -H "Authorization: Bearer $SEZAR_OVERDUE_TOKEN" https://host/api/overdue >/dev/null
```

النداء بلا مفتاح أو بمفتاح خاطئ يُرجع `401`، ولا يُنشئ صفًا. الاستدعاءات المتقاطعة آمنة لأن الكنس idempotent.
- سجل تمارين الاستيراد للقراءة فقط في `demo` (`409` عند الكتابة)، ويكتب في `live` فقط.
- النسخ المجدول يمسك قفل كتابة على القاعدتين قبل النسخ ويفحص المراجع المشتركة (`case_tasks.ownerId`, `decision_log.actor_id`, `task_notifications.assignee_id`, `notification_recipients.account_id`)؛ لا يحتاج إيقاف التطبيق.
- قبل إعلان القبول على المضيف، على أربع خطوات:

```sh
node scripts/production-acceptance.mjs health --base https://host --cookie-file session.txt
node scripts/production-acceptance.mjs load   --base https://host --cookie-file session.txt --requests 400 --concurrency 20 --max-p95 800
node scripts/production-acceptance.mjs month  --base https://host --cookie-file session.txt --month 2026-11 --expected finance.json
node scripts/production-acceptance.mjs journey --base https://host --cookie-file session.txt --manifest journey.json
```

`health` يفشل على HTTP بلا `--allow-http` أو على قاعدة/إدارة غير جاهزة. `month` يفشل على أي فرق في الحقول الموقّعة. `journey` يفشل إن لم تكن قضيتا المخزون والتحصيل مغلقتين بدليل نهائي موثق أو إن لم تكن حزمة التمويل مربوطة بأثر قضية موثق.
