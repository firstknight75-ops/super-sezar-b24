// أنواع طبقة الجغرافيا المشتركة بين الخادم والواجهة.
import type { ProjectionSpec } from "./projection";

export type ChannelId = "wholesale" | "retail" | "supermarket" | "horeca";
export type CustomerCategoryId = "gold" | "stable" | "atrisk" | "sleeping" | "new";
export type LayerId = "sales" | "profit" | "coverage" | "reps" | "warehouses" | "credit" | "competition" | "issues";
export type PeriodId = "current" | "previous" | "quarter";
export type GeoPrecision = "point" | "district" | "province" | "unknown";
export type Severity = "red" | "amber" | "green";

export interface GeoDistrict {
  id: string;
  province: string;
  name: string;
  nameEn: string;
  path: string;
  centroid: [number, number];
}

export interface GeoProvince {
  code: string;
  name: string;
  nameEn: string;
  path: string;
  centroid: [number, number];
}

export interface CountryGeo {
  id: string;
  name: string;
  nameEn: string;
  default: boolean;
  /** البلد يظهر في الفلاتر فقط بعد تفعيله من إعدادات الجغرافيا */
  active: boolean;
  projection: ProjectionSpec;
  viewBox: { w: number; h: number };
  source: {
    adm1: { id: string; year: string; license: string; url: string };
    adm2?: { id: string; year: string; license: string; url: string };
  };
  provinces: GeoProvince[];
  districts: GeoDistrict[];
}

export interface CityPoint {
  name: string;
  province: string;
  lon: number;
  lat: number;
}

export interface SalesFact {
  province: string;
  district: string;
  branch: string;
  warehouse: string;
  channel: ChannelId;
  category: string;
  month: number; // 0 = الشهر الحالي، 1 = السابق، 2 = قبل السابقين
  netSales: number;
  returns: number;
  target: number;
  contribution: number;
  creditSales: number;
  collected: number;
}

export interface PosCount {
  province: string;
  district: string;
  channel: ChannelId;
  customerCategory: CustomerCategoryId;
  total: number;
  active: number;
  visited: number;
  debt: number;
  overdue: number;
}

export interface RepRecord {
  id: string;
  name: string;
  province: string;
  district: string;
  channel: ChannelId;
  active: boolean;
  visitsPlanned: number;
  visitsDone: number;
  deliveredOnTime: number;
}

export interface WarehouseRecord {
  id: string;
  name: string;
  province: string;
  district: string;
  coords: [number, number];
  stockValue: number;
  daysCover: number;
  nearExpiryValue: number;
  transfers: { to: string; value: number; reason: string }[];
}

export interface CompetitorObservation {
  id: string;
  brand: string;
  province: string;
  district: string;
  coords: [number, number];
  category: string;
  ourPrice: number;
  theirPrice: number;
  observedAt: string;
  source: string;
}

export interface PosPoint {
  id: string;
  name: string;
  province: string;
  district: string;
  channel: ChannelId;
  customerCategory: CustomerCategoryId;
  precision: GeoPrecision;
  coords: [number, number] | null;
  active: boolean;
  lastVisitDays: number;
  monthlySales: number;
  debt: number;
  rep: string;
}

export interface MapIssue {
  id: string;
  title: string;
  province: string;
  district?: string;
  severity: Severity;
  stage: string;
  gapMillion: number;
  open: boolean;
  city: string;
}

export interface MapDataset {
  country: string;
  facts: SalesFact[];
  pos: PosCount[];
  reps: RepRecord[];
  warehouses: WarehouseRecord[];
  competitors: CompetitorObservation[];
  points: PosPoint[];
  unlocated: { count: number; value: number; reason: string };
}

export interface MapFilters {
  country: string;
  province: string;
  district: string;
  branch: string;
  warehouse: string;
  channel: string;
  category: string;
  customerCategory: string;
  rep: string;
  period: PeriodId;
  layer: LayerId;
  caseStatus: string;
  severity: string;
}

export interface MetricTotals {
  netSales: number | null;
  returns: number | null;
  target: number | null;
  achievementPct: number | null;
  contribution: number | null;
  marginPct: number | null;
  creditSales: number | null;
  collected: number | null;
  collectionPct: number | null;
  debt: number | null;
  overdue: number | null;
  overduePct: number | null;
  posTotal: number | null;
  posActive: number | null;
  posVisited: number | null;
  coveragePct: number | null;
  activeReps: number | null;
  visitsDonePct: number | null;
  onTimePct: number | null;
  stockValue: number | null;
  nearExpiryValue: number | null;
  gapMillion: number | null;
  openIssues: number | null;
  redIssues: number | null;
}

export interface ProvinceRow extends MetricTotals {
  code: string;
  name: string;
  salesMillion: number | null;
  contributionMillion: number | null;
  debtMillion: number | null;
  previousNetSales: number | null;
  changePct: number | null;
  competitors: number;
  maxSeverity: Severity | null;
  hasData: boolean;
}

export interface ChannelRow extends MetricTotals {
  id: ChannelId;
  name: string;
}

export interface DistrictRow extends MetricTotals {
  id: string;
  name: string;
  province: string;
  coveragePct: number | null;
  debtMillion: number | null;
  netSales: number | null;
}

export interface MapIssueRow extends MapIssue {
  provinceName: string;
}

export interface MapSummary {
  dataMode?: "demo" | "case-register";
  country: { id: string; name: string; source: CountryGeo["source"]; viewBox: { w: number; h: number }; projection: ProjectionSpec };
  generatedAt: string;
  scope: { role: string; cities: string[]; restricted: boolean; excludedProvinces: string[] };
  filters: MapFilters;
  totals: MetricTotals;
  provinces: ProvinceRow[];
  channels: ChannelRow[];
  districts: DistrictRow[];
  issues: MapIssueRow[];
  unlocated: { count: number; value: number; reason: string };
  availability: Record<string, string>;
  counts: { posPoints: number; warehouses: number; competitors: number };
  options: { branches: string[]; warehouses: string[]; reps: { id: string; name: string; province: string }[] };
}

export interface MapDetail {
  dataMode?: MapSummary["dataMode"];
  province: string;
  points: PosPoint[];
  warehouses: WarehouseRecord[];
  competitors: CompetitorObservation[];
  reps: { id: string; name: string; district: string; channel: ChannelId; active: boolean; visitsDone: number; visitsPlanned: number }[];
  routes: { from: [number, number]; to: [number, number]; label: string; estimated: true }[];
  omittedPoints: number;
}
