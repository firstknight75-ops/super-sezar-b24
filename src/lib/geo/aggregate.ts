// تجميع واحد للخريطة والبطاقات والجدول — كل رقم يخرج من هنا، فلا يختلف مصدران.
// قاعدة الفلترة: صفوف المحافظات تُحسب بكل الفلاتر ما عدا فلتر المحافظة نفسه (لتبقى الخريطة قابلة للمقارنة)،
// أما الإجماليات فتطبّق الاختيار كاملاً. القناة تُفلتر في الإجماليات وتُترك للجدول ليظل يقارن الأربع قنوات.
import { CHANNELS } from "./company-data";
import { projectPoint } from "./projection";
import { countryGeo, districtsOf } from "./registry";
import type {
  ChannelId, ChannelRow, CountryGeo, DistrictRow, MapDataset, MapFilters, MapIssue, MapIssueRow, MapSummary,
  MetricTotals, ProvinceRow, Severity,
} from "./types";

export const emptyFilters = (country: string): MapFilters => ({
  country, province: "all", district: "all", branch: "all", warehouse: "all", channel: "all",
  category: "all", customerCategory: "all", rep: "all", period: "current", layer: "sales",
  caseStatus: "all", severity: "all",
});

const MONTHS: Record<MapFilters["period"], number[]> = { current: [0], previous: [1], quarter: [0, 1, 2] };

const emptyTotals = (): MetricTotals => ({
  netSales: null, returns: null, target: null, achievementPct: null, contribution: null, marginPct: null,
  creditSales: null, collected: null, collectionPct: null, debt: null, overdue: null, overduePct: null,
  posTotal: null, posActive: null, posVisited: null, coveragePct: null, activeReps: null,
  visitsDonePct: null, onTimePct: null, stockValue: null, nearExpiryValue: null,
  gapMillion: null, openIssues: null, redIssues: null,
});

/** الخانات التي لا يسندها المصدر إلى هذا الفلتر — تُعلن في الواجهة ولا تُعرض صفراً */
export function filterAvailability(filters: MapFilters): Record<string, string> {
  const notes: Record<string, string> = {};
  if (filters.rep !== "all") {
    notes.sales = "المبيعات غير مسندة إلى مندوب في ملف ERP — الفلتر يطبَّق على الزيارات والتغطية فقط.";
    notes.credit = "الذمم مسندة إلى نقطة البيع لا إلى المندوب — الفلتر لا يطبَّق على الائتمان.";
  }
  if (filters.customerCategory !== "all") {
    notes.sales = "المبيعات غير مصنّفة بفئة العميل في ملف ERP — الفلتر يطبَّق على نقاط البيع والذمم فقط.";
  }
  if (filters.caseStatus !== "all" || filters.severity !== "all") {
    notes.issuesOnly = "حالة القضية والخطورة تصفّي طبقة القضايا فقط، لا المبيعات والتغطية.";
  }
  if (filters.branch !== "all" && filters.warehouse !== "all") {
    notes.branchWarehouse = "الفرع والمخزن قد يتقاطعان؛ النتيجة هي تداخل الشرطين لا مجموعهما.";
  }
  return notes;
}

function sumBy<T>(rows: T[], value: (row: T) => number) {
  return rows.reduce((total, row) => total + value(row), 0);
}

function shareOf(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;
}

export function aggregate(
  dataset: MapDataset,
  filters: MapFilters,
  issues: MapIssue[],
  allowedProvinces: string[] | null,
): MapSummary {
  const country = countryGeo(dataset.country);
  const allowed = (province: string) => !allowedProvinces || allowedProvinces.includes(province);
  const months = MONTHS[filters.period] ?? MONTHS.current;
  const salesFilterable = filters.rep === "all" && filters.customerCategory === "all";
  const inProvince = (province: string) => filters.province === "all" || province === filters.province;

  // الفلاتر المشتركة (بلا محافظة) — أساس صفوف الخريطة والجداول
  const baseFacts = dataset.facts.filter((fact) =>
    allowed(fact.province) &&
    (filters.district === "all" || fact.district === filters.district) &&
    (filters.branch === "all" || fact.branch === filters.branch) &&
    (filters.warehouse === "all" || fact.warehouse === filters.warehouse) &&
    (filters.channel === "all" || filters.channel === "compare" || fact.channel === filters.channel) &&
    (filters.category === "all" || fact.category === filters.category) &&
    months.includes(fact.month)
  );
  const facts = baseFacts.filter((fact) => inProvince(fact.province));

  const previousMonth = filters.period === "current" ? 1 : filters.period === "previous" ? 2 : null;
  const previousFacts = previousMonth === null ? [] : dataset.facts.filter((fact) =>
    allowed(fact.province) &&
    (filters.district === "all" || fact.district === filters.district) &&
    (filters.branch === "all" || fact.branch === filters.branch) &&
    (filters.warehouse === "all" || fact.warehouse === filters.warehouse) &&
    (filters.channel === "all" || filters.channel === "compare" || fact.channel === filters.channel) &&
    (filters.category === "all" || fact.category === filters.category) &&
    fact.month === previousMonth
  );

  const basePos = dataset.pos.filter((row) =>
    allowed(row.province) &&
    (filters.district === "all" || row.district === filters.district) &&
    (filters.channel === "all" || filters.channel === "compare" || row.channel === filters.channel) &&
    (filters.customerCategory === "all" || row.customerCategory === filters.customerCategory)
  );
  const posRows = basePos.filter((row) => inProvince(row.province));

  const baseReps = dataset.reps.filter((rep) =>
    allowed(rep.province) &&
    (filters.district === "all" || rep.district === filters.district) &&
    (filters.channel === "all" || filters.channel === "compare" || rep.channel === filters.channel) &&
    (filters.rep === "all" || rep.id === filters.rep)
  );
  const repRows = baseReps.filter((rep) => inProvince(rep.province));

  const baseWarehouses = dataset.warehouses.filter((warehouse) =>
    allowed(warehouse.province) &&
    (filters.district === "all" || warehouse.district === filters.district) &&
    (filters.warehouse === "all" || warehouse.name === filters.warehouse)
  );
  const warehouses = baseWarehouses.filter((warehouse) => inProvince(warehouse.province));

  // حالة القضية والخطورة تصفّي طبقة القضايا وحدها — وتبقى المبيعات والتغطية كما هي
  const baseIssues = issues.filter((issue) =>
    allowed(issue.province) &&
    (filters.district === "all" || !issue.district || issue.district === filters.district) &&
    (filters.caseStatus === "all" || (filters.caseStatus === "open" ? issue.open : !issue.open)) &&
    (filters.severity === "all" || issue.severity === filters.severity)
  );
  const scopeIssues = baseIssues.filter((issue) => inProvince(issue.province));

  const totalsFor = (
    factRows: typeof baseFacts,
    posRowsIn: typeof basePos,
    repRowsIn: typeof baseReps,
    houseRows: typeof warehouses,
    issueRows: typeof baseIssues,
  ): MetricTotals => {
    const totals = emptyTotals();
    if (factRows.length) {
      totals.netSales = sumBy(factRows, (row) => row.netSales);
      totals.returns = sumBy(factRows, (row) => row.returns);
      totals.target = sumBy(factRows, (row) => row.target);
      totals.contribution = sumBy(factRows, (row) => row.contribution);
      totals.creditSales = sumBy(factRows, (row) => row.creditSales);
      totals.collected = sumBy(factRows, (row) => row.collected);
      totals.achievementPct = shareOf(totals.netSales, totals.target);
      totals.marginPct = shareOf(totals.contribution, totals.netSales);
      totals.collectionPct = shareOf(totals.collected, totals.creditSales);
    }
    if (posRowsIn.length) {
      totals.posTotal = sumBy(posRowsIn, (row) => row.total);
      totals.posActive = sumBy(posRowsIn, (row) => row.active);
      totals.posVisited = sumBy(posRowsIn, (row) => row.visited);
      totals.debt = sumBy(posRowsIn, (row) => row.debt);
      totals.overdue = sumBy(posRowsIn, (row) => row.overdue);
      totals.coveragePct = shareOf(totals.posVisited, totals.posTotal);
      totals.overduePct = shareOf(totals.overdue, totals.debt);
    }
    if (repRowsIn.length) {
      totals.activeReps = new Set(repRowsIn.filter((row) => row.active).map((row) => row.id)).size;
      totals.visitsDonePct = shareOf(sumBy(repRowsIn, (row) => row.visitsDone), sumBy(repRowsIn, (row) => row.visitsPlanned));
      const completed = sumBy(repRowsIn, (row) => row.visitsDone);
      totals.onTimePct = completed > 0
        ? Math.round(sumBy(repRowsIn, (row) => row.deliveredOnTime * row.visitsDone) / completed * 10) / 10
        : null;
    }
    if (houseRows.length) {
      totals.stockValue = sumBy(houseRows, (row) => row.stockValue);
      totals.nearExpiryValue = sumBy(houseRows, (row) => row.nearExpiryValue);
    }
    if (issueRows.length) {
      const open = issueRows.filter((issue) => issue.open);
      totals.openIssues = open.length;
      totals.redIssues = open.filter((issue) => issue.severity === "red").length;
      totals.gapMillion = Math.round(sumBy(open, (issue) => issue.gapMillion) * 10) / 10;
    }
    return totals;
  };

  const totals = totalsFor(salesFilterable ? facts : [], posRows, repRows, warehouses, scopeIssues);

  const provinces: ProvinceRow[] = country.provinces.filter((province) => allowed(province.code)).map((province) => {
    const factRows = baseFacts.filter((row) => row.province === province.code);
    const posRowsIn = basePos.filter((row) => row.province === province.code);
    const repRowsIn = baseReps.filter((row) => row.province === province.code);
    const houseRows = baseWarehouses.filter((row) => row.province === province.code);
    const issueRows = baseIssues.filter((row) => row.province === province.code);
    const rowTotals = totalsFor(salesFilterable ? factRows : [], posRowsIn, repRowsIn, houseRows, issueRows);
    const previousRows = salesFilterable ? previousFacts.filter((row) => row.province === province.code) : [];
    const previousNetSales = previousRows.length ? sumBy(previousRows, (row) => row.netSales) : null;
    const open = issueRows.filter((issue) => issue.open);
    const maxSeverity: Severity | null = open.some((issue) => issue.severity === "red") ? "red"
      : open.some((issue) => issue.severity === "amber") ? "amber" : open.length ? "green" : null;
    return {
      ...rowTotals,
      code: province.code,
      name: province.name,
      salesMillion: rowTotals.netSales === null ? null : Math.round(rowTotals.netSales / 1e5) / 10,
      contributionMillion: rowTotals.contribution === null ? null : Math.round(rowTotals.contribution / 1e5) / 10,
      debtMillion: rowTotals.debt === null ? null : Math.round(rowTotals.debt / 1e5) / 10,
      previousNetSales,
      changePct: previousNetSales && rowTotals.netSales !== null
        ? shareOf(rowTotals.netSales - previousNetSales, previousNetSales) : null,
      competitors: dataset.competitors.filter((competitor) => competitor.province === province.code).length,
      maxSeverity,
      hasData: factRows.length > 0,
    };
  });

  const channels: ChannelRow[] = CHANNELS.map((channel) => {
    const channelId = channel.id as ChannelId;
    const factRows = baseFacts.filter((row) => row.channel === channelId && inProvince(row.province));
    const channelPos = basePos.filter((row) => row.channel === channelId && inProvince(row.province));
    const channelReps = baseReps.filter((row) => row.channel === channelId && inProvince(row.province));
    const rowTotals = totalsFor(salesFilterable ? factRows : [], channelPos, channelReps, [], []);
    return { ...rowTotals, id: channelId, name: channel.name };
  });

  const districtRows: DistrictRow[] = districtsOf(country, filters.province === "all" ? undefined : filters.province)
    .filter((district) => allowed(district.province))
    .map((district) => {
      const factRows = baseFacts.filter((row) => row.district === district.id);
      const districtPos = basePos.filter((row) => row.district === district.id);
      const issueRows = baseIssues.filter((row) => row.district === district.id);
      const rowTotals = totalsFor(salesFilterable ? factRows : [], districtPos, [], [], issueRows);
      return {
        ...rowTotals, id: district.id, name: district.name, province: district.province,
        debtMillion: rowTotals.debt === null ? null : Math.round(rowTotals.debt / 1e5) / 10,
      } as DistrictRow;
    });

  const issueRows: MapIssueRow[] = scopeIssues
    .map((issue) => ({ ...issue, provinceName: country.provinces.find((province) => province.code === issue.province)?.name ?? issue.province }))
    .sort((a, b) => b.gapMillion - a.gapMillion);

  const availability = filterAvailability(filters);
  if (!salesFilterable) availability.sales = availability.sales ?? "هذا الفلتر لا يسند إليه المصدر مبيعات.";

  return {
    country: {
      id: country.id, name: country.name, source: country.source,
      viewBox: country.viewBox, projection: country.projection,
    },
    generatedAt: new Date().toISOString(),
    scope: { role: "", cities: [], restricted: !!allowedProvinces, excludedProvinces: [] },
    filters,
    totals,
    provinces,
    channels,
    districts: districtRows,
    issues: issueRows,
    unlocated: allowedProvinces ? { count: 0, value: 0, reason: "سجلات بلا موقع لا تُنسب إلى نطاق مدينة محدد — تظهر لحساب الشركة الكامل فقط." } : dataset.unlocated,
    availability,
    counts: {
      posPoints: dataset.points.filter((point) => allowed(point.province)).length,
      warehouses: dataset.warehouses.filter((warehouse) => allowed(warehouse.province)).length,
      competitors: dataset.competitors.filter((competitor) => allowed(competitor.province)).length,
    },
    options: {
      branches: [...new Set(dataset.facts.filter((fact) => allowed(fact.province)).map((fact) => fact.branch))].sort((a, b) => a.localeCompare(b, "ar")),
      warehouses: [...new Set(dataset.facts.filter((fact) => allowed(fact.province)).map((fact) => fact.warehouse))].sort((a, b) => a.localeCompare(b, "ar")),
      reps: dataset.reps.filter((rep) => allowed(rep.province)).slice(0, 400)
        .map((rep) => ({ id: rep.id, name: rep.name, province: rep.province })),
    },
  };
}

/** نقاط الخريطة لمحافظة مختارة — تُحمَّل عند التكبير لا مع الملخص */
export function detailFor(dataset: MapDataset, province: string, filters: MapFilters) {
  const country = countryGeo(dataset.country);
  const points = dataset.points.filter((point) =>
    point.province === province &&
    (filters.district === "all" || point.district === filters.district) &&
    (filters.channel === "all" || filters.channel === "compare" || point.channel === filters.channel) &&
    (filters.customerCategory === "all" || point.customerCategory === filters.customerCategory)
  );
  const limit = 260;
  const warehouses = dataset.warehouses.filter((warehouse) => warehouse.province === province);
  const competitors = dataset.competitors.filter((competitor) => competitor.province === province);
  const reps = dataset.reps.filter((rep) => rep.province === province &&
    (filters.channel === "all" || filters.channel === "compare" || rep.channel === filters.channel)
  ).slice(0, 40).map((rep) => ({
    id: rep.id, name: rep.name, district: rep.district, channel: rep.channel,
    active: rep.active, visitsDone: rep.visitsDone, visitsPlanned: rep.visitsPlanned,
  }));
  const routes = warehouses.flatMap((warehouse) => districtsOf(country, province).slice(0, 3).map((district) => ({
    from: warehouse.coords, to: district.centroid,
    label: `مسار تقديري: ${warehouse.name} ← ${district.name}`, estimated: true as const,
  })));
  return { province, points: points.slice(0, limit), warehouses, competitors, reps, routes, omittedPoints: Math.max(0, points.length - limit) };
}

export { projectPoint };
