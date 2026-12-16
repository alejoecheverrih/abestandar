/* AB Inoxidables · Estándar de modelos · Pozuelo.

   Un producto del estándar es una plantilla con medidas. A partir de esas medidas salen:
   - modelo3d(m, t): el modelo en el formato de digitalizador/FORMATO.md (cm, z arriba) para el visor.
   - piezas(m, t):   las láminas desarrolladas (en mm) para el DXF de corte.
   - simulaciones:   escenas donde se ve el producto en su espacio.
   m = medidas que elige el cliente; t = ajustes del taller (calibre, pestaña, desagüe, descuento por doblez).

   Lámina de corte (regla del taller, todo sale de una sola lámina rectangular):
     largo de lámina = largo + 2 × profundo − caída      (50 + 20 + 20 − 6 = 84 cm)
     ancho de lámina = ancho + 2 × profundo − caída      (40 + 20 + 20 − 6 = 74 cm)
   En cada borde, a ambos lados de cada esquina, va una marca que deja entre marcas la medida final menos 1 cm
   (49 cm en el largo, 39 cm en el ancho): marca = (lámina − (medida − 1)) / 2 = 17,5 cm.
   Desde cada marca sale una línea hasta el punto (profundo − 0,5) × (profundo − 0,5) de la esquina (19,5 × 19,5).
   Otro ejemplo: largo 60, profundo 18 → lámina 60 + 18 + 18 − 6 = 90; centro 59; (90 − 59) / 2 = 15,5 por lado;
   las líneas van de 15,5 en cada borde al punto 17,5 × 17,5 (18 − 0,5).
   El DXF solo lleva lo que es para la lámina: contorno y desagüe (corte) y las líneas rojas de esquina.
   La caída es la inclinación del fondo para que el agua corra al desagüe del centro.
   El desagüe es igual en todos los pozuelos: Ø 8,3 cm.
   La simulación 3D usa las medidas del cliente (50 × 40 × 20); la lámina solo va al DXF y la ficha. */

import { CALIBRES, fmt, mm, circulo, trasladar } from './comun.js';

const DESAGUE = 8.3; // cm, todos los pozuelos
const HOLGURA = 1;   // cm: entre las marcas de esquina queda la medida final menos esto
const REDUCCION = 0.5; // cm: el punto donde se juntan las líneas de esquina es el profundo menos esto (19,5 de 20)

/* Lámina de corte y distancia de la marca de esquina, en cm. */
export function laminaPozuelo(m, t) {
  const largo = m.largo + 2 * m.profundo - t.caida;
  const ancho = m.ancho + 2 * m.profundo - t.caida;
  const esquina = (largo - (m.largo - HOLGURA)) / 2;
  return { largo, ancho, esquina };
}

export const pozuelo = {
  id: 'pozuelo',
  nombre: 'Pozuelo',
  categoria: 'Gastronomía',
  resumen: 'Poceta en lámina de inoxidable para empotrar en mesón. Sale de una sola lámina, con caída al desagüe del centro.',
  sinDescuento: true,
  grupo: 'pozuelos',
  notaMedidas: 'cm · por dentro',
  medidas: [
    { id: 'largo', nombre: 'Largo', ayuda: 'de izquierda a derecha, por dentro', min: 25, max: 120, paso: 1, def: 50 },
    { id: 'ancho', nombre: 'Ancho', ayuda: 'de adelante hacia atrás, por dentro', min: 25, max: 60, paso: 1, def: 40 },
    { id: 'profundo', nombre: 'Profundo', ayuda: 'del borde al fondo, por dentro', min: 10, max: 40, paso: 1, def: 20 },
  ],
  taller: { acero: 'AISI 304', acabado: 'satinado', calibre: 18, caida: 6, desague: DESAGUE, descuento: null },
  ajustes: [
    { id: 'caida', nombre: 'Caída', unidad: 'cm', min: 0, max: 12, paso: 0.5 },
  ],
  titulo: (m) => `Pozuelo ${fmt(m.largo)} × ${fmt(m.ancho)} × ${fmt(m.profundo)} cm`,
  archivo: (m, t) => `pozuelo-${m.largo}x${m.ancho}x${m.profundo}-cal${t.calibre}`,

  ficha(m, t) {
    const e = CALIBRES[t.calibre] / 10;
    const lam = laminaPozuelo(m, t);
    return [
      ['Lámina a cortar', `${fmt(lam.largo)} × ${fmt(lam.ancho)} cm`],
      ['Marca de esquina', `${fmt(lam.esquina)} cm`],
      ['Desagüe', `Ø ${fmt(DESAGUE)} cm`],
      ['Capacidad', `${fmt(m.largo * m.ancho * m.profundo / 1000)} L`],
      ['Medida por fuera', `${fmt(m.largo + 2 * e)} × ${fmt(m.ancho + 2 * e)} cm`],
      ['Hueco en el mesón', `${fmt(m.largo + 2 * e)} × ${fmt(m.ancho + 2 * e)} cm`],
      ['Material', `${t.acero} ${t.acabado} · cal. ${t.calibre} (${String(CALIBRES[t.calibre]).replace('.', ',')} mm)`],
    ];
  },

  modelo3d(m, t, { conCotas = true } = {}) {
    const e = CALIBRES[t.calibre] / 10, F = 0; // sin pestaña
    const L = m.largo, A = m.ancho, P = m.profundo;
    const W = L + 2 * e + 2 * F, D = A + 2 * e + 2 * F;
    const cx = F + e + L / 2, cy = F + e + A / 2;
    const g = 'Pozuelo';
    const piezas = [
      { id: 'fondo', grupo: g, tipo: 'placa', espesor: e,
        puntos: [[F, F, e / 2], [F + L + 2 * e, F, e / 2], [F + L + 2 * e, F + A + 2 * e, e / 2], [F, F + A + 2 * e, e / 2]],
        huecos: [circulo(cx, cy, e / 2, DESAGUE / 2, 40)] },
      { id: 'desague', grupo: g, tipo: 'placa', espesor: 0.3, material: 'negro', puntos: circulo(cx, cy, -1.2, DESAGUE / 2 - 0.4, 40) },
      { id: 'pared-frontal', grupo: g, tipo: 'caja', pos: [F, F, 0], dim: [L + 2 * e, e, P + e] },
      { id: 'pared-posterior', grupo: g, tipo: 'caja', pos: [F, F + A + e, 0], dim: [L + 2 * e, e, P + e] },
      { id: 'pared-izquierda', grupo: g, tipo: 'caja', pos: [F, F + e, 0], dim: [e, A, P + e] },
      { id: 'pared-derecha', grupo: g, tipo: 'caja', pos: [F + L + e, F + e, 0], dim: [e, A, P + e] },
    ];
    const cotas = conCotas ? [
      { desde: [F + e, 0, P + e], hasta: [F + e + L, 0, P + e], texto: fmt(L), desfase: [0, -6, 0] },
      { desde: [W, F + e, P + e], hasta: [W, F + e + A, P + e], texto: fmt(A), desfase: [6, 0, 0] },
      { desde: [W - F, F, e], hasta: [W - F, F, P + e], texto: fmt(P), desfase: [6, 0, 0] },
    ] : [];
    return {
      nombre: `Pozuelo ${fmt(L)} × ${fmt(A)} × ${fmt(P)} cm`, proyecto: 'Estándar', unidades: 'cm',
      notas: `${t.acero} ${t.acabado}, calibre ${t.calibre}. Una sola lámina, sin pestaña, con caída de ${fmt(t.caida)} cm al desagüe.`,
      piezas, cotas, _huella: [W, D, P + e],
    };
  },

  /* Lámina de corte en mm: rectángulo de (largo + 2·profundo − caída) × (ancho + 2·profundo − caída),
     con las líneas de cada esquina y el desagüe de Ø 8,3 cm al centro. */
  piezas(m, t) {
    const e = CALIBRES[t.calibre], lam = laminaPozuelo(m, t);
    const W = lam.largo * 10, H = lam.ancho * 10, k = lam.esquina * 10;
    const x0 = k, x1 = W - k, y0 = k, y1 = H - k;
    const dobleces = [];
    // dos líneas por esquina: desde la marca de 17,5 en cada borde de la lámina hasta el punto
    // 19,5 × 19,5 (profundo − 5 mm), como en el croquis del taller
    const p = (m.profundo - REDUCCION) * 10; // distancia desde la esquina de la lámina
    for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
      const sx = cx ? -1 : 1, sy = cy ? -1 : 1; // hacia el interior de la lámina
      const punta = [cx + sx * p, cy + sy * p];
      dobleces.push({ a: [cx + sx * k, cy], b: punta }, { a: [cx, cy + sy * k], b: punta });
    }
    return {
      lista: [{
        id: 'pozuelo-lamina', nombre: 'Pozuelo · lámina', cantidad: 1,
        material: `${t.acero} ${t.acabado} cal. ${t.calibre} (${mm(e)} mm)`,
        contorno: [[0, 0], [W, 0], [W, H], [0, H]], dobleces, ancho: W, alto: H,
        cotasX: [0, x0, x1, W], cotasY: [0, y0, y1, H], centro: [x0, y0, x1, y1],
        cotasX2: [[0, p], [W - p, W]], cotasY2: [[0, p], [H - p, H]], // segunda fila: solo el 19,5 desde cada esquina
        rotulo: [x0 + 10, y1 - 12, Math.max(4, Math.min(8, (x1 - x0) / 40))],
        circulos: [{ c: [W / 2, H / 2], r: DESAGUE * 5, texto: `DESAGUE D${mm(DESAGUE * 10)}`, cota: `Ø ${mm(DESAGUE * 10)}` }],
        notas: [
          `Lámina: ${fmt(m.largo)} + ${fmt(m.profundo)} + ${fmt(m.profundo)} − ${fmt(t.caida)} de caída = ${fmt(lam.largo)} cm; ${fmt(m.ancho)} + ${fmt(m.profundo)} + ${fmt(m.profundo)} − ${fmt(t.caida)} = ${fmt(lam.ancho)} cm`,
          `Marca de ${fmt(lam.esquina)} cm desde cada esquina; entre marcas quedan ${fmt(m.largo - HOLGURA)} y ${fmt(m.ancho - HOLGURA)} cm`,
          `En cada esquina, dos líneas: de la marca de ${fmt(lam.esquina)} cm en cada borde hasta el punto ${fmt(m.profundo - REDUCCION)} × ${fmt(m.profundo - REDUCCION)} cm`,
          `Desagüe Ø ${fmt(DESAGUE)} cm al centro`,
        ],
      }],
      tubos: [],
    };
  },

  simulaciones: [
    { id: 'cocina', nombre: 'Cocina', detalle: 'El pozuelo con su llave, a la altura de trabajo, dentro de la cocina', ambiente: true },
  ],

  /* La escena: solo el pozuelo y la llave del agua montada en la pestaña de atrás, sin mesón.
     El borde queda a 90 cm del piso (altura de trabajo) para que la cocina se vea a escala. */
  escena(m, t) {
    const poz = this.modelo3d(m, t, { conCotas: false });
    const [W, D, H] = poz._huella;
    const alto = 90, oz = alto - H;
    const x = W / 2, yBase = D + 3.5, z0 = H;                     // base de la llave: detrás del pozuelo, sobre el mesón
    const yBoca = Math.max(D / 2, yBase - Math.min(28, D * 0.55)); // la boca cae sobre el pozuelo
    const gl = 'Llave';
    const llave = [
      { id: 'llave-base', grupo: gl, tipo: 'tubo', diametro: 5, material: 'inox-brillante', desde: [x, yBase, z0], hasta: [x, yBase, z0 + 1.5] },
      { id: 'llave-cuerpo', grupo: gl, tipo: 'tubo', diametro: 2.6, material: 'inox-brillante', desde: [x, yBase, z0 + 1.5], hasta: [x, yBase, z0 + 30] },
      { id: 'llave-cuello', grupo: gl, tipo: 'tubo', diametro: 2.2, material: 'inox-brillante', desde: [x, yBase, z0 + 30], hasta: [x, yBoca, z0 + 27] },
      { id: 'llave-boca', grupo: gl, tipo: 'tubo', diametro: 2.2, material: 'inox-brillante', desde: [x, yBoca, z0 + 27], hasta: [x, yBoca, z0 + 22] },
      { id: 'llave-manija', grupo: gl, tipo: 'tubo', diametro: 1.2, material: 'inox-brillante', desde: [x, yBase, z0 + 10], hasta: [x + 9, yBase, z0 + 12] },
    ];
    // punto mínimo en el piso: la cocina pone el piso en lo más bajo del modelo
    const piso = { id: 'nivel-piso', grupo: gl, tipo: 'caja', pos: [x, yBase, -oz], dim: [0.01, 0.01, 0.01] };
    const piezas = [...poz.piezas, ...llave].map((p) => trasladar(p, [0, 0, oz]));
    return {
      nombre: `${poz.nombre} con llave`, proyecto: 'Estándar', unidades: 'cm', piezas: [...piezas, trasladar(piso, [0, 0, oz])],
      cotas: [{ desde: [W, 0, 0], hasta: [W, 0, alto], texto: `${alto}`, desfase: [10, 0, 0] }],
    };
  },
};

