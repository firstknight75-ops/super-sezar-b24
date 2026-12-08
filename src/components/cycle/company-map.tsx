"use client";
// «خريطة الشركة» — سطح قيادي واحد: أين نبيع، أين نربح، أين تغطينا فجوة أو خطر، وما الإجراء.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import Link from "next/link";
import { CHANNELS, CATEGORIES, CUSTOMER_CATEGORIES } from "@/lib/geo/company-data";
import { COUNTRIES, countryGeo, DEFAULT_COUNTRY, enabledCountries } from "@/lib/geo/registry";
import { emptyFilters } from "@/lib/geo/aggregate";
import { METRICS } from "@/lib/geo/dictionary";
import {contentVisible} from "@/lib/cycle/navigation";
import {useDcb} from "@/lib/dcb/store";
import { GeoCanvas, LAYER_COLOR, SEVERITY_COLOR, layerColor, type OverlayId } from "./geo-map";
import type {
  ChannelId, DistrictRow, LayerId, MapDetail, MapFilters, MapIssue, MapSummary, PeriodId, ProvinceRow,
} from "@/lib/geo/types";

const nf = new Intl.NumberFormat("ar-IQ-u-nu-latn", { maximumFractionDigits: 1 });
const int = new Intl.NumberFormat("ar-IQ-u-nu-latn", { maximumFractionDigits: 0 });
const money = (value: number | null | undefined) => (value === null || value === undefined ? "—" : nf.format(value));
const million = (value: number | null | undefined) => (value === null || value === undefined ? "—" : `${nf.format(value / 1e6)} م`);
const pct = (value: number | null | undefined) => (value === null || value === undefined ? "—" : `${nf.format(value)}٪`);

const LAYERS: { id: LayerId; label: string; unit: string }[] = [
  { id: "sales", label: "المبيعات", unit: "صافي المبيعات" },
  { id: "profit", label: "الربحية", unit: "صافي المساهمة" },
  { id: "coverage", label: "نقاط البيع والتغطية", unit: "نسبة التغطية" },
  { id: "reps", label: "المندوبون والتوزيع", unit: "مندوبون فعّالون" },
  { id: "warehouses", label: "المخازن والمخزون", unit: "قيمة المخزون" },
  { id: "credit", label: "الائتمان والتحصيل", unit: "نسبة التأخر" },
  { id: "competition", label: "المنافسة", unit: "عدد نقاط الرصد" },
  { id: "issues", label: "القضايا والمخاطر", unit: "فجوة المساهمة" },
];
const PERIODS: { id: PeriodId; label: string }[] = [
  { id: "current", label: "الشهر الحالي" },
  { id: "previous", label: "الشهر السابق" },
  { id: "quarter", label: "آخر ٣ أشهر" },
];
const CHANNEL_LABEL = Object.fromEntries(CHANNELS.map((channel) => [channel.id, channel.name])) as Record<ChannelId, string>;
const GEO_SETTINGS = "sezar.geo.countries";

// إعدادات البلدان مخزن خارجي (localStorage) — لا setState داخل تأثير
const subscribeGeo = (notify: () => void) => {
  window.addEventListener(GEO_SETTINGS, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(GEO_SETTINGS, notify);
    window.removeEventListener("storage", notify);
  };
};
const readGeo = () => window.localStorage.getItem(GEO_SETTINGS) ?? "";

const layerValue = (row: ProvinceRow | DistrictRow, layer: LayerId): number | null => {
  switch (layer) {
    case "sales": return row.netSales;
    case "profit": return row.contribution;
    case "coverage": return row.coveragePct;
    case "reps": return row.activeReps;
    case "warehouses": return row.stockValue;
    case "credit": return row.overduePct;
    case "competition": return "competitors" in row ? row.competitors : null;
    default: return row.gapMillion;
  }
};

export function CompanyMapScreen() {
  const account=useDcb(store=>store.account);
  const savedCountries = useSyncExternalStore(subscribeGeo, readGeo, () => "");
  const [filters, setFilters] = useState<MapFilters>(() => emptyFilters(DEFAULT_COUNTRY));
  const [overlay, setOverlay] = useState<OverlayId>("points");
  const [summaryResult, setSummary] = useState<{ query: string; data: MapSummary } | null>(null);
  const [detailResult, setDetail] = useState<{ query: string; data: MapDetail } | null>(null);
  const [error, setError] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [mobileFilters, setMobileFilters] = useState(false);
  const [compare, setCompare] = useState<{ a: ChannelId; b: ChannelId }>({ a: "wholesale", b: "retail" });
  const [showDictionary, setShowDictionary] = useState(false);

  const enabled = useMemo(() => {
    try {
      const parsed = JSON.parse(savedCountries || "[]");
      const valid = Array.isArray(parsed) ? parsed.filter((id: unknown): id is string => typeof id === "string" && COUNTRIES.some((country) => country.id === id)) : [];
      return valid.length ? valid : enabledCountries().map((country) => country.id);
    } catch {
      return enabledCountries().map((country) => country.id);
    }
  }, [savedCountries]);

  const setFilter = useCallback(<K extends keyof MapFilters>(key: K, value: MapFilters[K]) => {
    setFilters((current) => ({ ...current, [key]: value, ...(key === "country" ? { province: "all", district: "all" } : key === "province" ? { district: "all" } : {}) }));
  }, []);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => params.set(key, String(value)));
    return params.toString();
  }, [filters]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/company-map?${query}`, { signal: controller.signal, credentials: "same-origin" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "تعذّر تحميل خريطة الشركة.");
        if (controller.signal.aborted) return;
        setSummary({ query, data });
        setError("");
      })
      .catch((cause: Error) => { if (cause.name !== "AbortError") setError(cause.message); });
    return () => controller.abort();
  }, [query]);

  useEffect(() => {
    if (filters.province === "all") return;
    const controller = new AbortController();
    const params = new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(query)), view: "detail" });
    fetch(`/api/company-map?${params.toString()}`, { signal: controller.signal, credentials: "same-origin" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "تعذّر تحميل تفاصيل المحافظة.");
        if (!controller.signal.aborted) setDetail({ query, data });
      })
      .catch((cause: Error) => { if (cause.name !== "AbortError") setDetail(null); });
    return () => controller.abort();
  }, [filters.province, query]);

  const summary = summaryResult?.query === query ? summaryResult.data : null;
  const detail = detailResult?.query === query ? detailResult.data : null;
  const caseRegister = summaryResult?.data.dataMode === "case-register";
  const layer = caseRegister ? "issues" : filters.layer;
  const loading = !summary && !error;
  const country = countryGeo(filters.country);
  const activeLayer = LAYERS.find((item) => item.id === layer) ?? LAYERS[0];
  const values = useMemo(() => new Map((summary?.provinces ?? []).map((row) => [row.code, {
    value: layerValue(row, layer),
    severity: layer === "issues" ? row.maxSeverity : null,
    label: `${activeLayer.unit}: ${layerValue(row, layer) === null ? "لا بيانات" : nf.format(layerValue(row, layer) as number)}`,
  }])), [summary, layer, activeLayer.unit]);
  const districtBubbles = (filters.province === "all" || caseRegister ? [] : summary?.districts ?? []).flatMap((row) => {
    const point = country.districts.find((item) => item.id === row.id);
    const value = layerValue(row, layer);
    if (!point || value === null) return [];
    return [{
      id: row.id, province: row.province, name: row.name, at: point.centroid, value,
      label: `${activeLayer.unit}: ${nf.format(value)}`, selected: filters.district === row.id,
      onSelect: () => setFilter("district", filters.district === row.id ? "all" : row.id),
    }];
  });
  const numeric = districtBubbles.length
    ? districtBubbles.map((entry) => entry.value)
    : [...values.values()].map((entry) => entry.value).filter((value): value is number => value !== null);
  const min = numeric.length ? Math.min(...numeric) : 0;
  const max = numeric.length ? Math.max(...numeric) : 1;
  const selected = summary?.provinces.find((row) => row.code === filters.province) ?? null;

  const chips = buildChips(filters, countryGeo(filters.country), summary);
  const setEnabledCountries = (ids: string[]) => {
    const valid = ids.filter((id) => COUNTRIES.some((item) => item.id === id));
    window.localStorage.setItem(GEO_SETTINGS, JSON.stringify(valid.length ? valid : [DEFAULT_COUNTRY]));
    window.dispatchEvent(new Event(GEO_SETTINGS));
    if (!valid.includes(filters.country)) setFilter("country", valid[0] ?? DEFAULT_COUNTRY);
  };

  return (
    <div className="cm">
      <header className="cc-pagehead">
        <div>
          <h2>خريطة الشركة — أين نبيع، أين نربح، وأين نتعرّض</h2>
          <p>
            نطاقك: {summaryResult?.data.scope.restricted ? "المدن المسموحة لحسابك" : "نطاق الحساب"} — كل الأرقام تُجمَّع على الخادم بعد تقييد الصلاحية،
            ثم تُرسل ملخصات المحافظات أولاً وتُحمَّل النقاط والتفاصيل عند اختيار محافظة.
          </p>
        </div>
        <div className="cm-head-actions">
          <label className="cm-inline-field">البلد
            <select value={filters.country} onChange={(event) => setFilter("country", event.target.value)}>
              {enabled.map((id) => <option key={id} value={id}>{countryGeo(id).name}</option>)}
            </select>
          </label>
          <button type="button" className="cc-btn cc-btn-secondary cm-only-mobile" onClick={() => setMobileFilters((open) => !open)}>
            تصفية الخريطة{chips.length ? ` (${chips.length})` : ""}
          </button>
          <button type="button" className="cc-btn cc-btn-secondary" onClick={() => setShowSettings(true)}>إعدادات الجغرافيا</button>
        </div>
      </header>

      <section className={`cm-filterbar cm-filterbar-main${mobileFilters ? " open" : ""}`} aria-label="فلاتر خريطة الشركة">
        <label className="cm-inline-field">الفترة
          <select value={filters.period} disabled={caseRegister} onChange={(event) => setFilter("period", event.target.value as PeriodId)}>
            {PERIODS.map((period) => <option key={period.id} value={period.id}>{period.label}</option>)}
          </select>
        </label>
        <label className="cm-inline-field">القناة (أساسية)
          <select value={filters.channel} disabled={caseRegister} onChange={(event) => setFilter("channel", event.target.value)}>
            <option value="all">كل القنوات</option>
            {CHANNELS.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
            <option value="compare">مقارنة قناتين</option>
          </select>
        </label>
        <label className="cm-inline-field">المحافظة
          <select aria-label="المحافظة" value={filters.province} onChange={(event) => setFilter("province", event.target.value)}>
            <option value="all">كل المحافظات</option>
            {summary?.provinces.map((row) => <option key={row.code} value={row.code}>{row.name}</option>)}
          </select>
        </label>
        <label className="cm-inline-field">الطبقة
          <select value={layer} disabled={caseRegister} onChange={(event) => setFilter("layer", event.target.value as LayerId)}>
            {LAYERS.map((layer) => <option key={layer.id} value={layer.id}>{layer.label}</option>)}
          </select>
        </label>
        <label className="cm-inline-field">الطبقة الإضافية
          <select value={caseRegister ? "none" : overlay} disabled={caseRegister} onChange={(event) => setOverlay(event.target.value as OverlayId)}>
            <option value="none">بلا إضافية</option>
            <option value="points">نقاط بيع ومخازن ومنافسون</option>
            <option value="routes">مسارات تقديرية بين المخازن والأقضية</option>
            <option value="heat">خريطة حرارية لكثافة النقاط</option>
          </select>
        </label>
        <button type="button" className="cc-btn cc-btn-secondary" onClick={() => setShowFilters((open) => !open)}>
          كل الفلاتر{chips.length ? ` (${chips.length})` : ""}
        </button>
        {chips.length > 0 && <button type="button" className="cm-clear" onClick={() => setFilters({ ...emptyFilters(filters.country), layer: filters.layer })}>مسح الكل</button>}
      </section>

      {showFilters && (
        <section className="cm-filterbar cm-filter-more" aria-label="فلاتر تفصيلية">
          <label className="cm-inline-field">القضاء أو منطقة التوزيع
            <select value={filters.district} onChange={(event) => setFilter("district", event.target.value)}>
              <option value="all">كل الأقضية</option>
              {country.districts.filter((district) => filters.province === "all" || district.province === filters.province)
                .map((district) => <option key={district.id} value={district.id}>{district.name}</option>)}
            </select>
          </label>
          <label className="cm-inline-field">الفرع
            <select value={filters.branch} onChange={(event) => setFilter("branch", event.target.value)}>
              <option value="all">كل الفروع</option>
              {(summary?.options.branches ?? []).map((branch) => <option key={branch} value={branch}>{branch}</option>)}
            </select>
          </label>
          <label className="cm-inline-field">المخزن
            <select value={filters.warehouse} onChange={(event) => setFilter("warehouse", event.target.value)}>
              <option value="all">كل المخازن</option>
              {(summary?.options.warehouses ?? []).map((warehouse) => <option key={warehouse} value={warehouse}>{warehouse}</option>)}
            </select>
          </label>
          <label className="cm-inline-field">فئة المنتج
            <select value={filters.category} onChange={(event) => setFilter("category", event.target.value)}>
              <option value="all">كل الفئات</option>
              {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <label className="cm-inline-field">فئة العميل
            <select value={filters.customerCategory} onChange={(event) => setFilter("customerCategory", event.target.value)}>
              <option value="all">كل الفئات</option>
              {CUSTOMER_CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="cm-inline-field">المندوب
            <select value={filters.rep} onChange={(event) => setFilter("rep", event.target.value)}>
              <option value="all">كل المندوبين</option>
              {(summary?.options.reps ?? []).map((rep) => <option key={rep.id} value={rep.id}>{rep.name}</option>)}
            </select>
          </label>
          <label className="cm-inline-field">حالة القضية
            <select value={filters.caseStatus} onChange={(event) => setFilter("caseStatus", event.target.value)}>
              <option value="all">الكل</option>
              <option value="open">مفتوحة</option>
              <option value="closed">مغلقة</option>
            </select>
          </label>
          <label className="cm-inline-field">أعلى خطورة
            <select value={filters.severity} onChange={(event) => setFilter("severity", event.target.value)}>
              <option value="all">الكل</option>
              <option value="red">خطر</option>
              <option value="amber">متابعة</option>
              <option value="green">مستقر</option>
            </select>
          </label>
        </section>
      )}

      {chips.length > 0 && (
        <div className="cm-chips">
          {chips.map((chip) => (
            <button key={chip.key} type="button" onClick={() => setFilter(chip.key, chip.value)}>
              {chip.label} <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}

      {error && <p className="cc-feedback error">{error}</p>}
      {summaryResult?.data.dataMode === "demo" && <p className="cc-feedback">بيانات جغرافية ومؤشرات توضيحية مولّدة للعرض</p>}
      {caseRegister && <p className="cc-feedback">المصدر: سجل القضايا. مؤشرات المبيعات والتغطية والمخزون والائتمان والمنافسة تحتاج ربط مصدر جغرافي تشغيلي.</p>}
      {summary && Object.entries(summary.availability).map(([key, note]) => (
        <p className="cm-note" key={key}>{note}</p>
      ))}
      {summary?.unlocated.count ? (
        <p className="cm-note">
          سجلات بلا موقع: <b>{summary.unlocated.count}</b> عميل بقيمة <b>{million(summary.unlocated.value)} د.ع</b> — {summary.unlocated.reason}
        </p>
      ) : null}

      {contentVisible(account,"map-kpis")&&<section className="cm-kpis" aria-label="الملخص التنفيذي">
        <Kpi label="صافي المبيعات" value={summary ? million(summary.totals.netSales) : "…"} note={summary?.totals.achievementPct != null ? `تحقيق الهدف ${pct(summary.totals.achievementPct)}` : "الهدف غير متاح"} />
        <Kpi label="صافي المساهمة" value={summary ? million(summary.totals.contribution) : "…"} note={summary?.totals.marginPct != null ? `هامش ${pct(summary.totals.marginPct)}` : "الهامش غير متاح"} />
        <Kpi label="التحصيل" value={summary ? pct(summary.totals.collectionPct) : "…"} note={summary ? `المحصّل ${million(summary.totals.collected)}` : ""} />
        <Kpi label="التغطية" value={summary ? pct(summary.totals.coveragePct) : "…"} note={summary?.totals.posTotal != null ? `${money(summary.totals.posVisited)} من ${int.format(summary.totals.posTotal)} نقطة` : "مصدر التغطية غير متاح"} />
        <Kpi label="القضايا المفتوحة" value={summary ? int.format(summary.totals.openIssues ?? 0) : "…"} note={summary ? `فجوة ${nf.format(summary.totals.gapMillion ?? 0)} م · ${int.format(summary.totals.redIssues ?? 0)} خطرة` : ""} tone={(summary?.totals.redIssues ?? 0) > 0 ? "danger" : "neutral"} />
      </section>}

      <section className="cm-workspace">
        <div className="cm-map">
          <div className="cm-layers" role="tablist" aria-label="طبقة العرض">
            {LAYERS.map(item=>{
              const unavailable=caseRegister&&item.id!=="issues";
              return <button key={item.id} type="button" role="tab" aria-selected={layer===item.id}
                data-map-layer={item.id} disabled={unavailable} title={unavailable?"تتطلب مصدر بيانات مرتبطًا":undefined}
                style={{"--cm-layer-color":LAYER_COLOR[item.id]} as CSSProperties}
                className={layer===item.id?"on":""} onClick={()=>setFilter("layer",item.id)}>
                <i className="cm-layer-dot" aria-hidden="true"/>
                <span>{item.label}{unavailable&&<small>المصدر غير مرتبط</small>}</span>
              </button>;
            })}
          </div>
          {loading && <p className="cm-loading">جارٍ تحديث الخريطة…</p>}
          <GeoCanvas
            country={country}
            layer={layer}
            values={values}
            activeProvince={filters.province === "all" ? null : filters.province}
            onProvince={(code) => setFilter("province", code ?? "all")}
            detail={detail}
            overlay={caseRegister ? "none" : overlay}
            height={560}
            cityBubbles
            districtBubbles={districtBubbles}
          />
          <div className="cm-legend">
            <span className="cm-legend-title">{activeLayer.label} — {activeLayer.unit}</span>
            {layer!=="issues"&&<span className="cm-legend-scale" aria-hidden="true">
              {[0, 0.25, 0.5, 0.75, 1].map((step) => (
                <i key={step} style={{ background: layerColor(layer, min + (max - min) * step, min, max) }} />
              ))}
            </span>}
            <span>حجم الدائرة يتبع مقدار المؤشر. لونها يتبع النشاط أو شدة الخطر في طبقة القضايا.</span>
            {layer!=="issues"&&<span className="cm-legend-range">{legendValue(min,layer)} ← {legendValue(max,layer)}</span>}
            {layer==="profit"&&min<0&&<span className="cm-legend-key"><i style={{background:SEVERITY_COLOR.red}}/> خسارة</span>}
            <span className="cm-legend-key"><i className="no-data" /> لا بيانات في النطاق</span>
            {layer === "issues" && <span className="cm-legend-key"><i style={{ background: SEVERITY_COLOR.red }} /> خطر</span>}
            {layer === "issues" && <span className="cm-legend-key"><i style={{ background: SEVERITY_COLOR.amber }} /> متابعة</span>}
            {layer === "issues" && <span className="cm-legend-key"><i style={{ background: SEVERITY_COLOR.green }} /> مستقر</span>}
            <span>{districtBubbles.length ? "الدوائر تعرض قيم الأقضية عند مراكزها." : "تظهر قيم المحافظات عند مراكز المدن. اختر محافظة لعرض الأقضية عند توفر بياناتها."}</span>
            <span className="cm-legend-key"><i className="ring" /> حلقة متقطعة = موقع على مستوى القضاء</span>
          </div>
          <p className="cm-source">
            الحدود: geoBoundaries gbOpen {country.name} ADM1 {country.source.adm1.id} ({country.source.adm1.year}) — {country.source.adm1.license}
            {country.source.adm2 ? ` · الأقضية ADM2 ${country.source.adm2.id} — ${country.source.adm2.license}` : ""} · إسقاط Web Mercator · حدود مبسطة للعرض لا للمساحة القانونية.
          </p>
        </div>

        <aside className={`cm-detail${selected ? " open" : ""}`} aria-label="تفاصيل الاختيار">
          {selected ? (
            <>
              <div className="cm-detail-head">
                <div>
                  <h3>{selected.name}</h3>
                  <small>فرع {selected.name} · {money(selected.posTotal)} نقطة بيع مسجّلة</small>
                </div>
                <button type="button" className="cm-close" onClick={() => setFilter("province", "all")} aria-label="إغلاق التفاصيل">×</button>
              </div>
              <dl className="cm-facts">
                <div><dt>صافي المبيعات</dt><dd>{million(selected.netSales)} <small>د.ع</small></dd></div>
                <div><dt>مقابل الفترة السابقة</dt><dd className={(selected.changePct ?? 0) < 0 ? "down" : "up"}>{selected.changePct === null ? "—" : `${selected.changePct > 0 ? "+" : ""}${pct(selected.changePct)}`}</dd></div>
                <div><dt>تحقيق الهدف</dt><dd>{pct(selected.achievementPct)}</dd></div>
                <div><dt>صافي المساهمة</dt><dd>{million(selected.contribution)} <small>{pct(selected.marginPct)}</small></dd></div>
                <div><dt>التغطية</dt><dd>{pct(selected.coveragePct)} <small>{money(selected.posVisited)}/{money(selected.posTotal)}</small></dd></div>
                <div><dt>الذمم / المتأخر</dt><dd>{million(selected.debt)} <small>{pct(selected.overduePct)}</small></dd></div>
                <div><dt>التحصيل</dt><dd>{pct(selected.collectionPct)}</dd></div>
                <div><dt>المندوبون الفعّالون</dt><dd>{money(selected.activeReps)}</dd></div>
              </dl>
              <ActionFor row={selected} issues={summary?.issues ?? []} />
              <h4 className="cm-detail-sub">القضايا المرتبطة</h4>
              {(summary?.issues ?? []).filter((issue) => issue.province === selected.code).length ? (
                <ul className="cm-issues">
                  {summary!.issues.filter((issue) => issue.province === selected.code).slice(0, 6).map((issue) => (
                    <li key={issue.id}>
                      <span className={`cm-sev ${issue.severity}`}>{issue.severity === "red" ? "خطر" : issue.severity === "amber" ? "متابعة" : "مستقر"}</span>
                      <Link href={`/cases/${encodeURIComponent(issue.id)}`}>{issue.title}</Link>
                      <b>{nf.format(issue.gapMillion)} م</b>
                    </li>
                  ))}
                </ul>
              ) : <p className="cm-note">لا قضية مفتوحة في هذه المحافظة ضمن صلاحيتك.</p>}
              {detail && (
                <p className="cm-counts">
                  نقاط محمّلة: {int.format(detail.points.length)} {detail.omittedPoints ? `(+${int.format(detail.omittedPoints)} في التجميع)` : ""} ·
                  مخازن: {detail.warehouses.length} · رصد منافسين: {detail.competitors.length} · مندوبون: {detail.reps.length}
                </p>
              )}
            </>
          ) : (
            <div className="cm-detail-empty">
              <h3>اختر محافظة أو قضاءً</h3>
              <p>تظهر هنا الأرقام والفرق عن الفترة السابقة والقضايا والإجراء المتاح. انقر أي محافظة على الخريطة.</p>
              <h4 className="cm-detail-sub">أعلى الفجوات</h4>
              <ul className="cm-issues">
                {(summary?.provinces ?? []).filter((row) => row.hasData)
                  .sort((a, b) => (b.gapMillion ?? 0) - (a.gapMillion ?? 0)).slice(0, 5)
                  .map((row) => (
                    <li key={row.code}>
                      <button type="button" className="cm-link" onClick={() => setFilter("province", row.code)}>{row.name}</button>
                      <b>{row.gapMillion === null ? "—" : `${nf.format(row.gapMillion)} م`}</b>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </aside>
      </section>

      {filters.channel === "compare" && summary && (
        <section className="cc-panel">
          <div className="cc-panel-head">
            <h3>مقارنة قناتين على النطاق والفترة نفسيهما</h3>
            <div className="cm-compare-pick">
              <select value={compare.a} onChange={(event) => setCompare({ ...compare, a: event.target.value as ChannelId })}>
                {CHANNELS.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
              </select>
              <span>مقابل</span>
              <select value={compare.b} onChange={(event) => setCompare({ ...compare, b: event.target.value as ChannelId })}>
                {CHANNELS.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
              </select>
            </div>
          </div>
          <div className="cm-table-wrap" tabIndex={0} role="region" aria-label="مؤشرات المحافظات">
            <table className="cm-table">
              <thead><tr><th>المؤشر</th><th>{CHANNEL_LABEL[compare.a]}</th><th>{CHANNEL_LABEL[compare.b]}</th><th>الفرق</th></tr></thead>
              <tbody>
                {([
                  ["صافي المبيعات", (row: MapSummary["channels"][number]) => row.netSales, million],
                  ["نسبة تحقيق الهدف", (row: MapSummary["channels"][number]) => row.achievementPct, pct],
                  ["صافي المساهمة", (row: MapSummary["channels"][number]) => row.contribution, million],
                  ["الهامش", (row: MapSummary["channels"][number]) => row.marginPct, pct],
                  ["التحصيل", (row: MapSummary["channels"][number]) => row.collectionPct, pct],
                  ["التغطية", (row: MapSummary["channels"][number]) => row.coveragePct, pct],
                  ["المندوبون", (row: MapSummary["channels"][number]) => row.activeReps, (value: number | null) => (value === null ? "—" : int.format(value))],
                ] as const).map(([label, picker, format]) => {
                  const first = summary.channels.find((channel) => channel.id === compare.a);
                  const second = summary.channels.find((channel) => channel.id === compare.b);
                  const a = first ? picker(first) : null;
                  const b = second ? picker(second) : null;
                  const delta = a !== null && b !== null ? a - b : null;
                  return <tr key={label}><td>{label}</td><td>{format(a)}</td><td>{format(b)}</td><td className={(delta ?? 0) < 0 ? "down" : "up"}>{delta === null ? "—" : nf.format(delta)}</td></tr>;
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="cc-grid2">
        <div className="cc-panel">
          <div className="cc-panel-head"><h3>القنوات — نفس النطاق والفترة</h3><span className="cm-hint">القناة فلتر أساسي؛ هذا الجدول يظل يقارن الأربع قنوات</span></div>
          <div className="cm-table-wrap" tabIndex={0} role="region" aria-label="مؤشرات قنوات البيع">
            <table className="cm-table">
              <thead><tr><th>القناة</th><th>صافي المبيعات</th><th>المساهمة</th><th>الهامش</th><th>التحصيل</th><th>التغطية</th></tr></thead>
              <tbody>
                {summary?.channels.map((channel) => (
                  <tr key={channel.id}>
                    <td>{channel.name}</td><td>{million(channel.netSales)}</td><td>{million(channel.contribution)}</td>
                    <td>{pct(channel.marginPct)}</td><td>{pct(channel.collectionPct)}</td><td>{pct(channel.coveragePct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="cc-panel">
          <div className="cc-panel-head"><h3>الأقضية — أعلى المبيعات</h3><span className="cm-hint">المقام المعلن للتغطية: كل النقاط المسجّلة</span></div>
          <div className="cm-table-wrap" tabIndex={0} role="region" aria-label="مؤشرات الأقضية">
            <table className="cm-table">
              <thead><tr><th>القضاء</th><th>المحافظة</th><th>صافي المبيعات</th><th>التغطية</th><th>الذمم</th></tr></thead>
              <tbody>
                {[...(summary?.districts ?? [])].filter((district) => district.netSales !== null)
                  .sort((a, b) => (b.netSales ?? 0) - (a.netSales ?? 0)).slice(0, 12).map((district) => (
                    <tr key={district.id}>
                      <td>{district.name}</td>
                      <td>{summary?.provinces.find((row) => row.code === district.province)?.name}</td>
                      <td>{million(district.netSales)}</td><td>{pct(district.coveragePct)}</td><td>{million(district.debtMillion ? district.debtMillion * 1e6 : null)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {contentVisible(account,"map-risks")&&<section className="cc-panel">
        <div className="cc-panel-head">
          <h3>القضايا والمخاطر في النطاق</h3>
          <button type="button" className="cc-btn cc-btn-secondary" onClick={() => setShowDictionary((open) => !open)}>{showDictionary ? "إخفاء قاموس المؤشرات" : "قاموس المؤشرات ومصادرها"}</button>
        </div>
        {summary?.issues.length ? (
          <ul className="cm-issues wide">
            {summary.issues.slice(0, 12).map((issue) => (
              <li key={issue.id}>
                <span className={`cm-sev ${issue.severity}`}>{issue.severity === "red" ? "خطر" : issue.severity === "amber" ? "متابعة" : "مستقر"}</span>
                <span className="cm-issue-title"><Link href={`/cases/${encodeURIComponent(issue.id)}`}>{issue.title}</Link><small>{issue.provinceName}{issue.district ? ` · ${issue.city}` : ""} · {issue.open ? "مفتوحة" : "مغلقة"}</small></span>
                <b>{nf.format(issue.gapMillion)} م</b>
                <Link className="cc-btn cc-btn-secondary" href={`/cases/${encodeURIComponent(issue.id)}`}>افتح القضية</Link>
              </li>
            ))}
          </ul>
        ) : <p className="cm-note">لا قضية مطابقة للفلاتر ضمن صلاحيتك.</p>}
      </section>}

      {contentVisible(account,"map-risks")&&showDictionary && (
        <section className="cc-panel">
          <h3>قاموس المؤشرات — الوحدة والمصدر وآخر تحديث والصيغة</h3>
          <div className="cm-table-wrap" tabIndex={0} role="region" aria-label="مؤشرات الخريطة التفصيلية">
            <table className="cm-table">
              <thead><tr><th>المؤشر</th><th>الوحدة</th><th>الصيغة</th><th>المصدر</th><th>آخر تحديث</th></tr></thead>
              <tbody>
                {METRICS.map((metric) => (
                  <tr key={metric.key}>
                    <td>{metric.label}{metric.denominator ? <small className="cm-den"> المقام: {metric.denominator}</small> : null}</td>
                    <td>{metric.unit}</td><td>{metric.formula}</td><td>{metric.source}</td><td>{metric.updated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="cm-note">
            الطبقات العاملة بالبيانات المتاحة: المبيعات والربحية، التغطية، المندوبون، المخازن، الائتمان، المنافسة (رصد موثّق فقط)، القضايا.
            الطبقات التي تحتاج حقولاً إضافية: المسارات الفعلية تحتاج جدول «مسار الزيارة» بإحداثيات محطة ومدة؛ أعمار الديون لكل قضية تحتاج تاريخ استحقاق لكل فاتورة؛
            الوصول الفعلي للعميل يحتاج عنواناً منسّقاً أو إحداثيات GPS مسجّلة.
          </p>
        </section>
      )}

      {summary?.dataMode === "demo" && summary.totals.posTotal === null && (
        <p className="cc-feedback error">لا بيانات تشغيلية لهذا البلد بعد — أضف صفوف المبيعات ونقاط البيع في بيانات الشركة ليظهر المؤشر بدل الصفر.</p>
      )}

      {showSettings && (
        <div className="cm-modal" role="dialog" aria-modal="true" aria-label="إعدادات الجغرافيا">
          <div className="cm-modal-body">
            <h3>إعدادات الجغرافيا</h3>
            <p className="cm-note">البلدان المسجّلة في السجل تأتي بحدودها من ملفات geoBoundaries. تفعيل بلد لا يعدّل شيفرة الصفحة — الخريطة والفلاتر والجداول تقرأ من السجل.</p>
            <ul className="cm-country-list">
              {COUNTRIES.map((item) => (
                <li key={item.id}>
                  <label>
                    <input type="checkbox" checked={enabled.includes(item.id)}
                      onChange={(event) => setEnabledCountries(event.target.checked ? [...enabled, item.id] : enabled.filter((id) => id !== item.id))} />
                    <span><b>{item.name}</b><small>{item.provinces.length} محافظة · {item.districts.length} قضاء · {item.source.adm1.license}</small></span>
                  </label>
                  {item.id === DEFAULT_COUNTRY && <em>الافتراضي</em>}
                </li>
              ))}
            </ul>
            <p className="cm-note">لإضافة بلد ثالث: أضف ملف حدوده المولّد في <code>src/lib/geo/generated</code> ومدخلاً في <code>src/lib/geo/registry.ts</code> ثم أضف بيانات الشركة له في <code>company-data.ts</code>. التفاصيل في docs/COMPANY_MAP_AR.md.</p>
            <button type="button" className="cc-btn" onClick={() => setShowSettings(false)}>تم</button>
          </div>
        </div>
      )}
    </div>
  );
}

function legendValue(value: number, layer: LayerId) {
  if (layer === "sales" || layer === "profit" || layer === "warehouses") return `${nf.format(value / 1e6)} م`;
  if (layer === "coverage" || layer === "credit") return `${nf.format(value)}٪`;
  return nf.format(value);
}

function Kpi({ label, value, note, tone = "neutral" }: { label: string; value: string; note?: string; tone?: "neutral" | "danger" }) {
  return <article className={`cc-kpi tone-${tone}`}><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</article>;
}

function ActionFor({ row, issues }: { row: ProvinceRow; issues: MapIssue[] }) {
  const open = issues.find((issue) => issue.province === row.code && issue.open);
  let action: { label: string; href: string; why: string } | null = null;
  if ((row.coveragePct ?? 100) < 60) action = { label: "فتح قضية تغطية", href: open ? `/cases/${encodeURIComponent(open.id)}` : "/deviations", why: `التغطية ${pct(row.coveragePct)} دون ٦٠٪ — نقاط مسجّلة بلا زيارة.` };
  else if ((row.overduePct ?? 0) > 25) action = { label: "فتح ملف التحصيل", href: open ? `/cases/${encodeURIComponent(open.id)}` : "/collection", why: `المتأخر ${pct(row.overduePct)} من الذمم — تجاوز حد السياسة.` };
  else if ((row.marginPct ?? 100) < 12) action = { label: "مراجعة الأسعار", href: "/offers", why: `هامش المساهمة ${pct(row.marginPct)} دون ١٢٪.` };
  else if (open) action = { label: "متابعة القضية المفتوحة", href: `/cases/${encodeURIComponent(open.id)}`, why: "قضية مفتوحة ضمن صلاحيتك في هذه المحافظة." };
  if (!action) {
    const missing = row.coveragePct === null || row.overduePct === null || row.marginPct === null;
    return <p className="cm-note">{missing
      ? "لا قضية مفتوحة هنا ضمن الفلاتر. بيانات المؤشرات غير مكتملة."
      : "لا إجراء عاجل وفق المؤشرات المعروضة."}</p>;
  }
  return (
    <div className="cm-action">
      <p>{action.why}</p>
      <Link className="cc-btn" href={action.href}>{action.label}</Link>
    </div>
  );
}

interface Chip { key: keyof MapFilters; value: string; label: string }
function buildChips(filters: MapFilters, country: ReturnType<typeof countryGeo>, summary: MapSummary | null): Chip[] {
  const chips: Chip[] = [];
  const province = country.provinces.find((item) => item.code === filters.province);
  if (province) chips.push({ key: "province", value: "all", label: province.name });
  if (filters.district !== "all") {
    const district = country.districts.find((item) => item.id === filters.district);
    chips.push({ key: "district", value: "all", label: district?.name ?? filters.district });
  }
  if (filters.channel !== "all") chips.push({ key: "channel", value: "all", label: filters.channel === "compare" ? "مقارنة قناتين" : CHANNEL_LABEL[filters.channel as ChannelId] ?? filters.channel });
  if (filters.period !== "current") chips.push({ key: "period", value: "current", label: PERIODS.find((period) => period.id === filters.period)?.label ?? filters.period });
  if (filters.branch !== "all") chips.push({ key: "branch", value: "all", label: filters.branch });
  if (filters.warehouse !== "all") chips.push({ key: "warehouse", value: "all", label: filters.warehouse });
  if (filters.category !== "all") chips.push({ key: "category", value: "all", label: `فئة: ${filters.category}` });
  if (filters.customerCategory !== "all") chips.push({ key: "customerCategory", value: "all", label: `عميل: ${CUSTOMER_CATEGORIES.find((category) => category.id === filters.customerCategory)?.name ?? filters.customerCategory}` });
  if (filters.rep !== "all") chips.push({ key: "rep", value: "all", label: `مندوب: ${summary?.options.reps.find((rep) => rep.id === filters.rep)?.name ?? filters.rep}` });
  if (filters.caseStatus !== "all") chips.push({ key: "caseStatus", value: "all", label: filters.caseStatus === "open" ? "قضايا مفتوحة" : "قضايا مغلقة" });
  if (filters.severity !== "all") chips.push({ key: "severity", value: "all", label: `خطورة: ${filters.severity}` });
  return chips;
}

