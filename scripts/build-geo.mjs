#!/usr/bin/env node
/**
 * يبني ملفات الحدود الجغرافية المستخدمة في الخريطة من geoBoundaries.
 *
 * المصدر: geoBoundaries (https://www.geoboundaries.org) — gbOpen
 *   العراق ADM1 (IRQ-ADM1-90741666، حدود 2022، CC0 1.0) و ADM2 (IRQ-ADM2-34846034، CC BY 3.0 IGO)
 *   الأردن ADM1 (JOR-ADM1-50493656، CC BY 2.5)
 * الإسقاط: Web Mercator (EPSG:3857) ثم تحجيم خطّي إلى صندوق عرض ثابت.
 * إعادة التوليد: node scripts/build-geo.mjs (يتطلب شبكة؛ الملفات المولّدة تُحفظ في المستودع)
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const SNAPSHOT = "1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc";
const SOURCES = {
  IQ: {
    name: "العراق", nameEn: "Iraq", default: true,
    adm1: { url: `https://www.geoboundaries.org/data/snapshots/${SNAPSHOT}/gbOpen/IRQ/ADM1/geoBoundaries-IRQ-ADM1_simplified.geojson`, id: "IRQ-ADM1-90741666", year: "2022", license: "CC0 1.0 Universal" },
    adm2: { url: `https://www.geoboundaries.org/data/snapshots/${SNAPSHOT}/gbOpen/IRQ/ADM2/geoBoundaries-IRQ-ADM2_simplified.geojson`, id: "IRQ-ADM2-34846034", year: "2022", license: "CC BY 3.0 IGO" },
  },
  JO: {
    name: "الأردن", nameEn: "Jordan", default: false,
    adm1: { url: `https://www.geoboundaries.org/data/snapshots/${SNAPSHOT}/gbOpen/JOR/ADM1/geoBoundaries-JOR-ADM1_simplified.geojson`, id: "JOR-ADM1-50493656", year: "2022", license: "CC BY 2.5" },
  },
};

const AR_DISTRICTS = {
  "Abu Al-Khaseeb": "أبو الخصيب", "Afaq": "عفك", "Ain Al-Tamur": "عين التمر", "Al-Adhamiya": "الأعظمية",
  "Al-Amadiya": "العمادية", "Al-Amara": "العمارة", "Al-Baaj": "البعاج", "Al-Basrah": "البصرة",
  "Al-Chibayish": "الجبايش", "Al-Daur": "الدور", "Al-Diwaniya": "الديوانية", "Al-Falluja": "الفلوجة",
  "Al-Faw": "الفاو", "Al-Hai": "الحي", "Al-Hamdaniya": "الحمدانية", "Al-Hamza": "الحمزة",
  "Al-Hashimiya": "الهاشمية", "Al-Hatra": "الحضر", "Al-Hawiga": "الحويجة", "Al-Hilla": "الحلة",
  "Al-Hindiya": "الهندية", "Al-Kadhmiyah": "الكاظمية", "Al-Kahla": "الكحلاء", "Al-Kaim": "القائم",
  "Al-Karkh": "الكرخ", "Al-Khalis": "الخالص", "Al-Khidhir": "الخضر", "Al-Kufa": "الكوفة", "Al-Kut": "الكوت",
  "Al-Mada'in": "المدائن", "Al-Mahaweel": "المحاويل", "Al-Mahmoudiya": "المحمودية", "Al-Maimouna": "الميمونة",
  "Al-Manathera": "المناذرة", "Al-Mejar Al-Kabir": "المجر الكبير", "Al-Midaina": "المدينة", "Al-Mosul": "الموصل",
  "Al-Muqdadiya": "المقدادية", "Al-Mussyab": "المسيب", "Al-Najaf": "النجف", "Al-Namaniya": "النعمانية",
  "Al-Nasiriya": "الناصرية", "Al-Qurna": "القرنة", "Al-Ramadi": "الرمادي", "Al-Rifai": "الرفاعي",
  "Al-Risafa": "الرصافة", "Al-Rumaitha": "الرميثة", "Al-Rutba": "الرطبة", "Al-Salman": "السلمان",
  "Al-Samawa": "السماوة", "Al-Shamiya": "الشامية", "Al-Shatra": "الشطرة", "Al-Shikhan": "الشيخان",
  "Al-Shirqat": "الشرقاط", "Al-Sulaymaniyah": "السليمانية", "Al-Suwaira": "السويرة", "Al-Thawra": "الثورة",
  "Al-Zibar": "الزبار", "Al-Zubair": "الزبير", "Ali Al-Gharbi": "علي الغربي", "Ana": "عنه", "Aqra": "عقرة",
  "Badra": "بدرة", "Balad": "بلد", "Baladruz": "بلدروز", "Baquba": "بعقوبة", "Beygee": "بيجي",
  "Chamchamal": "جمجمال", "Daquq": "داقوق", "Derbendikhan": "دربندخان", "Dibis": "دبس", "Dokan": "دوكان",
  "Duhok": "دهوك", "Erbil": "أربيل", "Haditha": "حديثة", "Halabcha": "حلبجة", "Heet": "هيت", "Kalar": "كلار",
  "Kerbela": "كربلاء", "Khanaqin": "خانقين", "Kifri": "كفري", "Kirkuk": "كركوك", "Koysinjaq": "كويسنجق",
  "Makhmour": "مخمور", "Panjwin": "بنجوين", "Pshdar": "بشدر", "Qalat Saleh": "قلعة صالح", "Rania": "رانية",
  "Rawanduz": "رواندز", "Samarra": "سامراء", "Shaqlawa": "شقلاوة", "Sharbazher": "شربازير",
  "Shat Al-Arab": "شط العرب", "Sinjar": "سنجار", "Sumail": "سميل", "Suq Al-Shoyokh": "سوق الشيوخ",
  "Telafar": "تلعفر", "Tikrit": "تكريت", "Tilkaef": "تلكيف", "Tooz Khurmato": "طوز خورماتو", "Zakho": "زاخو",
  "Mafraq": "المفرق", "Irbid": "إربد", "Ajloun": "عجلون", "Jarash": "جرش", "Balqa": "البلقاء",
  "Amman": "العاصمة", "Madaba": "مادبا", "Karak": "الكرك", "Tafilah": "الطفيلة", "Ma'an": "معان",
  "Aqaba": "العقبة", "Zarqa": "الزرقاء",
};
const AR_PROVINCES = {
  "Al-Anbar": "الأنبار", "Karbala": "كربلاء", "An-Najaf": "النجف", "Babil": "بابل", "Baghdad": "بغداد",
  "Al-Qadisiyah": "القادسية", "Al-Muthanna": "المثنى", "Dhi Qar": "ذي قار", "Al-Basrah": "البصرة",
  "Maysan": "ميسان", "Wasit": "واسط", "Ninawa": "نينوى", "Dohuk": "دهوك", "Salah al-Din": "صلاح الدين",
  "Diyala": "ديالى", "Kirkuk": "كركوك", "Erbil": "أربيل", "Al-Sulaimaniyah": "السليمانية",
  "Mafraq": "المفرق", "Irbid": "إربد", "Ajloun": "عجلون", "Jarash": "جرش", "Balqa": "البلقاء",
  "Amman": "العاصمة", "Madaba": "مادبا", "Karak": "الكرك", "Tafilah": "الطفيلة", "Ma'an": "معان",
  "Aqaba": "العقبة", "Zarqa": "الزرقاء",
};

const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
function ringsOf(geometry) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.map((poly) => poly[0]); // الحد الخارجي فقط — لا جزر داخلية في هذه الطبقات
}
function signedArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return a / 2;
}
function centroid(ring) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const cross = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += cross; cx += (ring[j][0] + ring[i][0]) * cross; cy += (ring[j][1] + ring[i][1]) * cross;
  }
  return a ? [cx / (3 * a), cy / (3 * a)] : ring[0];
}
function inside([px, py], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
/** تبسيط Douglas–Peucker في فضاء الإسقاط */
function simplify(points, tolerance) {
  if (points.length < 4) return points;
  const sq = tolerance * tolerance;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let maxD = 0, index = 0;
    const [x1, y1] = points[first], [x2, y2] = points[last];
    for (let i = first + 1; i < last; i++) {
      const [x, y] = points[i];
      const dx = x2 - x1, dy = y2 - y1;
      const t = dx || dy ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))) : 0;
      const ex = x - (x1 + t * dx), ey = y - (y1 + t * dy);
      const d = ex * ex + ey * ey;
      if (d > maxD) { maxD = d; index = i; }
    }
    if (maxD > sq) { keep[index] = 1; stack.push([first, index], [index, last]); }
  }
  return points.filter((_, i) => keep[i]);
}

async function main() {
  mkdirSync(join(ROOT, "src/lib/geo/generated"), { recursive: true });
  for (const [code, source] of Object.entries(SOURCES)) {
    const adm1 = await (await fetch(source.adm1.url)).json();
    const adm2 = source.adm2 ? await (await fetch(source.adm2.url)).json() : null;
    let lonMin = Infinity, lonMax = -Infinity, latMin = Infinity, latMax = -Infinity;
    for (const feature of adm1.features) for (const ring of ringsOf(feature.geometry)) for (const [lon, lat] of ring) {
      lonMin = Math.min(lonMin, lon); lonMax = Math.max(lonMax, lon);
      latMin = Math.min(latMin, lat); latMax = Math.max(latMax, lat);
    }
    const SIZE = 1000, PAD = 6;
    const spanX = (lonMax - lonMin) * (Math.PI / 180);
    const spanY = mercY(latMax) - mercY(latMin);
    const k = (SIZE - PAD * 2) / Math.max(spanX, spanY);
    const project = ([lon, lat]) => [
      PAD + (lon - lonMin) * (Math.PI / 180) * k,
      PAD + (mercY(latMax) - mercY(lat)) * k,
    ];
    const width = Math.round(spanX * k + PAD * 2), height = Math.round(spanY * k + PAD * 2);
    const tolerance = Number(process.env.GEO_TOLERANCE ?? 0.55);
    const pathOf = (feature, minArea = 1.2) => {
      const rings = ringsOf(feature.geometry)
        .map((ring) => simplify(ring.map(project), tolerance))
        .filter((ring) => ring.length >= 4 && Math.abs(signedArea(ring)) >= minArea)
        .sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)));
      if (!rings.length) return null;
      return {
        path: rings.map((ring) => "M" + ring.map(([x, y]) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`).join("L") + "Z").join(""),
        ring: rings[0],
      };
    };
    const provinces = adm1.features.map((feature) => {
      const built = pathOf(feature);
      const [cx, cy] = centroid(built.ring);
      return {
        code: feature.properties.shapeISO || feature.properties.shapeName,
        name: AR_PROVINCES[feature.properties.shapeName] ?? feature.properties.shapeName,
        nameEn: feature.properties.shapeName,
        path: built.path, ring: built.ring,
        centroid: [Math.round(cx * 10) / 10, Math.round(cy * 10) / 10],
      };
    }).sort((a, b) => a.name.localeCompare(b.name, "ar"));
    const districts = [];
    if (adm2) for (const feature of adm2.features) {
      const built = pathOf(feature, 0.8);
      if (!built) continue;
      const c = centroid(built.ring);
      const parent = provinces.find((province) => inside(c, province.ring))
        ?? [...provinces].sort((a, b) => Math.hypot(a.centroid[0] - c[0], a.centroid[1] - c[1]) - Math.hypot(b.centroid[0] - c[0], b.centroid[1] - c[1]))[0];
      districts.push({
        id: `${parent.code}-${feature.properties.shapeName.replace(/[^A-Za-z0-9]+/g, "-")}`,
        province: parent.code,
        name: AR_DISTRICTS[feature.properties.shapeName] ?? feature.properties.shapeName,
        nameEn: feature.properties.shapeName,
        path: built.path,
        centroid: [Math.round(c[0] * 10) / 10, Math.round(c[1] * 10) / 10],
      });
    }
    const lines = [
      "// مولّد آلياً بواسطة scripts/build-geo.mjs — لا يُحرَّر يدوياً.",
      `// المصدر: geoBoundaries gbOpen ${source.nameEn} ADM1 ${source.adm1.id} (${source.adm1.year}) — ${source.adm1.license}`,
      ...(adm2 ? [`//        و ADM2 ${source.adm2.id} (${source.adm2.year}) — ${source.adm2.license}`] : []),
      "// الإسقاط: Web Mercator (EPSG:3857) محجّم إلى صندوق العرض. المشروع في src/lib/geo/projection.ts.",
      `export const GEO = ${JSON.stringify({
        id: code, name: source.name, nameEn: source.nameEn, default: source.default, active: source.default,
        projection: { lonMin, latMax, k, pad: PAD },
        viewBox: { w: width, h: height },
        source: { adm1: source.adm1, adm2: source.adm2 },
        provinces: provinces.map(({ ring, ...rest }) => rest),
        districts,
      })};`,
      "",
    ];
    const target = join(ROOT, "src/lib/geo/generated", `${code.toLowerCase()}.ts`);
    writeFileSync(target, lines.join("\n"));
    console.log(`${code}: ${provinces.length} محافظة، ${districts.length} قضاء، ${width}x${height} — ${(lines.join("\n").length / 1024).toFixed(0)}KB`);
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
