// بيانات الشركة الجغرافية — توليد حتمي (نفس المخرجات في كل تشغيل) فوق أرقام cityStats المعتمدة.
// الغرض: مصدر واحد تُجمَّع منه الخريطة والبطاقات والجداول، فلا تتناقض الأرقام بينها.
import { cityStats } from "./city-stats";
import { CITY_POINTS, countryGeo, districtsOf, provinceOf } from "./registry";
import { projectPoint } from "./projection";
import type {
  ChannelId, CompetitorObservation, CountryGeo, CustomerCategoryId, MapDataset, PosCount, PosPoint,
  RepRecord, SalesFact, WarehouseRecord,
} from "./types";

export const CHANNELS: { id: ChannelId; name: string }[] = [
  { id: "wholesale", name: "الجملة" },
  { id: "retail", name: "التجزئة" },
  { id: "supermarket", name: "السوبرماركت" },
  { id: "horeca", name: "المطاعم والفنادق" },
];

export const CATEGORIES = ["ألبان", "عصائر", "معلبات", "سناكس", "مشروبات", "زيوت", "مجمدات", "حلويات"];

export const CUSTOMER_CATEGORIES: { id: CustomerCategoryId; name: string }[] = [
  { id: "gold", name: "ذهبي" },
  { id: "stable", name: "مستقر" },
  { id: "atrisk", name: "معرّض للخطر" },
  { id: "sleeping", name: "نائم" },
  { id: "new", name: "جديد" },
];

const WAREHOUSE_BY_PROVINCE: Record<string, string> = {
  "IQ-BG": "مخزن بغداد", "IQ-BA": "مخزن البصرة", "IQ-AR": "مخزن أربيل",
  "IQ-SU": "مخزن السليمانية", "IQ-NA": "مخزن النجف", "IQ-NI": "مخزن الموصل",
};

export const branchOf = (provinceName: string) => `فرع ${provinceName}`;
export const warehouseFor = (province: string, provinceName: string) =>
  WAREHOUSE_BY_PROVINCE[province] ?? `مخزن ${provinceName}`;

export const hasWarehouse = (province: string) => province in WAREHOUSE_BY_PROVINCE;

/** مولّد أرقام حتمي مشتق من نص — لا Math.random حتى لا تختلف الأرقام بين الطلبَين */
function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (rng: () => number, min: number, max: number) => min + rng() * (max - min);
const pick = <T,>(rng: () => number, items: readonly T[]) => items[Math.floor(rng() * items.length)];

const MONTH_FACTOR = [1, 0.94, 1.06];
const CHANNEL_WEIGHT: Record<ChannelId, [number, number]> = {
  wholesale: [0.38, 0.52], retail: [0.17, 0.26], supermarket: [0.16, 0.24], horeca: [0.07, 0.15],
};
const CHANNEL_MARGIN: Record<ChannelId, [number, number]> = {
  wholesale: [0.1, 0.13], retail: [0.16, 0.2], supermarket: [0.13, 0.17], horeca: [0.19, 0.25],
};
const CHANNEL_CREDIT: Record<ChannelId, number> = { wholesale: 0.74, retail: 0.36, supermarket: 0.56, horeca: 0.24 };
const CUSTOMER_MIX: Record<CustomerCategoryId, number> = { gold: 0.1, stable: 0.38, atrisk: 0.2, sleeping: 0.19, new: 0.13 };

const SHOP_PREFIX = ["سوبرماركت", "بقالة", "أسواق", "ماركت", "مخازن", "مطعم"];
const SHOP_NAME = ["النور", "السلام", "الرافدين", "الكرادة", "الفرات", "دجلة", "الزهور", "الأمل", "الوفاء", "بابل", "الجميلة", "الرشيد"];
const REP_NAMES = ["أحمد الساعدي", "حسين كاظم", "مصطفى الجبوري", "علي عبد الحسن", "سارة كاظم", "زيد الحسيني", "نور الهدى", "عمر الدليمي", "يوسف التميمي", "ريم علي", "كرار الموسوي", "هدى العبيدي"];

const normalized = (values: number[]) => {
  const sum = values.reduce((a, b) => a + b, 0);
  return values.map((value) => value / (sum || 1));
};

/** إزاحة داخل مساحة القضاء في فضاء الإسقاط (الوحدة ≈ ١ كم) — موقع تقديري لا عنوان دقيق */
function jitter(centroid: [number, number], rng: () => number): [number, number] {
  const angle = rng() * Math.PI * 2;
  const radius = between(rng, 2, 16);
  return [centroid[0] + Math.cos(angle) * radius, centroid[1] + Math.sin(angle) * radius];
}

function countryDataset(country: CountryGeo): MapDataset {
  const facts: SalesFact[] = [];
  const pos: PosCount[] = [];
  const reps: RepRecord[] = [];
  const warehouses: WarehouseRecord[] = [];
  const competitors: CompetitorObservation[] = [];
  const points: PosPoint[] = [];

  const stats = new Map(cityStats.map((stat) => [stat.id, stat]));

  for (const province of country.provinces) {
    const stat = stats.get(province.nameEn);
    const districts = districtsOf(country, province.code);
    if (!stat || !districts.length) continue;
    const provinceName = province.name;
    const branch = branchOf(provinceName);
    const warehouse = warehouseFor(province.code, provinceName);
    const monthlySales = stat.sales * 1e6;
    const districtWeights = normalized(districts.map((district) => between(seeded(district.id), 0.6, 1.5)));
    const channelWeights = normalized(CHANNELS.map((channel) => between(seeded(province.code + channel.id), ...CHANNEL_WEIGHT[channel.id])));
    const categoryWeights = normalized(CATEGORIES.map((category) => between(seeded(province.code + category), 0.6, 1.4)));
    const anchor = CITY_POINTS[province.code];
    const anchorProjected: [number, number] | null = anchor
      ? projectPoint(country.projection, anchor.lon, anchor.lat)
      : province.centroid;

    for (const month of [0, 1, 2]) {
      districts.forEach((district, di) => {
        CHANNELS.forEach((channel, ci) => {
          CATEGORIES.forEach((category, gi) => {
            const rng = seeded(`${district.id}:${channel.id}:${category}:${month}`);
            const netSales = Math.round(monthlySales * MONTH_FACTOR[month] * districtWeights[di] * channelWeights[ci] * categoryWeights[gi]);
            const returnRate = between(rng, 0.012, 0.052);
            const targetFactor = between(seeded(`${district.id}:${channel.id}:${category}:target:${month}`), 1.02, 1.34);
            const margin = between(seeded(`${district.id}:${channel.id}:${category}:margin`), ...CHANNEL_MARGIN[channel.id]);
            const collection = Math.min(0.99, Math.max(0.5, stat.collectionPct / 100 + between(rng, -0.07, 0.05)));
            const creditSales = Math.round((netSales - netSales * returnRate) * CHANNEL_CREDIT[channel.id]);
            facts.push({
              province: province.code, district: district.id, branch, warehouse,
              channel: channel.id, category, month,
              netSales, returns: Math.round(netSales * returnRate), target: Math.round(netSales * targetFactor),
              contribution: Math.round(netSales * (1 - returnRate) * margin),
              creditSales, collected: Math.round(creditSales * collection),
            });
          });
        });
      });
    }

    // نقاط البيع — التغطية من إجمالي النقاط المسجّلة (المقام المعلن)
    const baseRng = seeded(`${country.id}:${province.code}:pos`);
    const active = stat.customers;
    const total = Math.round(active / between(baseRng, 0.76, 0.86));
    const visited = Math.round(total * Math.min(0.97, (stat.coverage === "active" ? 0.82 : 0.55) + between(baseRng, -0.06, 0.07)));
    const provinceDebt = Math.round(monthlySales * (1 - stat.collectionPct / 100) * 1.15);
    const posChannelWeights = normalized(CHANNELS.map((channel, ci) => channelWeights[ci] * (channel.id === "retail" ? 1.5 : 1)));
    districts.forEach((district, di) => {
      CUSTOMER_CATEGORIES.forEach((category) => {
        CHANNELS.forEach((channel, ci) => {
          const rng = seeded(`${district.id}:${channel.id}:${category.id}:pos`);
          const share = districtWeights[di] * posChannelWeights[ci] * CUSTOMER_MIX[category.id];
          const rowActive = Math.round(active * share);
          pos.push({
            province: province.code, district: district.id, channel: channel.id, customerCategory: category.id,
            total: Math.round(total * share), active: rowActive,
            visited: Math.min(rowActive, Math.round(visited * share)),
            debt: Math.round(provinceDebt * share * between(rng, 0.85, 1.15)),
            overdue: Math.round(provinceDebt * share * between(rng, 0.18, 0.58)),
          });
        });
      });
    });

    // المندوبون — ٢١٤ في الشركة موزعون بالوزن التجاري؛ المندوب يُعدّ مرة واحدة
    CHANNELS.forEach((channel, ci) => {
      const count = Math.max(1, Math.round(214 * (stat.sales / 567.4) * channelWeights[ci]));
      for (let index = 0; index < count; index++) {
        const district = districts[(index + ci) % districts.length];
        const rng = seeded(`${province.code}:${channel.id}:rep:${index}`);
        const planned = 220 + Math.round(between(rng, -20, 40));
        reps.push({
          id: `R-${province.code}-${channel.id}-${index + 1}`,
          name: index < REP_NAMES.length ? REP_NAMES[index] : `${pick(rng, REP_NAMES)} ${index + 1}`,
          province: province.code, district: district.id, channel: channel.id,
          active: rng() > 0.08,
          visitsPlanned: planned,
          visitsDone: Math.round(planned * between(rng, 0.58, 0.97)),
          deliveredOnTime: Math.round(between(rng, 0.72, 0.98) * 100),
        });
      }
    });

    if (hasWarehouse(province.code)) {
      const rng = seeded(`warehouse:${province.code}`);
      warehouses.push({
        id: `WH-${province.code}`,
        name: WAREHOUSE_BY_PROVINCE[province.code],
        province: province.code, district: districts[0].id,
        coords: anchorProjected ?? [0, 0],
        stockValue: Math.round(monthlySales * between(rng, 0.28, 0.42)),
        daysCover: Math.round(between(rng, 18, 46)),
        nearExpiryValue: Math.round(monthlySales * between(rng, 0.012, 0.05)),
        transfers: [],
      });
    }

    // رصد المنافسين — مصدر وتاريخ موثقان
    const competitorCount = Math.max(2, Math.min(4, Math.round(stat.sales / 40) + 1));
    for (let index = 0; index < competitorCount; index++) {
      const rng = seeded(`${province.code}:rival:${index}`);
      const district = districts[index % districts.length];
      const ourPrice = Math.round(between(rng, 1200, 4800));
      competitors.push({
        id: `C-${province.code}-${index + 1}`,
        brand: pick(rng, ["المنافس الوطني", "مجموعة الخليج", "توزيع الرافدين", "أسواق الشرق"]),
        province: province.code, district: district.id,
        coords: jitter(district.centroid, rng),
        category: pick(rng, CATEGORIES), ourPrice,
        theirPrice: Math.round(ourPrice * between(rng, 0.82, 1.12)),
        observedAt: `2025-12-0${1 + (index % 3)}`,
        source: `رصد ميداني — ${pick(rng, REP_NAMES)}`,
      });
    }

    // نقاط بيع مسجّلة — مركز المدينة عند توفرها، ومركز القضاء عند غياب العنوان
    districts.forEach((district, di) => {
      const rng = seeded(`${district.id}:points`);
      const count = anchor ? 5 : 2;
      for (let index = 0; index < count; index++) {
        const precise = rng() > 0.3;
        points.push({
          id: `P-${district.id}-${index + 1}`,
          name: `${pick(rng, SHOP_PREFIX)} ${pick(rng, SHOP_NAME)}${di ? ` ${di + 1}` : ""}`,
          province: province.code, district: district.id,
          channel: pick(rng, CHANNELS).id, customerCategory: pick(rng, CUSTOMER_CATEGORIES).id,
          precision: precise ? "point" : "district",
          coords: precise ? jitter(district.centroid, rng) : district.centroid,
          active: rng() > 0.18,
          lastVisitDays: Math.round(between(rng, 0, 40)),
          monthlySales: Math.round(between(rng, 2_500_000, 38_000_000)),
          debt: Math.round(between(rng, 0, 26_000_000)),
          rep: pick(rng, REP_NAMES),
        });
      }
    });
  }

  // مسارات نقل المخزون — من دفعات قريبة الانتهاء إلى فرع أعلى طلباً
  const stocked = warehouses.filter((warehouse) => warehouse.nearExpiryValue > 0);
  stocked.forEach((source, index) => {
    const target = stocked[(index + 1) % stocked.length];
    if (target && target.id !== source.id) {
      source.transfers.push({
        to: target.name,
        value: Math.round(source.nearExpiryValue * 0.4),
        reason: "دفعات قريبة الانتهاء مقابل طلب أعلى في فرع الوجهة",
      });
    }
  });

  return {
    country: country.id, facts, pos, reps, warehouses, competitors, points,
    unlocated: {
      count: country.id === "IQ" ? 9 : 0,
      value: country.id === "IQ" ? 41_800_000 : 0,
      reason: "سجلات عملاء بلا محافظة أو قضاء في ملف الاستيراد — لا تُحتسب في أي محافظة حتى تصحيح العنوان.",
    },
  };
}

const cache = new Map<string, MapDataset>();
export function mapDataset(countryId = "IQ"): MapDataset {
  if (!cache.has(countryId)) cache.set(countryId, countryDataset(countryGeo(countryId)));
  return cache.get(countryId)!;
}

export const datasetMeta = (countryId = "IQ") => {
  const country = countryGeo(countryId);
  return {
    provinces: country.provinces.length,
    districts: districtsOf(country).length,
    provinceName: provinceOf(country, country.id)?.name,
    ...mapDataset(countryId).unlocated,
  };
};
