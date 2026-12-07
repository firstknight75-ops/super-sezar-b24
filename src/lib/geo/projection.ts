// إسقاط Web Mercator (EPSG:3857) ثم تحجيم خطّي إلى صندوق عرض ثابت.
// نفس المعادلة المستخدمة في scripts/build-geo.mjs، فالحدود والمدن تُسقَط بالطريقة ذاتها.
export interface ProjectionSpec {
  lonMin: number;
  latMax: number;
  k: number;
  pad: number;
}

const meridian = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const degrees = Math.PI / 180;

export function projectPoint(spec: ProjectionSpec, lon: number, lat: number): [number, number] {
  return [
    spec.pad + (lon - spec.lonMin) * degrees * spec.k,
    spec.pad + (meridian(spec.latMax) - meridian(lat)) * spec.k,
  ];
}

/** حدود تقريبية بالكيلومتر — تُستخدم لتسمية مقياس الخريطة بدقة معلنة */
export const kmPerUnit = (spec: ProjectionSpec) => 6371 * degrees / spec.k;
