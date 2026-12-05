import {portfolioExample} from "./portfolio";
import {comparisonExample} from "./comparison";

export const operationNames = {
  transfer: "تحويل المخزون",
  portfolio: "توزيع الميزانية والعروض والتحويلات",
  portfolio_batch: "تشغيل جماعي ومقارنة المحللات",
  comparison: "مقارنة بدائل القضية",
  expiry: "أهلية الصلاحية",
  demand: "توقع الطلب",
  pricing: "حساسية السعر",
} as const;

export type CoreOperation = keyof typeof operationNames;

export const examples: Record<CoreOperation, Record<string, unknown>> = {
  comparison: comparisonExample,
  portfolio: portfolioExample,
  portfolio_batch: {...portfolioExample,compare_budgets:[],solvers:["highs","mha_pso","mha_gwo"]},
  transfer: {
    donors: [{ warehouse: "المخزن الرئيسي", product: "لبن مبرد", units: 64 }],
    receivers: [
      { warehouse: "شرق بغداد", product: "لبن مبرد", units: 42, penalty: 2200 },
      { warehouse: "البصرة", product: "لبن مبرد", units: 45, penalty: 1800 },
    ],
    docks: [{ warehouse: "شرق بغداد", capacity: 36 }, { warehouse: "البصرة", capacity: 44 }],
    lanes: [
      { from: "المخزن الرئيسي", to: "شرق بغداد", capacity: 45, fixed: 2500, eta_days: 1,
        source: "تمرين توزيع اصطناعي", items: [{ product: "لبن مبرد", weight: 1, cost: 70 }] },
      { from: "المخزن الرئيسي", to: "البصرة", capacity: 44, fixed: 4300, eta_days: 1,
        source: "تمرين توزيع اصطناعي", items: [{ product: "لبن مبرد", weight: 1, cost: 100 }] },
    ],
    strategy: "wide_search",
  },
  expiry: {
    as_of: "2026-11-01", horizon_end: "2026-11-05", min_shelf_days: 2, available: 50,
    lots: [{ code: "LOT-01", units: 20, expiry: "2026-11-04" }, { code: "LOT-02", units: 30, expiry: "2026-11-12" }],
    inbound: [{ reference: "PO-01", units: 16, expected_on: "2026-11-05", expiry_on: "2026-11-11" }],
  },
  demand: {
    start: "2025-10-01", horizon: 14,
    history: Array.from({ length: 182 }, (_, index) => [51, 49, 54, 57, 56, 64, 31][index % 7] + index % 5),
  },
  pricing: { price: 1200, base_units: 1800, elasticity: -1.4, unit_cost: 795, floor_margin: 0.12, max_move: 0.1, stock_cap: 2200 },
};
