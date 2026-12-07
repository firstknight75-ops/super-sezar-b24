import { mayReadCompanyMap, mayReadCase } from "@/lib/access/policy";
import { AccessError, failed, requirePrincipal, respond } from "@/lib/access/server";
import { aggregate, detailFor, emptyFilters } from "@/lib/geo/aggregate";
import { mapDataset } from "@/lib/geo/company-data";
import { countryGeo, DEFAULT_COUNTRY, COUNTRIES } from "@/lib/geo/registry";
import { loss, terminal, type Case } from "@/lib/cycle/domain";
import { readState } from "@/lib/cycle/repository";
import type { MapFilters, MapIssue } from "@/lib/geo/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ONE_OF = <T extends string>(value: string | null, options: readonly T[], fallback: T): T =>
  value && (options as readonly string[]).includes(value) ? (value as T) : fallback;

function filtersFrom(url: URL, country: string): MapFilters {
  const base = emptyFilters(country);
  const get = (key: string) => url.searchParams.get(key);
  return {
    ...base,
    province: get("province") ?? base.province,
    district: get("district") ?? base.district,
    branch: get("branch") ?? base.branch,
    warehouse: get("warehouse") ?? base.warehouse,
    channel: get("channel") ?? base.channel,
    category: get("category") ?? base.category,
    customerCategory: get("customerCategory") ?? base.customerCategory,
    rep: get("rep") ?? base.rep,
    period: ONE_OF(get("period"), ["current", "previous", "quarter"], base.period),
    layer: ONE_OF(get("layer"), ["sales", "coverage", "reps", "warehouses", "credit", "competition", "issues"], base.layer),
    caseStatus: ONE_OF(get("caseStatus"), ["all", "open", "closed"], base.caseStatus),
    severity: ONE_OF(get("severity"), ["all", "red", "amber", "green"], base.severity),
  };
}

/** ربط قضايا سجل القرار بالمحافظات — مع نفس تصفية الصلاحيات على القضية نفسها */
function issuesFor(user: ReturnType<typeof requirePrincipal>, countryId: string): MapIssue[] {
  const country = countryGeo(countryId);
  let cases: Case[] = [];
  try {
    cases = readState().cases.filter((record) => mayReadCase(user, record));
  } catch {
    cases = [];
  }
  return cases.map((record) => {
    const province = country.provinces.find((item) => item.name === record.city)?.code ?? "";
    const open = !terminal(record);
    return {
      id: record.id,
      title: record.title,
      province,
      severity: record.severity === "red" ? "red" : record.severity === "amber" ? "amber" : "green",
      stage: record.stage,
      gapMillion: Math.round((loss(record) * record.margin) / 1e5) / 10,
      open,
      city: record.city,
    } satisfies MapIssue;
  }).filter((issue) => issue.province);
}

/** نطاق الخادم: رمز محافظة لكل مدينة مسموحة؛ الحساب الكامل بلا قيد */
function scopeCodes(user: ReturnType<typeof requirePrincipal>, countryId: string): string[] | null {
  if (!user.cities?.length) return null;
  const country = countryGeo(countryId);
  return country.provinces
    .filter((province) => user.cities!.some((city) => city === province.name || city === province.nameEn))
    .map((province) => province.code);
}

export function GET(request: Request) {
  try {
    const user = requirePrincipal(request);
    if (!mayReadCompanyMap(user)) throw new AccessError(403, "خريطة الشركة متاحة للمدير العام والمدير التجاري فقط.");
    const url = new URL(request.url);
    const countryId = url.searchParams.get("country") ?? DEFAULT_COUNTRY;
    if (!COUNTRIES.some((country) => country.id === countryId)) throw new AccessError(400, "بلد غير مسجّل في سجل الجغرافيا.");
    const filters = filtersFrom(url, countryId);
    const country = countryGeo(countryId);
    if (filters.province !== "all" && !country.provinces.some((province) => province.code === filters.province))
      throw new AccessError(422, "المحافظة خارج البلد المختار.");
    const codes = scopeCodes(user, countryId);
    if (codes && filters.province !== "all" && !codes.includes(filters.province))
      throw new AccessError(403, "المحافظة خارج نطاق الحساب.");

    const dataset = mapDataset(countryId);
    if (url.searchParams.get("view") === "detail") {
      if (filters.province === "all") throw new AccessError(422, "اختر محافظة لتحميل النقاط والتفاصيل.");
      const detail = detailFor(dataset, filters.province, filters);
      return respond({ ...detail, generatedAt: new Date().toISOString() });
    }

    const summary = aggregate(dataset, filters, issuesFor(user, countryId), codes);
    summary.scope = {
      role: user.role,
      cities: user.cities ?? [],
      restricted: !!codes,
      excludedProvinces: codes ? country.provinces.filter((province) => !codes.includes(province.code)).map((province) => province.name) : [],
    };
    return respond(summary);
  } catch (error) {
    return failed(error);
  }
}
