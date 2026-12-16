/* AB Inoxidables · Estándar de modelos · Sugerencia de corte.

   Las láminas que se compran (en mm, largo × ancho):
     4 × 8 pies  → 2440 × 1220
     5 × 10 pies → 3050 × 1520
   Para cada pieza se busca cuántas caben en cada lámina: un bloque de piezas en una orientación y,
   en el sobrante (a la derecha o abajo), las que quepan giradas. Entre piezas se deja SEPARACION. */

export const LAMINAS = [
  { id: '4x8', nombre: '4 × 8 pies', largo: 2440, ancho: 1220 },
  { id: '5x10', nombre: '5 × 10 pies', largo: 3050, ancho: 1520 },
];
export const SEPARACION = 3; // mm entre piezas (corte)

const cuantas = (total, pieza) => (pieza > total ? 0 : Math.floor((total + SEPARACION) / (pieza + SEPARACION)));

/* Acomodo de piezas w × h en una lámina L × A. Devuelve los rectángulos [x, y, w, h]. */
function acomodar(L, A, w, h) {
  let mejor = [];
  for (const [pw, ph] of [[w, h], [h, w]]) {
    const cols = cuantas(L, pw), filas = cuantas(A, ph);
    const bloque = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < filas; j++) bloque.push([i * (pw + SEPARACION), j * (ph + SEPARACION), pw, ph]);
    // sobrante a la derecha o abajo, con la pieza girada; se usa el que más dé
    const x0 = cols * (pw + SEPARACION), y0 = filas * (ph + SEPARACION);
    const der = [], abajo = [];
    for (let i = 0; i < cuantas(L - x0, ph); i++) for (let j = 0; j < cuantas(A, pw); j++) der.push([x0 + i * (ph + SEPARACION), j * (pw + SEPARACION), ph, pw]);
    for (let i = 0; i < cuantas(L, ph); i++) for (let j = 0; j < cuantas(A - y0, pw); j++) abajo.push([i * (ph + SEPARACION), y0 + j * (pw + SEPARACION), ph, pw]);
    const total = bloque.concat(der.length >= abajo.length ? der : abajo);
    if (total.length > mejor.length) mejor = total;
  }
  return mejor;
}

/* Para una pieza (ancho × alto en mm) y la cantidad que pide el producto: cada lámina con cuántas caben,
   el aprovechamiento y cuántas láminas hacen falta. La recomendada es la que menos desperdicia. */
export function sugerirCorte(pieza) {
  const area = pieza.ancho * pieza.alto;
  const opciones = LAMINAS.map((l) => {
    const piezas = acomodar(l.largo, l.ancho, pieza.ancho, pieza.alto);
    const n = piezas.length;
    return {
      ...l, piezas, porLamina: n,
      aprovechamiento: n ? (n * area) / (l.largo * l.ancho) : 0,
      laminas: n ? Math.ceil(pieza.cantidad / n) : 0,
    };
  });
  const validas = opciones.filter((o) => o.porLamina);
  const mejor = validas.sort((a, b) => b.aprovechamiento - a.aprovechamiento)[0];
  for (const o of opciones) o.recomendada = o === mejor;
  return opciones;
}

/* Dibujo pequeño de la lámina con las piezas acomodadas. */
export function svgCorte(o) {
  const r = o.piezas.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('');
  return `<svg viewBox="-20 -20 ${o.largo + 40} ${o.ancho + 40}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Acomodo en lámina de ${o.nombre}">
    <rect class="lam" x="0" y="0" width="${o.largo}" height="${o.ancho}"/>${r}</svg>`;
}
