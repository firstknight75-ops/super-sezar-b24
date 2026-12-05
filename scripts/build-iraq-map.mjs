// يحول GeoJSON محافظات العراق إلى مسارات SVG مضغوطة داخل src/lib/dcb/iraq.ts
import { readFileSync, writeFileSync } from "fs";

const AR = {
  "Al-Anbar": "الأنبار",
  "Babil": "بابل",
  "Baghdad": "بغداد",
  "Al-Basrah": "البصرة",
  "Dhi Qar": "ذي قار",
  "Diyala": "ديالى",
  "Dohuk": "دهوك",
  "Erbil": "أربيل",
  "Halabja": "حلبجة",
  "Karbala": "كربلاء",
  "Kirkuk": "كركوك",
  "Maysan": "ميسان",
  "Al-Muthanna": "المثنى",
  "An-Najaf": "النجف",
  "Ninawa": "نينوى",
  "Al-Qadisiyah": "القادسية",
  "Salah al-Din": "صلاح الدين",
  "Al-Sulaimaniyah": "السليمانية",
  "Wasit": "واسط",
};

const gj = JSON.parse(readFileSync("/tmp/irq_adm1.json", "utf8"));
const K = 88; // مقياس العرض
const cosLat = Math.cos((33.5 * Math.PI) / 180); // تصحيح العرض التقريبي
const project = ([lon, lat]) => [
  (lon - 36) * cosLat * K,
  (38.8 - lat) * K,
];

let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
const provinces = [];

for (const f of gj.features) {
  const en = f.properties.shapeName;
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  // أخذ أكبر حلقة فقط لتبسيط الحجم
  let rings = polys.map((p) => p[0]);
  rings.sort((a, b) => b.length - a.length);
  const ring = rings[0];
  const pts = ring.map(project);
  for (const [x, y] of pts) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  provinces.push({ en, ar: AR[en] ?? en, pts });
}

const W = Math.ceil(maxX - minX), H = Math.ceil(maxY - minY);
const out = provinces.map((p) => {
  // تقريب إلى شبكة 0.5 لتقليل الحجم + إزالة النقاط المتقاربة
  const q = [];
  for (const [x, y] of p.pts) {
    const qx = Math.round(x - minX), qy = Math.round(y - minY);
    const prev = q[q.length - 1];
    if (!prev || prev[0] !== qx || prev[1] !== qy) q.push([qx, qy]);
  }
  const d = "M" + q.map(([x, y]) => `${x} ${y}`).join("L") + "Z";
  // مركز ثقيل: متوسط النقاط المبسطة
  const cx = q.reduce((s, [x]) => s + x, 0) / q.length;
  const cy = q.reduce((s, [, y]) => s + y, 0) / q.length;
  return `  { id: ${JSON.stringify(p.en)}, name: ${JSON.stringify(p.ar)}, path: ${JSON.stringify(d)}, cx: ${Math.round(cx)}, cy: ${Math.round(cy)} },`;
});

const ts = `// خريطة العراق — ${provinces.length} محافظة (مصدر الحدود: geoBoundaries ADM1 مبسطة)
// مسارات SVG بإسقاط مبسط — viewBox 0 0 ${W} ${H}
export interface IraqProvince {
  id: string;
  name: string;
  path: string;
  cx: number;
  cy: number;
}
export const IRAQ_VIEWBOX = { w: ${W}, h: ${H} } as const;
export const IRAQ_PROVINCES: IraqProvince[] = [
${out.join("\n")}
];
`;
writeFileSync("/home/z/my-project/src/lib/dcb/iraq.ts", ts);
console.log("provinces:", provinces.map((p) => p.en).join(", "));
console.log("viewBox:", W, H, "file chars:", ts.length);
