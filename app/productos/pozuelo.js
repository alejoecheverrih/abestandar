/* AB Inoxidables · Estándar de modelos · Pozuelo.

   Un producto del estándar es una plantilla con medidas. A partir de esas medidas salen:
   - modelo3d(m, t): el modelo en el formato de digitalizador/FORMATO.md (cm, z arriba) para el visor.
   - piezas(m, t):   las láminas desarrolladas (en mm) para el DXF de corte.
   - simulaciones:   escenas donde se ve el producto en su espacio.
   m = medidas que elige el cliente; t = ajustes del taller (calibre, pestaña, desagüe, descuento por doblez).

   Fabricación supuesta: una sola lámina en cruz. El fondo queda al centro, las 4 paredes doblan 90° hacia
   arriba y cada pared termina en una pestaña que dobla 90° hacia afuera para apoyar o soldar en el mesón.
   Las 4 esquinas se sueldan y se pulen. */

import { CALIBRES, descuentoSugerido, fmt, mm, circulo, trasladar, bandeja } from './comun.js';

export const pozuelo = {
  id: 'pozuelo',
  nombre: 'Pozuelo',
  categoria: 'Gastronomía',
  resumen: 'Poceta en lámina de inoxidable para empotrar en mesón. Fondo, paredes y pestaña en una sola pieza.',
  grupo: 'pozuelos',
  notaMedidas: 'cm · por dentro',
  medidas: [
    { id: 'largo', nombre: 'Largo', ayuda: 'de izquierda a derecha, por dentro', min: 25, max: 120, paso: 1, def: 50 },
    { id: 'ancho', nombre: 'Ancho', ayuda: 'de adelante hacia atrás, por dentro', min: 25, max: 60, paso: 1, def: 50 },
    { id: 'profundo', nombre: 'Profundo', ayuda: 'del borde al fondo, por dentro', min: 10, max: 40, paso: 1, def: 18 },
  ],
  taller: { acero: 'AISI 304', acabado: 'satinado', calibre: 18, pestana: 3, desague: 9, descuento: null },
  ajustes: [
    { id: 'pestana', nombre: 'Pestaña', unidad: 'cm', min: 1, max: 6, paso: 0.5 },
    { id: 'desague', nombre: 'Desagüe Ø', unidad: 'cm', min: 4, max: 12, paso: 0.5 },
  ],
  titulo: (m) => `Pozuelo ${fmt(m.largo)} × ${fmt(m.ancho)} × ${fmt(m.profundo)} cm`,
  archivo: (m, t) => `pozuelo-${m.largo}x${m.ancho}x${m.profundo}-cal${t.calibre}`,

  ficha(m, t) {
    const e = CALIBRES[t.calibre] / 10;
    const ext = (v) => v + 2 * e + 2 * t.pestana;
    return [
      ['Capacidad', `${fmt(m.largo * m.ancho * m.profundo / 1000)} L`],
      ['Huella con pestaña', `${fmt(ext(m.largo))} × ${fmt(ext(m.ancho))} cm`],
      ['Hueco en el mesón', `${fmt(m.largo + 2 * e)} × ${fmt(m.ancho + 2 * e)} cm`],
      ['Material', `${t.acero} ${t.acabado} · cal. ${t.calibre} (${String(CALIBRES[t.calibre]).replace('.', ',')} mm)`],
    ];
  },

  modelo3d(m, t, { conCotas = true } = {}) {
    const e = CALIBRES[t.calibre] / 10, F = t.pestana;
    const L = m.largo, A = m.ancho, P = m.profundo;
    const W = L + 2 * e + 2 * F, D = A + 2 * e + 2 * F;
    const cx = F + e + L / 2, cy = F + e + A / 2;
    const g = 'Pozuelo';
    const piezas = [
      { id: 'fondo', grupo: g, tipo: 'placa', espesor: e,
        puntos: [[F, F, e / 2], [F + L + 2 * e, F, e / 2], [F + L + 2 * e, F + A + 2 * e, e / 2], [F, F + A + 2 * e, e / 2]],
        huecos: [circulo(cx, cy, e / 2, t.desague / 2, 40)] },
      { id: 'desague', grupo: g, tipo: 'placa', espesor: 0.3, material: 'negro', puntos: circulo(cx, cy, -1.2, t.desague / 2 - 0.4, 40) },
      { id: 'pared-frontal', grupo: g, tipo: 'caja', pos: [F, F, 0], dim: [L + 2 * e, e, P + e] },
      { id: 'pared-posterior', grupo: g, tipo: 'caja', pos: [F, F + A + e, 0], dim: [L + 2 * e, e, P + e] },
      { id: 'pared-izquierda', grupo: g, tipo: 'caja', pos: [F, F + e, 0], dim: [e, A, P + e] },
      { id: 'pared-derecha', grupo: g, tipo: 'caja', pos: [F + L + e, F + e, 0], dim: [e, A, P + e] },
      { id: 'pestana-frontal', grupo: g, tipo: 'caja', pos: [0, 0, P], dim: [W, F, e] },
      { id: 'pestana-posterior', grupo: g, tipo: 'caja', pos: [0, F + A + 2 * e, P], dim: [W, F, e] },
      { id: 'pestana-izquierda', grupo: g, tipo: 'caja', pos: [0, F, P], dim: [F, A + 2 * e, e] },
      { id: 'pestana-derecha', grupo: g, tipo: 'caja', pos: [F + L + 2 * e, F, P], dim: [F, A + 2 * e, e] },
    ];
    const cotas = conCotas ? [
      { desde: [F + e, 0, P + e], hasta: [F + e + L, 0, P + e], texto: fmt(L), desfase: [0, -6, 0] },
      { desde: [W, F + e, P + e], hasta: [W, F + e + A, P + e], texto: fmt(A), desfase: [6, 0, 0] },
      { desde: [W - F, F, e], hasta: [W - F, F, P + e], texto: fmt(P), desfase: [F + 6, -F, 0] },
    ] : [];
    return {
      nombre: `Pozuelo ${fmt(L)} × ${fmt(A)} × ${fmt(P)} cm`, proyecto: 'Estándar', unidades: 'cm',
      notas: `${t.acero} ${t.acabado}, calibre ${t.calibre}. Una lámina en cruz con pestaña de ${fmt(F)} cm.`,
      piezas, cotas, _huella: [W, D, P + e],
    };
  },

  /* Láminas desarrolladas en mm. Las medidas del cliente son por dentro. Cada doblez de 90° se
     descuenta mitad y mitad de los tramos vecinos. */
  piezas(m, t) {
    const e = CALIBRES[t.calibre], BD = t.descuento ?? descuentoSugerido(e);
    const F = t.pestana * 10, L = m.largo * 10, A = m.ancho * 10, P = m.profundo * 10;
    const b = bandeja({ ancho: L + 2 * e, alto: A + 2 * e, BD,
      alas: [{ largo: P + e, texto: 'PARED 90 ARRIBA' }, { largo: F, texto: 'PESTANA 90 AFUERA' }] });
    const [x0, y0, x1, y1] = b.centro;
    return {
      descuento: BD,
      lista: [{
        id: 'pozuelo-cruz', nombre: 'Pozuelo · lámina en cruz', cantidad: 1,
        material: `${t.acero} ${t.acabado} cal. ${t.calibre} (${mm(e)} mm)`, ...b,
        rotulo: [x0 + 10, y1 - 12, Math.max(4, Math.min(8, (x1 - x0) / 40))],
        circulos: [{ c: [(x0 + x1) / 2, (y0 + y1) / 2], r: t.desague * 5, texto: `DESAGUE D${t.desague * 10}` }],
        notas: ['Esquinas soldadas y pulidas', `Descuento por doblez: ${mm(BD)} mm por doblez de 90°`],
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
    const alto = 90, oz = alto - H, F = t.pestana;
    const x = W / 2, yBase = D - F / 2, z0 = H;                   // base de la llave: centro de la pestaña de atrás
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

