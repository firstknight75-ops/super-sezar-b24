import assert from "node:assert/strict";
import test from "node:test";
import { aggregate, emptyFilters } from "@/lib/geo/aggregate";
import { CHANNELS, mapDataset } from "@/lib/geo/company-data";
import { countryGeo, COUNTRIES, cycleCityProvince, DEFAULT_COUNTRY, provinceOf } from "@/lib/geo/registry";
import { mayReadCompanyMap } from "@/lib/access/policy";
import type { AppUser } from "@/lib/dcb/types";
import type { MapIssue } from "@/lib/geo/types";

const dataset = mapDataset("IQ");
const country = countryGeo("IQ");
const baghdad = country.provinces.find((province) => province.name === "بغداد")!;
const basra = country.provinces.find((province) => province.name === "البصرة")!;

const issues: MapIssue[] = [
  { id: "C-1", title: "قضية بغداد", province: baghdad.code, severity: "red", stage: "assigned", gapMillion: 12.5, open: true, city: "بغداد" },
  { id: "C-2", title: "قضية البصرة", province: basra.code, severity: "amber", stage: "proposed", gapMillion: 4.2, open: true, city: "البصرة" },
];
const user = (role: AppUser["role"], extra: Partial<AppUser> = {}): AppUser => ({
  id: "U-T", name: "اختبار", username: "test", role, active: true, lastLogin: "", createdAt: "",
  permissions: ["pulse", "dashboard", "collection", "reps"], ...extra,
});

test("العراق هو البلد الافتراضي والبلدان مضافة من السجل", () => {
  assert.equal(DEFAULT_COUNTRY, "IQ");
  assert.equal(country.provinces.length, 18);
  assert.ok(country.districts.length >= 90, "الأقضية مستوردة من ADM2");
  assert.ok(COUNTRIES.some((item) => item.id === "JO"), "بلد ثانٍ مسجّل في السجل دون تعديل شيفرة الصفحة");
  assert.equal(country.source.adm1.license.startsWith("CC0"), true);
});

test("الخريطة والبطاقات والجدول تقرأ من التجميع نفسه: قناة واحدة + محافظة + فترة", () => {
  const filters = { ...emptyFilters("IQ"), province: baghdad.code, channel: "wholesale", period: "current" as const };
  const summary = aggregate(dataset, filters, issues, null);
  const manual = dataset.facts
    .filter((fact) => fact.province === baghdad.code && fact.channel === "wholesale" && fact.month === 0)
    .reduce((total, fact) => total + fact.netSales, 0);
  assert.equal(summary.totals.netSales, manual, "بطاقة الملخص = مجموع صفوف المصدر للنطاق نفسه");
  assert.equal(summary.provinces.find((row) => row.code === baghdad.code)?.netSales, manual, "المحافظة على الخريطة = المجموع");
  assert.equal(summary.channels.find((row) => row.id === "wholesale")?.netSales, manual, "جدول القنوات = المجموع");
  assert.equal(summary.districts.filter((row) => row.province === baghdad.code).reduce((total, row) => total + (row.netSales ?? 0), 0), manual, "صفوف الأقضية تجمع إلى المجموع نفسه");
});

test("الهدف والهامش والنسب تُحسب من البسط والمقام المجمعين", () => {
  const filters = { ...emptyFilters("IQ"), province: basra.code, channel: "retail", period: "quarter" as const };
  const summary = aggregate(dataset, filters, issues, null);
  const rows = dataset.facts.filter((fact) => fact.province === basra.code && fact.channel === "retail" && fact.month <= 2);
  const net = rows.reduce((total, fact) => total + fact.netSales, 0);
  const target = rows.reduce((total, fact) => total + fact.target, 0);
  const contribution = rows.reduce((total, fact) => total + fact.contribution, 0);
  assert.equal(summary.totals.netSales, net);
  assert.equal(summary.totals.achievementPct, Math.round((net / target) * 1000) / 10);
  assert.equal(summary.totals.marginPct, Math.round((contribution / net) * 1000) / 10);
});

test("نقاط البيع والمندوبون لا يُعدّون مرتين، والتغطية بمقام معلن", () => {
  const summary = aggregate(dataset, { ...emptyFilters("IQ"), province: baghdad.code }, issues, null);
  const posRows = dataset.pos.filter((row) => row.province === baghdad.code);
  const repRows = dataset.reps.filter((row) => row.province === baghdad.code);
  assert.equal(summary.totals.posTotal, posRows.reduce((total, row) => total + row.total, 0));
  assert.equal(summary.totals.posVisited, posRows.reduce((total, row) => total + row.visited, 0));
  assert.equal(summary.totals.coveragePct, Math.round((summary.totals.posVisited! / summary.totals.posTotal!) * 1000) / 10);
  assert.equal(summary.totals.activeReps, new Set(repRows.filter((row) => row.active).map((row) => row.id)).size);
  assert.ok(summary.totals.posActive! <= summary.totals.posTotal!, "النشطة لا تتجاوز المسجّلة");
});

test("تقييد الصلاحية على الخادم قبل التجميع: لا أرقام من خارج النطاق", () => {
  const restricted = aggregate(dataset, emptyFilters("IQ"), issues, [basra.code]);
  const onlyBasra = aggregate(dataset, { ...emptyFilters("IQ"), province: basra.code }, issues, null);
  assert.equal(restricted.provinces.length, 1);
  assert.equal(restricted.provinces[0].code, basra.code);
  assert.equal(restricted.totals.netSales, onlyBasra.totals.netSales);
  assert.ok(restricted.totals.netSales! < aggregate(dataset, emptyFilters("IQ"), issues, null).totals.netSales!);
  assert.equal(restricted.issues.length, 1, "القضايا خارج النطاق لا تظهر");
  assert.equal(restricted.unlocated.count, 0, "سجلات بلا موقع لا تُنسب إلى نطاق محدّد");
});

test("الفرق بين الصفر وغير المتاح معلن، والفلتر غير المدعوم لا يعرض صفراً", () => {
  const summary = aggregate(dataset, { ...emptyFilters("IQ"), rep: "R-NOPE" }, issues, null);
  assert.equal(summary.totals.netSales, null, "فلتر المندوب لا يسند إليه المصدر مبيعات");
  assert.ok(summary.availability.sales);
  const finite = aggregate(dataset, { ...emptyFilters("IQ"), province: baghdad.code }, issues, null);
  assert.equal(typeof finite.totals.netSales, "number");
});

test("مؤشرات القضايا تُفلتر بالحالة والخطورة", () => {
  const all = aggregate(dataset, emptyFilters("IQ"), issues, null);
  const red = aggregate(dataset, { ...emptyFilters("IQ"), severity: "red" }, issues, null);
  assert.equal(all.totals.openIssues, 2);
  assert.equal(red.totals.openIssues, 1);
  assert.equal(red.totals.gapMillion, 12.5);
  assert.ok(red.totals.netSales === all.totals.netSales, "فلتر القضية لا يمسّ المبيعات");
});

test("بلد ثانٍ بلا بيانات تشغيلية: ١٢ محافظة، أرقام غير متاحة لا أصفار", () => {
  const jordan = mapDataset("JO");
  const summary = aggregate(jordan, emptyFilters("JO"), [], null);
  assert.equal(summary.country.id, "JO");
  assert.equal(summary.provinces.length, 12);
  assert.equal(summary.provinces.every((row) => row.hasData === false), true);
  assert.equal(summary.totals.netSales, null);
  assert.equal(summary.totals.posTotal, null);
});

test("صلاحية الخريطة: المدير العام والتجاري فقط، والمالي والإداري ممنوعان", () => {
  assert.equal(mayReadCompanyMap(user("gm", { permissions: ["pulse"] })), true);
  assert.equal(mayReadCompanyMap(user("commercial", { permissions: ["dashboard"] })), true);
  assert.equal(mayReadCompanyMap(user("finance", { permissions: ["dashboard", "collection"] })), false);
  assert.equal(mayReadCompanyMap(user("admin", { permissions: ["users_admin", "dashboard"] })), false);
  assert.equal(mayReadCompanyMap(user("gm", { permissions: [], active: false })), false);
});

test("كل قناة في جدول المقارنة تجمع إلى الإجمالي حين لا يوجد فلتر قناة", () => {
  const summary = aggregate(dataset, emptyFilters("IQ"), issues, null);
  const channelSum = summary.channels.reduce((total, row) => total + (row.netSales ?? 0), 0);
  assert.equal(channelSum, summary.totals.netSales);
  assert.equal(new Set(CHANNELS.map((channel) => channel.id)).size, summary.channels.length);
  assert.equal(provinceOf(country, baghdad.code)?.name, "بغداد");
});


test("تُقارن الأشهر المتساوية وتبقى نسبة التسليم ضمن مقياس النسبة المئوية", () => {
  const filters = { ...emptyFilters("IQ"), province: baghdad.code, period: "previous" as const };
  const summary = aggregate(dataset, filters, [], null);
  assert.ok(summary.totals.onTimePct! >= 72 && summary.totals.onTimePct! <= 98);
  const previous = summary.provinces.find(row => row.code === baghdad.code)!;
  const monthBeforePrevious = dataset.facts.filter(fact => fact.province === baghdad.code && fact.month === 2)
    .reduce((total, fact) => total + fact.netSales, 0);
  assert.equal(previous.previousNetSales, monthBeforePrevious);
  const quarter = aggregate(dataset, { ...filters, period: "quarter" }, [], null);
  assert.equal(quarter.provinces.find(row => row.code === baghdad.code)?.changePct, null);
  assert.equal(cycleCityProvince("الموصل", "IQ"), "IQ-NI");
  assert.equal(cycleCityProvince("الموصل", "JO"), "");
});
