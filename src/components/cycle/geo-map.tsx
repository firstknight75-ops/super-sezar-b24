"use client";
// لوحة رسم جغرافية واحدة: حدود حقيقية من geoBoundaries، إسقاط مشترك مع نقاط الشركة.
import { useMemo } from "react";
import type { CountryGeo, LayerId, MapDetail, Severity } from "@/lib/geo/types";
import { CITY_POINTS, provinceOf } from "@/lib/geo/registry";
import { projectPoint } from "@/lib/geo/projection";

export type OverlayId = "none" | "points" | "routes" | "heat";

const SEVERITY_COLOR: Record<Severity, string> = {
  red: "var(--danger)", amber: "var(--warn)", green: "var(--ok)",
};

/** مقياس لوني واحد لكل طبقة — أفتح للأدنى وأغلق للأعلى، ورمادي منقّط لغياب البيانات */
export function layerColor(layer: LayerId, value: number | null, min: number, max: number): string {
  if (value === null || Number.isNaN(value)) return "url(#no-data)";
  const raw = Math.max(0, Math.min(1, (value - min) / (max - min || 1)));
  // الطبقات الكمّية تُقاس بجذر النسبة حتى لا تُحجب المحافظات الصغيرة بجانب بغداد
  const t = ["coverage", "credit", "issues"].includes(layer) ? raw : Math.sqrt(raw);
  const amount = 16 + Math.round(t * 74);
  const token = layer === "credit" ? "var(--danger)" : layer === "competition" ? "var(--finance)"
    : layer === "reps" ? "var(--role)" : layer === "warehouses" ? "var(--brass)" : "var(--action)";
  return `color-mix(in srgb, ${token} ${amount}%, #fff)`;
}

function bbox(path: string): [number, number, number, number] {
  const numbers = path.match(/-?\d+(?:\.\d+)?/g) ?? [];
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (let index = 0; index + 1 < numbers.length; index += 2) {
    const x = Number(numbers[index]), y = Number(numbers[index + 1]);
    x1 = Math.min(x1, x); y1 = Math.min(y1, y);
    x2 = Math.max(x2, x); y2 = Math.max(y2, y);
  }
  return [x1, y1, x2, y2];
}

export interface MapPointMarker {
  id: string;
  x: number;
  y: number;
  r: number;
  color: string;
  label: string;
  precision?: string;
  ring?: number;
  name?: string;
  showName?: boolean;
  onClick?: () => void;
}

export function GeoCanvas({
  country, layer, values, activeProvince, onProvince, detail, overlay,
  height = 460, showCityLabels = true, emptyFill = "hatch", markerScale = 1,
  showProvinceLabels = true, markers,
}: {
  country: CountryGeo;
  layer: LayerId;
  values: Map<string, { value: number | null; severity?: Severity | null; label: string }>;
  activeProvince?: string | null;
  onProvince: (code: string | null) => void;
  detail?: MapDetail | null;
  overlay: OverlayId;
  height?: number;
  showCityLabels?: boolean;
  emptyFill?: "hatch" | "plain";
  markerScale?: number;
  showProvinceLabels?: boolean;
  markers?: MapPointMarker[];
}) {
  const numeric = [...values.values()].map((entry) => entry.value).filter((value): value is number => value !== null);
  const min = numeric.length ? Math.min(...numeric) : 0;
  const max = numeric.length ? Math.max(...numeric) : 1;
  const active = activeProvince ? provinceOf(country, activeProvince) : undefined;
  const viewBox = useMemo(() => {
    if (!active) return `0 0 ${country.viewBox.w} ${country.viewBox.h}`;
    const [x1, y1, x2, y2] = bbox(active.path);
    const pad = 40;
    return `${x1 - pad} ${y1 - pad} ${x2 - x1 + pad * 2} ${y2 - y1 + pad * 2}`;
  }, [active, country.viewBox]);
  const cities = useMemo(() => Object.values(CITY_POINTS)
    .filter((city, index, list) => city.province.startsWith(country.id) && list.findIndex((item) => item.province === city.province) === index)
    .map((city) => ({ ...city, at: projectPoint(country.projection, city.lon, city.lat) })), [country]);

  const heat = overlay === "heat" && detail?.points;
  const labelGap = active ? 12 : 30;
  const placed: [number, number][] = [];
  const free = (point: [number, number]) => {
    if (placed.some(([x, y]) => Math.hypot(x - point[0], y - point[1]) < labelGap)) return false;
    placed.push(point);
    return true;
  };
  const radiusFor = (value: number) => 4 + 10 * Math.sqrt(Math.max(0, value) / Math.max(1, max));

  return (
    <svg
      viewBox={viewBox}
      style={{ width: "100%", height, display: "block", background: "#f7f6f1" }}
      role="img"
      aria-label={`خريطة ${country.name} — ${layer}`}
      onClick={(event) => { if (event.target === event.currentTarget) onProvince(null); }}
    >
      <defs>
        <pattern id="no-data" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="#efece4" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="#d8d2c4" strokeWidth="1.4" />
        </pattern>
        <filter id="heat-soft" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>

      {country.provinces.map((province) => {
        const entry = values.get(province.code);
        const isActive = activeProvince === province.code;
        const fill = entry?.severity
          ? `color-mix(in srgb, ${SEVERITY_COLOR[entry.severity]} 62%, #fff)`
          : entry?.value === null || entry === undefined
            ? (emptyFill === "plain" ? "#f2efe7" : "url(#no-data)")
            : layerColor(layer, entry.value, min, max);
        return (
          <g key={province.code}>
            <path
              d={province.path}
              fill={fill}
              stroke={isActive ? "var(--ink)" : "#ffffff"}
              strokeWidth={isActive ? 2.4 : 0.9}
              style={{ cursor: "pointer", transition: "fill .15s" }}
              onClick={() => onProvince(isActive ? null : province.code)}
            >
              <title>{`${province.name} — ${entry?.label ?? "لا بيانات في النطاق"}`}</title>
            </path>
          </g>
        );
      })}

      {active && detail?.province === active.code && country.districts
        .filter((district) => district.province === active.code)
        .map((district) => (
          <path
            key={district.id}
            d={district.path}
            fill="none"
            stroke="#ffffff"
            strokeWidth={0.9}
            strokeDasharray="3 2"
            style={{ pointerEvents: "none" }}
          />
        ))}

      {overlay === "routes" && detail?.routes.map((route, index) => (
        <line
          key={`route-${index}`}
          x1={route.from[0]} y1={route.from[1]} x2={route.to[0]} y2={route.to[1]}
          stroke="var(--finance)" strokeWidth={1.4} strokeDasharray="5 4" opacity={0.75}
        >
          <title>{route.label}</title>
        </line>
      ))}

      {overlay !== "none" && detail?.warehouses.map((warehouse) => (
        <g key={warehouse.id}>
          <rect
            x={warehouse.coords[0] - 5} y={warehouse.coords[1] - 5} width={10} height={10}
            fill="var(--brass)" stroke="#fff" strokeWidth={1.2} rx={1.5} transform={`rotate(45 ${warehouse.coords[0]} ${warehouse.coords[1]})`}
          >
            <title>{`${warehouse.name} — مخزون ${Math.round(warehouse.stockValue / 1e6)} م د.ع · تغطية ${warehouse.daysCover} يوم`}</title>
          </rect>
        </g>
      ))}

      {(markers ?? []).map((marker) => (
        <g key={marker.id} style={{ cursor: marker.onClick ? "pointer" : "default" }} onClick={marker.onClick}>
          {marker.ring ? <circle cx={marker.x} cy={marker.y} r={marker.ring * markerScale} fill="none" stroke="var(--finance)" strokeWidth={1.2} strokeDasharray="3 2" opacity={0.85} /> : null}
          <circle cx={marker.x} cy={marker.y} r={marker.r * markerScale} fill={marker.color} fillOpacity={0.68} stroke="#fff" strokeWidth={1} />
          {marker.showName && marker.name ? (
            <text x={marker.x} y={marker.y - marker.r * markerScale - 4} textAnchor="middle" fontSize={15 * markerScale} fontWeight={650} fill="var(--ink)"
              style={{ pointerEvents: "none", paintOrder: "stroke", stroke: "#fff", strokeWidth: 3.2, strokeLinejoin: "round" }}>
              {marker.name}
            </text>
          ) : null}
          <title>{marker.label}</title>
        </g>
      ))}

      {heat && (
        <g filter="url(#heat-soft)" opacity={0.6} style={{ pointerEvents: "none" }}>
          {detail.points.filter((point) => point.coords).map((point) => (
            <circle key={`heat-${point.id}`} cx={point.coords![0]} cy={point.coords![1]} r={14} fill="var(--action)" opacity={0.24} />
          ))}
        </g>
      )}

      {overlay === "points" && detail?.points.filter((point) => point.coords && point.precision !== "unknown").map((point) => {
        const [x, y] = point.coords!;
        const radius = 2.4 + (point.monthlySales / 38_000_000) * 3.4;
        return (
          <g key={point.id}>
            {point.precision === "district" && <circle cx={x} cy={y} r={radius + 1.6} fill="none" stroke="var(--ink-3)" strokeWidth={0.7} strokeDasharray="1.6 1.4" />}
            <circle cx={x} cy={y} r={radius} fill={point.active ? "var(--action)" : "var(--warn)"} fillOpacity={0.75} stroke="#fff" strokeWidth={0.7}>
              <title>{`${point.name} — ${point.channel === "wholesale" ? "جملة" : point.channel === "retail" ? "تجزئة" : point.channel === "supermarket" ? "سوبرماركت" : "مطاعم"} · دقة الموقع: ${point.precision === "point" ? "إحداثيات مسجّلة" : "مركز القضاء"} · آخر زيارة ${point.lastVisitDays} يوم · دين ${Math.round(point.debt / 1e6)} م`}</title>
            </circle>
          </g>
        );
      })}

      {overlay === "points" && detail?.competitors.map((competitor) => (
        <g key={competitor.id}>
          <circle cx={competitor.coords[0]} cy={competitor.coords[1]} r={2.6} fill="var(--finance)" stroke="#fff" strokeWidth={0.7}>
            <title>{`${competitor.brand} — سعرنا ${competitor.ourPrice} مقابل ${competitor.theirPrice} · ${competitor.observedAt} · ${competitor.source}`}</title>
          </circle>
        </g>
      ))}

      {showCityLabels && cities.map((city) => {
        free(city.at);
        const entry = values.get(city.province);
        const radius = layer === "issues" && entry?.value ? radiusFor(entry.value) : 0;
        return (
          <g key={city.province + city.name} style={{ pointerEvents: "none" }}>
            {layer === "issues" && entry?.severity && (
              <circle cx={city.at[0]} cy={city.at[1]} r={radius} fill={SEVERITY_COLOR[entry.severity]} fillOpacity={0.5} stroke="#fff" strokeWidth={1} />
            )}
            <circle cx={city.at[0]} cy={city.at[1]} r={2.2} fill="var(--ink)" stroke="#fff" strokeWidth={0.9} />
            <text x={city.at[0] + 5} y={city.at[1] + 4} fontSize={active ? 15 : 17} fontWeight={650}
              fill="var(--ink)" style={{ paintOrder: "stroke", stroke: "#fff", strokeWidth: 3.4, strokeLinejoin: "round" }}>
              {city.name}
            </text>
          </g>
        );
      })}

      {showProvinceLabels && country.provinces.map((province) => {
        const entry = values.get(province.code);
        if (!entry || entry.value === null) return null;
        if (["IQ-BG", "IQ-BA", "IQ-AR", "IQ-NI", "IQ-NA", "IQ-SU"].includes(province.code) && showCityLabels) return null;
        if (!free(province.centroid)) return null;
        return (
          <text key={`label-${province.code}`} x={province.centroid[0]} y={province.centroid[1]} textAnchor="middle"
            fontSize={active ? 17 : 15} fill="var(--ink)" style={{ pointerEvents: "none", paintOrder: "stroke", stroke: "#fff", strokeWidth: 3, strokeLinejoin: "round" }}>
            {province.name}
          </text>
        );
      })}
    </svg>
  );
}
