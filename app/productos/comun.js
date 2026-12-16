/* AB Inoxidables · Estándar de modelos · Utilidades comunes a los productos. */

export const CALIBRES = { 20: 0.9, 18: 1.2, 16: 1.5 }; // calibre → espesor en mm (solo los que maneja el taller)
export const ACABADOS = { satinado: 'Satinada', opaco: 'Opaca' }; // tipo de lámina: valor → nombre en pantalla

/* Descuento por doblez a 90° (mm), con radio interior = espesor y factor K 0,44.
   Es un valor de arranque: hay que reemplazarlo por el que use la dobladora del taller. */
export function descuentoSugerido(e) {
  const R = e, K = 0.44;
  return Math.round((2 * (R + e) - (Math.PI / 2) * (R + K * e)) * 10) / 10;
}

export const fmt = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
export const mm = (x) => String(x).replace('.', ',');

export function circulo(cx, cy, z, r, n) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a), z];
  });
}

export function trasladar(p, [dx, dy, dz]) {
  const m = (q) => [q[0] + dx, q[1] + dy, q[2] + dz];
  const r = { ...p };
  if (r.pos) r.pos = m(r.pos);
  if (r.desde) { r.desde = m(r.desde); r.hasta = m(r.hasta); }
  if (r.puntos) r.puntos = r.puntos.map(m);
  if (r.huecos) r.huecos = r.huecos.map((h) => h.map(m));
  if (r.centro) r.centro = m(r.centro);
  return r;
}

/* Desarrollo de una "bandeja": un rectángulo central con alas dobladas en los 4 lados
   (pozuelo: paredes + pestaña; tapa de mesón: faldón + retorno; entrepaño: pestaña).
   Todo en mm.
   - ancho, alto: medidas EXTERIORES del rectángulo central ya doblado.
   - alas: de adentro hacia afuera, cada una { largo (exterior), texto (para la línea de doblez) }.
   - BD: descuento por doblez de 90°; se reparte mitad y mitad entre los tramos vecinos.
   - muesca: cuadro que se recorta en las 4 esquinas del centro (por ejemplo, para abrazar patas).
   Devuelve contorno, dobleces, tamaño total, posiciones para cotas y el rectángulo central. */
export function bandeja({ ancho, alto, alas, BD, muesca = 0 }) {
  const n = alas.length;
  const planas = alas.map((a, i) => a.largo - (i === n - 1 ? BD / 2 : BD));
  const d = planas.reduce((s, v) => s + v, 0);
  const cw = ancho - (n ? BD : 0), ch = alto - (n ? BD : 0);
  const x0 = d, x1 = d + cw, y0 = d, y1 = d + ch, W = x1 + d, H = y1 + d, k = muesca;
  const crudo = [
    [x0 + k, y0 - d], [x1 - k, y0 - d], [x1 - k, y0 + k], [x1, y0 + k], [x1 + d, y0 + k], [x1 + d, y1 - k],
    [x1, y1 - k], [x1 - k, y1 - k], [x1 - k, y1 + d], [x0 + k, y1 + d], [x0 + k, y1 - k], [x0, y1 - k],
    [x0 - d, y1 - k], [x0 - d, y0 + k], [x0, y0 + k], [x0 + k, y0 + k],
  ];
  const contorno = limpiar(crudo);
  // líneas de doblez: una por cada borde entre tramos, en los 4 lados
  const dobleces = [];
  let off = 0;
  planas.forEach((p, i) => {
    const texto = alas[i].texto;
    dobleces.push({ a: [x0 + k, y0 - off], b: [x1 - k, y0 - off], texto });   // abajo
    dobleces.push({ a: [x0 + k, y1 + off], b: [x1 - k, y1 + off], texto });   // arriba
    dobleces.push({ a: [x0 - off, y0 + k], b: [x0 - off, y1 - k], texto });   // izquierda
    dobleces.push({ a: [x1 + off, y0 + k], b: [x1 + off, y1 - k], texto });   // derecha
    off += p; // el borde exterior del último tramo es corte, no doblez
  });
  const pos = (c0, c1) => {
    const izq = [], der = [];
    let a = 0; for (const p of [...planas].reverse()) { izq.push(a); a += p; }
    let b = c1; for (const p of planas) { b += p; der.push(b); }
    return [...izq, c0, c1, ...der];
  };
  return { contorno, dobleces, ancho: W, alto: H, cotasX: pos(x0, x1), cotasY: pos(y0, y1), centro: [x0, y0, x1, y1] };
}

/* Quita puntos repetidos y los que quedan en medio de una recta. */
function limpiar(pts) {
  const igual = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
  let r = pts.filter((p, i) => !igual(p, pts[(i + 1) % pts.length]));
  r = r.filter((p, i) => {
    const a = r[(i - 1 + r.length) % r.length], b = r[(i + 1) % r.length];
    return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1e-6;
  });
  return r;
}
