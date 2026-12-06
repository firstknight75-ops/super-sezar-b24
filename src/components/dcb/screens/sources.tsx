"use client";
// شاشة مدير التطبيق 2: مصادر البيانات والتحميل — مجلد مشترك / رفع بالقوالب / تكامل ERP و PowerBI
// + صادر البيانات المطلوب من كل نظام + آلية التحقق الإلزامية (تقرير تحكم، حد 1%، قواعد التكامل)
import { useEffect, useState } from "react";
import { useDcb, verdictMeta } from "@/lib/dcb/store";
import { buildImportRun, dataSources, importRequirements, integrityRules, sharedFolderFiles, uploadTemplates, reliabilityFeeds } from "@/lib/dcb/data";
import { Card, ScreenHeader } from "@/components/dcb/bits";
import { ChartCard, StackedBar, GaugeRing } from "@/components/dcb/charts";
import type { ImportRequirement, ImportRun, SharedFolderFile, SourceMethod, UploadTemplate } from "@/lib/dcb/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  CloudUpload,
  Database,
  FileSpreadsheet,
  FolderSync,
  Link2,
  RefreshCw,
  ShieldAlert,
  Upload,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

const methodMeta: Record<SourceMethod, { t: string; icon: React.ComponentType<{ className?: string }> }> = {
  erp_api: { t: "تكامل ERP", icon: Database },
  powerbi: { t: "PowerBI", icon: Link2 },
  shared_folder: { t: "مجلد مشترك", icon: FolderSync },
  upload: { t: "رفع بالقوالب", icon: Upload },
};

const statusMeta: Record<string, { t: string; cls: string; icon: React.ComponentType<{ className?: string }> }> = {
  connected: { t: "متصل", cls: "border-emerald-300 bg-emerald-50 text-emerald-700", icon: CheckCircle2 },
  partial: { t: "جزئي — فجوة", cls: "border-amber-400 bg-amber-50 text-amber-700", icon: AlertTriangle },
  disconnected: { t: "منقطع", cls: "border-red-300 bg-red-50 text-red-700", icon: XCircle },
};

const reqIcon: Record<ImportRequirement["icon"], React.ComponentType<{ className?: string }>> = {
  sales: Database,
  inventory: FolderSync,
  reps: ClipboardList,
  manual: FileSpreadsheet,
};

export function SourcesScreen() {
  const { syncNow } = useDcb();
  const [tpl, setTpl] = useState<UploadTemplate | null>(null);
  // سجل تمارين الاستيراد يُقرأ ويُكتب في قاعدة البيانات عبر /api/import-runs
  const [runs, setRuns] = useState<ImportRun[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");

  const fetchRuns = async (signal?: AbortSignal) => {
    const response = await fetch("/api/import-runs", { signal });
    const output = await response.json();
    if (!response.ok) throw new Error(output.error);
    if (!Array.isArray(output.runs)) throw new Error();
    return output.runs as ImportRun[];
  };
  const loadRuns = async (signal?: AbortSignal) => {
    setHistoryLoading(true);
    try {
      setRuns(await fetchRuns(signal));
      setHistoryError("");
    } catch (e) {
      if (!signal?.aborted) setHistoryError(e instanceof Error && e.message ? e.message : "تعذّر تحميل سجل تمارين الاستيراد.");
    } finally {
      if (!signal?.aborted) setHistoryLoading(false);
    }
  };
  useEffect(() => {
    const controller = new AbortController();
    fetchRuns(controller.signal)
      .then((loaded) => { setRuns(loaded); setHistoryError(""); })
      .catch((e) => { if (!controller.signal.aborted) setHistoryError(e instanceof Error && e.message ? e.message : "تعذّر تحميل سجل تمارين الاستيراد."); })
      .finally(() => { if (!controller.signal.aborted) setHistoryLoading(false); });
    return () => controller.abort();
  }, []);

  const lastUpload = runs[0];
  const importHistory = runs;

  const notify = (run: ImportRun) => {
    if (run.verdict === "rejected")
      toast.error(`رُفض الاستيراد: ${run.fileName}`, { description: `${run.rejectReason} — لا شيء دخل النظام. صحّح الملف وأعد الرفع.` });
    else if (run.verdict === "held")
      toast.warning(`معلّق حتى التصحيح: ${run.fileName}`, { description: `${run.valid} صف مقبول و${run.rejected} في تقرير الأخطاء — لن يدخلا حتى تصحيح الإسناد.` });
    else if (run.rejected > 0)
      toast.success(`قُبل الملف مع رفض جزئي: ${run.fileName}`, { description: `${run.valid} صف مقبول، ${run.rejected} مرفوض — ${run.rejectReason}` });
    else
      toast.success(`قُبل الملف: ${run.fileName}`, { description: `${run.rows} صف — تقرير التحكم سليم. التغذية تحدّثت فوراً.` });
  };
  const doUpload = async (run: ImportRun) => {
    try {
      const response = await fetch("/api/import-runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(run),
      });
      const output = await response.json();
      if (!response.ok) throw new Error(output.error);
      setRuns((current) => [output.run as ImportRun, ...current].slice(0, 10));
      setHistoryError("");
      notify(run);
    } catch (e) {
      setHistoryError(e instanceof Error && e.message ? e.message : "تعذّر حفظ نتيجة الاستيراد.");
    }
  };

  // مجموعة الأنظمة الفريدة لتقسيم بطاقات المتطلبات
  const systems = [...new Set(importRequirements.map((r) => r.system))];

  // حالة التغذيات — مشتقة من مصادر البيانات لا مكتوبة يدوياً
  const srcOk = dataSources.filter((s) => s.status === "connected").length;
  const srcGap = dataSources.filter((s) => s.status !== "connected").length;

  return (
    <div>
      <ScreenHeader
        title="مصادر البيانات والتحميل"
        purpose="تعرض الشاشة محاكاة لمصادر البيانات والتحقق. نتيجة التمرين ثابتة ومستقلة عن محتوى الملف المحدد."
      />

      <ChartCard title="صحة التغذيات — متصل أم منقطع؟" hint="مشتق آلياً من حالة المصادر المصرّاة">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <GaugeRing
            value={Math.round((srcOk / dataSources.length) * 100)}
            label="نسبة المصادر المتصلة"
            color={srcGap === 0 ? "#2b7a50" : "#9a6a08"}
            size={110}
          />
          <GaugeRing value={dataSources.length} target={Math.max(dataSources.length, 4)} suffix="" label="مصادر مصرّاة" color="#1e5a7a" size={110} />
          <GaugeRing value={srcGap} target={Math.max(srcGap, 2)} suffix="" label="فجوات تحتاج تدخلك" color={srcGap > 0 ? "#b0213a" : "#2b7a50"} size={110} />
          <GaugeRing value={uploadTemplates.length} target={12} suffix="" label="قوالب رفع جاهزة" color="#6f7a89" size={110} />
        </div>
        <div className="mt-3">
          <StackedBar
            slices={[
              { label: "متصل", value: srcOk, color: "#2b7a50" },
              { label: "فجوة أو منقطع", value: srcGap, color: "#b0213a" },
            ]}
          />
        </div>
      </ChartCard>

      {/* ===== صادر البيانات المطلوب استيراده ===== */}
      <ScreenHeader
        title="صادر البيانات المطلوب استيراده — من كل نظام"
        hint="هذه هي القائمة المرجعية: أي تغذية غير موجودة هنا لا يُقبل استيرادها"
      />
      <div className="space-y-2">
        {systems.map((sys) => {
          const reqs = importRequirements.filter((r) => r.system === sys);
          const Icon = reqIcon[reqs[0].icon];
          return (
            <Card key={sys}>
              <div className="flex items-center gap-1.5">
                <Icon className="h-4 w-4 text-stone-500" />
                <b className="text-[13px] text-stone-800">{sys}</b>
                <Badge variant="outline" className="border-stone-300 text-[10px] text-stone-500">{reqs.length} مجموعة</Badge>
              </div>
              <div className="mt-2 space-y-2">
                {reqs.map((r) => (
                  <div key={r.id} className="rounded-lg border border-stone-200 bg-stone-50 p-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-1">
                      <b className="text-[12px] text-stone-700">{r.group}</b>
                      <span className="text-[10px] text-stone-400">{r.frequency}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {r.fields.map((f) => (
                        <span key={f} className="rounded border border-stone-200 bg-white px-1.5 py-0.5 text-[10px] text-stone-600">{f}</span>
                      ))}
                    </div>
                    {r.note && <div className="mt-1 text-[11px] leading-5 text-amber-700">{r.note}</div>}
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      {/* ===== آلية التحقق الإلزامية ===== */}
      <ScreenHeader
        title="آلية التحقق — لا يدخل أي ملف النظام دون اجتيازها"
        hint="فحص آلي عند الرفع أو المزامنة"
      />
      <Card className="border-violet-200 bg-violet-50/50">
        <div className="text-[12px] font-bold text-stone-800">أولاً — تقرير التحكم لكل ملف (إلزامي في أول الملف):</div>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {["التاريخ", "عدد الأسطر", "مجموع القيم"].map((x) => (
            <span key={x} className="rounded-full border border-violet-300 bg-white px-2 py-0.5 text-[11px] text-violet-800">{x}</span>
          ))}
        </div>
        <div className="mt-2 space-y-1 text-[12px] leading-6">
          <div className="flex items-start gap-1.5 text-stone-700">
            <ShieldAlert className="mt-1 h-3.5 w-3.5 shrink-0 text-red-500" />
            <div><b>قاعدة الـ1%:</b> إذا اختلف مجموع الفواتير المستوردة عن مجموع نظام المبيعات (ERP) بأكثر من 1% — <b className="text-red-600">يُرفض الاستيراد كاملاً</b> ويُطلب مراجعة الملف. لا دخول جزئي.</div>
          </div>
          <div className="mt-1 text-[12px] font-bold text-stone-800">ثانياً — قواعد التكامل (تقرير الأخطاء):</div>
          {integrityRules.map((r) => (
            <div key={r.id} className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5">
              <span className="text-[12px] font-bold text-red-700">{r.rule}</span>
              <span className="block text-[11px] text-stone-500">{r.action}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* بطاقات حالة المصادر */}
      <ScreenHeader title="حالة المصادر المتصلة" />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {dataSources.map((s) => {
          const M = methodMeta[s.method];
          const st = statusMeta[s.status];
          const SIcon = st.icon;
          return (
            <Card key={s.id}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <M.icon className="h-4 w-4 text-stone-500" />
                  <b className="text-[13px] text-stone-800">{s.name}</b>
                </div>
                <Badge variant="outline" className={cn("text-[10px]", st.cls)}>
                  <SIcon className="me-1 h-3 w-3" /> {st.t}
                </Badge>
              </div>
              <div className="mt-1 space-y-0.5 text-[12px] text-stone-600">
                <div>آخر مزامنة: <b>{s.lastSync}</b> — {s.frequency}</div>
                <div>يغذّي: {s.feeds}</div>
                <div className="text-[11px] leading-5 text-stone-400">{s.detail}</div>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="mt-2 h-7 w-full border-emerald-300 text-[11px] text-emerald-700 hover:bg-emerald-50"
                onClick={() => syncNow(s.name)}
              >
                <RefreshCw className="me-1 h-3.5 w-3.5" /> مزامنة فورية الآن
              </Button>
            </Card>
          );
        })}
      </div>

      {/* الطريقة 1: المجلد المشترك */}
      <ScreenHeader
        title="الطريقة 1 — المجلد المشترك"
        hint="مراقبة آلية كل 15 دقيقة"
        count={"5 ملفات مراقَبة"}
      />
      <p className="mb-1 text-[11px] text-stone-400" dir="ltr">
        \\CEASAR-SRV\DCB-Exchange
      </p>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[520px] text-[12px]">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-stone-500">
              <th className="px-3 py-2 text-right font-medium">الملف المراقَب</th>
              <th className="px-3 py-2 text-right font-medium">القالب</th>
              <th className="px-3 py-2 text-right font-medium">آخر ملف</th>
              <th className="px-3 py-2 text-right font-medium">الحالة والملاحظة</th>
            </tr>
          </thead>
          <tbody>
            {sharedFolderFiles.map((f) => (
              <FolderFileRow key={f.name} f={f} />
            ))}
          </tbody>
        </table>
        <div className="border-t border-stone-200 bg-stone-50 px-3 py-2 text-[11px] leading-5 text-stone-500">
          القاعدة الثابتة: ملف بعمود ناقص أو مفتاح مكرر أو تقرير تحكم غائب <b className="text-red-600">يُرفض آلياً كاملاً</b> ويولّد تنبيهاً لك — ولا يدخل رفض جزئي غير معلن في تقارير المديرين.
        </div>
      </Card>

      {/* الطريقة 2: الرفع بالقوالب */}
      <ScreenHeader
        title="الطريقة 2 — الرفع اليدوي بالقوالب"
        hint="اختر القالب أولاً ثم ارفع الملف — تقرير التحكم آلي قبل القبول"
      />
      <Card>
        <div className="text-[12px] text-stone-500">1) حدد القالب:</div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {uploadTemplates.map((t) => (
            <button
              key={t.id}
              onClick={() => setTpl(t)}
              aria-pressed={tpl?.id === t.id}
              className={cn(
                "rounded-lg border px-2 py-1.5 text-[11px] leading-5 transition-colors",
                tpl?.id === t.id
                  ? "border-violet-600 bg-violet-50 font-bold text-violet-800"
                  : "border-stone-200 text-stone-500 hover:text-stone-700"
              )}
            >
              {t.name}
            </button>
          ))}
        </div>
        {tpl && (
          <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 p-3">
            <div className="text-[12px]"><b className="text-stone-700">اسم الملف المتوقع:</b> <span dir="ltr" className="text-stone-600">{tpl.fileHint}</span></div>
            <div className="mt-1 text-[12px]"><b className="text-stone-700">الأعمدة الإلزامية:</b></div>
            <div dir="ltr" className="mt-1 flex flex-wrap gap-1">
              {tpl.columns.map((col) => (
                <span key={col} className="rounded border border-stone-200 bg-white px-1.5 py-0.5 text-[10px] text-stone-600">{col}</span>
              ))}
            </div>
            <div className="mt-1 text-[11px] leading-5 text-amber-700">قاعدة الرفض: {tpl.rule}</div>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <Button
                size="sm"
                className="h-8 flex-1 bg-violet-600 text-white hover:bg-violet-700"
                onClick={() => void doUpload(buildImportRun(tpl.id, tpl.fileHint, "normal"))}
              >
                <CloudUpload className="me-1 h-4 w-4" /> اعرض نتيجة تجريبية لقالب «{tpl.name}»
              </Button>
              {tpl.id === "TPL-INV" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 flex-1 border-red-300 text-[11px] text-red-700 hover:bg-red-50"
                  onClick={() => void doUpload(buildImportRun("TPL-INV", "invoices_20251203_BAD.csv", "reject"))}
                >
                  <ShieldAlert className="me-1 h-4 w-4" /> تجربة: ملف بفرق 2.3% (يُرفض آلياً)
                </Button>
              )}
            </div>
          </div>
        )}
        {lastUpload && <ImportReport run={lastUpload} />}

        {historyLoading && <p className="mt-2 text-[11px] text-stone-400">جارٍ تحميل سجل تمارين الاستيراد…</p>}
        {historyError && (
          <div role="alert" className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
            <span>{historyError}</span>
            <Button size="sm" variant="outline" className="h-7 border-red-300 text-[11px] text-red-700 hover:bg-red-100" onClick={() => void loadRuns()}>أعد المحاولة</Button>
          </div>
        )}
        {!historyLoading && !historyError && importHistory.length === 0 && (
          <p className="mt-2 text-[11px] text-stone-400">لم يُسجَّل أي تمرين استيراد بعد — أول نتيجة تظهر هنا وتُحفظ في قاعدة البيانات.</p>
        )}

        {importHistory.length > 1 && (
          <>
            <ScreenHeader title="سجل تمارين الاستيراد" count={`${importHistory.length} عمليات`} />
            <div className="space-y-1">
              {importHistory.slice(1).map((r, i) => {
                const vm = verdictMeta[r.verdict];
                return (
                  <div key={i} className="flex flex-wrap items-center justify-between gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px]">
                    <span className="font-bold text-stone-700">{r.fileName}</span>
                    <span className="text-stone-400">{r.at} — {r.rows} صف</span>
                    <Badge variant="outline" className={cn("text-[10px]", vm.cls)}>{vm.t}</Badge>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Card>

      {/* الطريقة 3: التكامل */}
      <ScreenHeader
        title="الطريقة 3 — التكامل والربط مع ERP و PowerBI"
        hint="الطريقة المفضلة: بلا ملفات ولا يد — تقرير التحكم يُبنى آلياً عند كل مزامنة"
      />
      <Card className="border-emerald-200">
        <div className="text-[13px] font-bold text-stone-800">كيف يعمل الربط (مبدأ ثابت):</div>
        <ul className="mt-1 space-y-1 text-[12px] leading-6 text-stone-600">
          <li>• <b>ERP = مصدر الحقيقة</b>: DCB يقرأ الفواتير والعملاء والمخزون والقيود عبر API كل ساعة — ولا يكتب في ERP أبداً.</li>
          <li>• <b>PowerBI = التحليل العميق</b>: DCB لا ينسخ تحليلاته — يرسل مع كل انحراف مرجعاً (رابط) لصفحة PowerBI.</li>
          <li>• <b>DCB = طبقة القرار</b>: يحسب الانحرافات والتوصيات فوق بيانات ERP — ولا يخزن نسخة ثانية من البيانات التشغيلية.</li>
          <li>• <b>عند انقطاع الربط</b>: يُستبدل بملف فواتير يومي بالقالب (TPL-INV) ويلتزم بحد الفرق 1% نفسه.</li>
        </ul>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-stone-200 bg-stone-50 p-2.5 text-[12px] leading-6">
            <b className="text-stone-800">ERP (سيزار كور)</b>
            <div className="text-stone-500">REST API — متصل | جداول: الفواتير، العملاء، المخزون، القيود</div>
            <div className="text-[11px] text-stone-400">مفتاح المزامنة صالح حتى 2026-06-30 — تجديده مسؤوليتك قبلها بشهر</div>
          </div>
          <div className="rounded-lg border border-stone-200 bg-stone-50 p-2.5 text-[12px] leading-6">
            <b className="text-stone-800">PowerBI</b>
            <div className="text-stone-500">Dataset: Sezar_Food_Distribution — تحديث كل 30 دقيقة</div>
            <div className="text-[11px] text-stone-400">أي شاشة جديدة في DCB تُبنى أولاً في PowerBI كنموذج، ثم تُختصر في DCB كقرار</div>
          </div>
        </div>
      </Card>

      {/* الارتباط بالموثوقية */}
      <Card className="mt-4 border-violet-200 bg-violet-50">
        <div className="text-[12px] leading-6 text-violet-900">
          <b>لماذا هذه الشاشة مهمة؟</b> كل تغذية ناقصة هنا تخفض «موثوقية البيانات» التي يراها المديرون في حساباتهم —
          والفجوات الأكبر الآن: أسعار المنافسين ({reliabilityFeeds.find((f) => f.id === "RF-6")?.coverage}%) وجرد اللوت (
          {reliabilityFeeds.find((f) => f.id === "RF-2")?.coverage}%).
        </div>
      </Card>

      {/* قرار الختام — لا شاشة للاطلاع */}
      <ScreenHeader title="قرار اليوم على التغذيات" />
      <Card severity="yellow">
        <p className="text-[13px] leading-6 text-stone-700">
          تغذية واحدة على الأقل تحت 70% — أي توصية مبنية عليها تعلّم آلياً «موثوقية منخفضة». رفع تغطية أسعار المنافسين
          إلى 90% يضيف +6% على الموثوقية العامة خلال 30 يوماً.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Button
            className="h-9 flex-1 bg-emerald-600 hover:bg-emerald-700"
            onClick={() => toast.success("جدول مسح أسعار المنافسين أُرسل للمندوبين — يُرفع عبر قالب TPL-PRC")}
          >
            أطلق مسح أسعار المنافسين
          </Button>
          <Button
            variant="outline"
            className="h-9 flex-1 border-stone-300"
            onClick={() => toast.info("أُرسل تقرير الفجوات للمسؤول عن كل تغذية مع المطلوب لرفع التغطية")}
          >
            أرسل تقرير الفجوات
          </Button>
        </div>
      </Card>
    </div>
  );
}

/** تقرير التحكم الكامل لعملية استيراد */
function ImportReport({ run }: { run: ImportRun }) {
  const vm = verdictMeta[run.verdict];
  const vIcon = run.verdict === "accepted" ? CheckCircle2 : run.verdict === "rejected" ? XCircle : AlertTriangle;
  const VIcon = vIcon;
  return (
    <div className={cn("mt-3 rounded-xl border p-3", vm.cls)}>
      <div className="flex items-center gap-1.5">
        <VIcon className="h-4 w-4" />
        <b className="text-[13px]">{vm.t} — {run.fileName} ({run.at})</b>
      </div>

      {/* تقرير التحكم */}
      <div className="mt-2 overflow-x-auto rounded-lg border border-stone-200 bg-white">
        <table className="w-full min-w-[520px] text-[12px]">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-stone-500">
              <th className="px-2.5 py-1.5 text-right font-medium">بند تقرير التحكم</th>
              <th className="px-2.5 py-1.5 text-right font-medium">الملف</th>
              <th className="px-2.5 py-1.5 text-right font-medium">النظام</th>
              <th className="px-2.5 py-1.5 text-right font-medium">الحكم</th>
            </tr>
          </thead>
          <tbody>
            {run.checks.map((ch, i) => (
              <tr key={i} className="border-b border-stone-100 last:border-0">
                <td className="px-2.5 py-1.5 text-stone-700">{ch.label}</td>
                <td dir="auto" className="px-2.5 py-1.5 tabular-nums text-stone-600">{ch.fileValue}</td>
                <td dir="auto" className="px-2.5 py-1.5 tabular-nums text-stone-500">{ch.systemValue ?? "—"}</td>
                <td className="px-2.5 py-1.5">
                  {ch.status === "ok" ? (
                    <span className="flex items-center gap-1 font-medium text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> سليم{ch.diffPct !== undefined ? ` (${ch.diffPct}%)` : ""}</span>
                  ) : (
                    <span className="flex items-center gap-1 font-medium text-red-600"><XCircle className="h-3.5 w-3.5" /> فشل{ch.diffPct !== undefined ? ` (${ch.diffPct}%)` : ""}</span>
                  )}
                  {ch.note && <span className="block text-[10px] text-stone-400">{ch.note}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-1.5 text-[12px] tabular-nums">
        صفوف مقروءة: <b>{run.rows}</b> — مقبول: <b className="text-emerald-700">{run.valid}</b> — مرفوض/معلّق:{" "}
        <b className={run.rejected ? "text-red-600" : "text-stone-600"}>{run.rejected}</b>
      </div>
      {run.rejectReason && <div className="mt-0.5 text-[11px] text-stone-500">{run.rejectReason}</div>}

      {/* تقرير الأخطاء التكاملية */}
      {run.integrityErrors.length > 0 && (
        <div className="mt-2 rounded-lg border border-red-200 bg-white p-2.5">
          <b className="text-[12px] text-red-700">تقرير الأخطاء — لن تدخل هذه البيانات حتى تصحيحها:</b>
          {run.integrityErrors.map((e) => (
            <div key={e.id} className="mt-1 text-[11px] leading-5">
              <span className="font-bold text-red-600">{e.rule} × {e.count}</span>
              <span className="block text-stone-500">مثال: {e.sample}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function FolderFileRow({ f }: { f: SharedFolderFile }) {
  const meta =
    f.status === "ok"
      ? { t: "سليم", cls: "text-emerald-700", icon: CheckCircle2 }
      : f.status === "warning"
        ? { t: "متأخر", cls: "text-amber-700", icon: AlertTriangle }
        : { t: "مرفوض", cls: "text-red-600", icon: XCircle };
  const Icon = meta.icon;
  return (
    <tr className="border-b border-stone-100 last:border-0">
      <td className="px-3 py-2"><span dir="ltr" className="block text-stone-700">{f.name}</span></td>
      <td className="px-3 py-2 text-stone-600">{f.template}</td>
      <td className="px-3 py-2 tabular-nums text-stone-600">{f.lastFile}</td>
      <td className="px-3 py-2">
        <span className={cn("flex items-center gap-1 font-medium", meta.cls)}>
          <Icon className="h-3.5 w-3.5" /> {meta.t}
        </span>
        <span className="block text-[11px] text-stone-400">{f.note}</span>
      </td>
    </tr>
  );
}
