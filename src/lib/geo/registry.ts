// سجل البلدان والأقاليم — البيانات فقط. إضافة بلد جديد = ملف حدود مولّد + مدخل هنا،
// دون تعديل شيفرة الصفحة: الخريطة والفلاتر والجداول تقرأ من هذا السجل.
import { GEO as IQ } from "./generated/iq";
import { GEO as JO } from "./generated/jo";
import type { CityPoint, CountryGeo, GeoDistrict, GeoProvince } from "./types";

// ملفات التوليد تكتب centroid كمصفوفة JSON؛ النوع يثبّتها زوجاً [x, y].
export const COUNTRIES: CountryGeo[] = [IQ, JO] as unknown as CountryGeo[];
export const DEFAULT_COUNTRY = COUNTRIES.find((country) => country.default)?.id ?? "IQ";

export const countryGeo = (id: string): CountryGeo =>
  COUNTRIES.find((country) => country.id === id) ?? (COUNTRIES.find((country) => country.id === DEFAULT_COUNTRY) as CountryGeo);

/** البلدان المفعّلة في إعدادات الجغرافيا — الأردن مضافة ومعطّلة حتى يفعّلها المدير */
export const enabledCountries = (ids?: string[]): CountryGeo[] =>
  ids?.length ? COUNTRIES.filter((country) => ids.includes(country.id)) : COUNTRIES.filter((country) => country.active);

export const provinceOf = (country: CountryGeo, code: string): GeoProvince | undefined =>
  country.provinces.find((province) => province.code === code);

export const districtsOf = (country: CountryGeo, code?: string): GeoDistrict[] =>
  code ? country.districts.filter((district) => district.province === code) : country.districts;

export const districtOf = (country: CountryGeo, id: string): GeoDistrict | undefined =>
  country.districts.find((district) => district.id === id);

/** مواقع المدن الحقيقية (خط الطول، خط العرض) — تُسقَط بنفس إسقاط الحدود */
export const CITY_POINTS: Record<string, CityPoint> = {
  IQ: { name: "بغداد", province: "IQ-BG", lon: 44.3661, lat: 33.3152 },
  "IQ-BG": { name: "بغداد", province: "IQ-BG", lon: 44.3661, lat: 33.3152 },
  "IQ-BA": { name: "البصرة", province: "IQ-BA", lon: 47.7804, lat: 30.5085 },
  "IQ-AR": { name: "أربيل", province: "IQ-AR", lon: 44.0092, lat: 36.1911 },
  "IQ-NI": { name: "الموصل", province: "IQ-NI", lon: 43.1189, lat: 36.335 },
  "IQ-NA": { name: "النجف", province: "IQ-NA", lon: 44.3333, lat: 32.0 },
  "IQ-SU": { name: "السليمانية", province: "IQ-SU", lon: 45.4408, lat: 35.5613 },
  "IQ-KA": { name: "كربلاء", province: "IQ-KA", lon: 44.0249, lat: 32.616 },
  "IQ-KI": { name: "كركوك", province: "IQ-KI", lon: 44.3922, lat: 35.4681 },
  "IQ-DA": { name: "دهوك", province: "IQ-DA", lon: 42.9503, lat: 36.8669 },
  "IQ-AN": { name: "الرمادي", province: "IQ-AN", lon: 43.3078, lat: 33.4258 },
  "IQ-BB": { name: "الحلة", province: "IQ-BB", lon: 44.4335, lat: 32.4844 },
  "IQ-QA": { name: "الديوانية", province: "IQ-QA", lon: 44.9256, lat: 31.9928 },
  "IQ-MU": { name: "السماوة", province: "IQ-MU", lon: 45.2806, lat: 31.332 },
  "IQ-DQ": { name: "الناصرية", province: "IQ-DQ", lon: 46.2573, lat: 31.0439 },
  "IQ-MA": { name: "العمارة", province: "IQ-MA", lon: 47.1448, lat: 31.8356 },
  "IQ-WA": { name: "الكوت", province: "IQ-WA", lon: 45.8181, lat: 32.5128 },
  "IQ-DI": { name: "بعقوبة", province: "IQ-DI", lon: 44.6433, lat: 33.746 },
  "IQ-SD": { name: "تكريت", province: "IQ-SD", lon: 43.6781, lat: 34.6071 },
  // الأردن — مدنه للاختبار الجغرافي (لا بيانات تشغيلية بعد)
  JO: { name: "عمّان", province: "JO-AM", lon: 35.9106, lat: 31.9539 },
  "JO-AM": { name: "عمّان", province: "JO-AM", lon: 35.9106, lat: 31.9539 },
  "JO-IR": { name: "إربد", province: "JO-IR", lon: 35.85, lat: 32.5556 },
  "JO-AQ": { name: "العقبة", province: "JO-AQ", lon: 35.0061, lat: 29.5321 },
};

/** مدن دورة القرار → رموز المحافظات (ربط ثابت) */
export const CYCLE_CITY_TO_PROVINCE: Record<string, string> = {
  "بغداد": "IQ-BG",
  "البصرة": "IQ-BA",
  "أربيل": "IQ-AR",
  "الموصل": "IQ-NI",
  "النجف": "IQ-NA",
  "السليمانية": "IQ-SU",
};

export const provinceName = (code: string, countryId = DEFAULT_COUNTRY) =>
  provinceOf(countryGeo(countryId), code)?.name ?? code;

export function cycleCityProvince(city: string, countryId = DEFAULT_COUNTRY) {
  const alias = Object.hasOwn(CYCLE_CITY_TO_PROVINCE, city) ? CYCLE_CITY_TO_PROVINCE[city] : undefined;
  return countryGeo(countryId).provinces.find((province) =>
    province.code === alias || province.name === city || province.nameEn === city)?.code ?? "";
}
