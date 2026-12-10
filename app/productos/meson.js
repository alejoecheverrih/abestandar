/* AB Inoxidables · Estándar de modelos · Mesón.

   Medidas del cliente: largo × ancho × alto (exteriores, el alto hasta la superficie de trabajo) y si lleva
   entrepaño; si lo lleva, a qué altura del piso queda su superficie.

   Fabricación supuesta (para confirmar con el taller):
   - Tapa: una lámina con faldón de 4 cm doblado hacia abajo en los 4 lados y un retorno de 1,5 cm hacia
     adentro, para dar rigidez. Esquinas soldadas y pulidas.
   - Patas: 4 tubos cuadrados de 1 1/2" (3,8 cm) cal. 16, con nivelador de 3 cm en la base.
   - Entrepaño (opcional): lámina con pestaña de 3 cm hacia abajo en los 4 lados y muescas en las esquinas
     para abrazar las patas.
   - Sin entrepaño: travesaños de tubo cuadrado de 1" a 20 cm del piso (dos laterales y uno atrás). */
import { CALIBRES, descuentoSugerido, fmt, mm, bandeja } from './comun.js';

const PATA = 3.8, NIVEL = 3, TRAV = 2.5, ALTO_TRAV = 20;

export const meson = {
  id: 'meson',
  nombre: 'Mesón',
  categoria: 'Gastronomía',
  grupo: 'mesones',
  resumen: 'Mesa de trabajo en inoxidable: tapa con faldón, patas en tubo cuadrado y entrepaño opcional.',
  notaMedidas: 'cm · por fuera',
  medidas: [
    { id: 'largo', nombre: 'Largo', ayuda: 'de izquierda a derecha', min: 60, max: 300, paso: 1, def: 150 },
    { id: 'ancho', nombre: 'Ancho', ayuda: 'de adelante hacia atrás', min: 40, max: 90, paso: 1, def: 70 },
    { id: 'alto', nombre: 'Alto', ayuda: 'del piso a la superficie de trabajo', min: 70, max: 110, paso: 1, def: 90 },
    { id: 'entrepano', nombre: 'Entrepaño', ayuda: 'repisa inferior', tipo: 'si-no', def: 1 },
    { id: 'hEntrepano', nombre: 'Altura del entrepaño', corto: 'Entrepaño a', ayuda: 'del piso a la superficie del entrepaño', min: 10, max: 60, paso: 1, def: 20, visibleSi: (m) => !!m.entrepano },
  ],
  taller: { acero: 'AISI 304', acabado: 'satinado', calibre: 18, faldon: 4, retorno: 1.5, pestanaEntrepano: 3, descuento: null },
  ajustes: [
    { id: 'faldon', nombre: 'Faldón de la tapa', unidad: 'cm', min: 2, max: 8, paso: 0.5 },
    { id: 'retorno', nombre: 'Retorno del faldón', unidad: 'cm', min: 0, max: 3, paso: 0.5 },
    { id: 'pestanaEntrepano', nombre: 'Pestaña del entrepaño', unidad: 'cm', min: 1, max: 6, paso: 0.5 },
  ],
  titulo: (m) => `Mesón ${fmt(m.largo)} × ${fmt(m.ancho)} × ${fmt(m.alto)} cm`,
  archivo: (m, t) => `meson-${m.largo}x${m.ancho}x${m.alto}${m.entrepano ? '-entrepano' + hEnt(m) : ''}-cal${t.calibre}`,

  ficha(m, t) {
    return [
      ['Superficie de trabajo', `${fmt(m.largo)} × ${fmt(m.ancho)} cm`],
      ['Alto', `${fmt(m.alto)} cm`],
      ['Entrepaño', m.entrepano ? `Sí, a ${fmt(hEnt(m))} cm del piso` : 'No · travesaños de tubo'],
      ['Material', `${t.acero} ${t.acabado} · tapa cal. ${t.calibre} · patas tubo 1 1/2" cal. 16`],
    ];
  },

  modelo3d(m, t, { conCotas = true } = {}) {
    const e = CALIBRES[t.calibre] / 10, L = m.largo, A = m.ancho, H = m.alto;
    const F = t.faldon, R = t.retorno, c = e + R + PATA / 2; // centro de la pata desde el borde exterior
    const gT = 'Tapa', gE = 'Estructura';
    const piezas = [
      { id: 'tapa', grupo: gT, tipo: 'caja', pos: [0, 0, H - e], dim: [L, A, e] },
      { id: 'faldon-frontal', grupo: gT, tipo: 'caja', pos: [0, 0, H - F], dim: [L, e, F] },
      { id: 'faldon-posterior', grupo: gT, tipo: 'caja', pos: [0, A - e, H - F], dim: [L, e, F] },
      { id: 'faldon-izquierdo', grupo: gT, tipo: 'caja', pos: [0, e, H - F], dim: [e, A - 2 * e, F] },
      { id: 'faldon-derecho', grupo: gT, tipo: 'caja', pos: [L - e, e, H - F], dim: [e, A - 2 * e, F] },
    ];
    if (R > 0) piezas.push(
      { id: 'retorno-frontal', grupo: gT, tipo: 'caja', pos: [e, e, H - F], dim: [L - 2 * e, R, e] },
      { id: 'retorno-posterior', grupo: gT, tipo: 'caja', pos: [e, A - e - R, H - F], dim: [L - 2 * e, R, e] },
      { id: 'retorno-izquierdo', grupo: gT, tipo: 'caja', pos: [e, e + R, H - F], dim: [R, A - 2 * e - 2 * R, e] },
      { id: 'retorno-derecho', grupo: gT, tipo: 'caja', pos: [L - e - R, e + R, H - F], dim: [R, A - 2 * e - 2 * R, e] });
    const esquinas = [[c, c], [L - c, c], [c, A - c], [L - c, A - c]];
    esquinas.forEach(([x, y], i) => {
      piezas.push({ id: `pata-${i + 1}`, grupo: gE, tipo: 'tubo', perfil: 'cuadrado', diametro: PATA, desde: [x, y, NIVEL], hasta: [x, y, H - e] });
      piezas.push({ id: `nivelador-${i + 1}`, grupo: gE, tipo: 'tubo', diametro: 3, material: 'caucho', desde: [x, y, 0], hasta: [x, y, NIVEL] });
    });
    if (m.entrepano) {
      const z = hEnt(m), P = t.pestanaEntrepano, x0 = c - PATA / 2, y0 = c - PATA / 2, w = L - 2 * x0, d = A - 2 * y0;
      const gN = 'Entrepaño';
      piezas.push(
        { id: 'entrepano', grupo: gN, tipo: 'caja', pos: [x0, y0, z - e], dim: [w, d, e] },
        { id: 'entrepano-pestana-frontal', grupo: gN, tipo: 'caja', pos: [x0 + PATA, y0, z - P], dim: [w - 2 * PATA, e, P] },
        { id: 'entrepano-pestana-posterior', grupo: gN, tipo: 'caja', pos: [x0 + PATA, y0 + d - e, z - P], dim: [w - 2 * PATA, e, P] },
        { id: 'entrepano-pestana-izquierda', grupo: gN, tipo: 'caja', pos: [x0, y0 + PATA, z - P], dim: [e, d - 2 * PATA, P] },
        { id: 'entrepano-pestana-derecha', grupo: gN, tipo: 'caja', pos: [x0 + w - e, y0 + PATA, z - P], dim: [e, d - 2 * PATA, P] });
    } else {
      const z = ALTO_TRAV;
      piezas.push(
        { id: 'travesano-izquierdo', grupo: gE, tipo: 'tubo', perfil: 'cuadrado', diametro: TRAV, desde: [c, c + PATA / 2, z], hasta: [c, A - c - PATA / 2, z] },
        { id: 'travesano-derecho', grupo: gE, tipo: 'tubo', perfil: 'cuadrado', diametro: TRAV, desde: [L - c, c + PATA / 2, z], hasta: [L - c, A - c - PATA / 2, z] },
        { id: 'travesano-posterior', grupo: gE, tipo: 'tubo', perfil: 'cuadrado', diametro: TRAV, desde: [c + PATA / 2, A - c, z], hasta: [L - c - PATA / 2, A - c, z] });
    }
    piezas.push({ id: 'placa-ab', grupo: 'Marca', tipo: 'logo', centro: [L - 14, -0.3, H - F / 2], ancho: Math.min(10, (F - 0.6) * 3.1), alto: Math.min(3.2, F - 0.6), cara: 'frente' });
    const cotas = conCotas ? [
      { desde: [0, 0, H], hasta: [L, 0, H], texto: fmt(L), desfase: [0, -8, 0] },
      { desde: [L, 0, H], hasta: [L, A, H], texto: fmt(A), desfase: [8, 0, 0] },
      { desde: [L, 0, 0], hasta: [L, 0, H], texto: fmt(H), desfase: [8, -8, 0] },
      ...(m.entrepano ? [{ desde: [0, 0, 0], hasta: [0, 0, hEnt(m)], texto: fmt(hEnt(m)), desfase: [-8, -8, 0] }] : []),
    ] : [];
    return {
      nombre: this.titulo(m), proyecto: 'Estándar', unidades: 'cm',
      notas: `${t.acero} ${t.acabado}. Tapa cal. ${t.calibre} con faldón de ${fmt(F)} cm.`,
      piezas, cotas,
    };
  },

  /* Láminas desarrolladas en mm y lista de tubos. */
  piezas(m, t) {
    const e = CALIBRES[t.calibre], BD = t.descuento ?? descuentoSugerido(e);
    const L = m.largo * 10, A = m.ancho * 10, H = m.alto * 10;
    const F = t.faldon * 10, R = t.retorno * 10, PA = PATA * 10;
    const mat = `${t.acero} ${t.acabado} cal. ${t.calibre} (${mm(e)} mm)`;
    const rot = (b) => { const [x0, , x1, y1] = b.centro; return [x0 + 15, y1 - 20, Math.max(5, Math.min(12, (x1 - x0) / 60))]; };
    const alasTapa = [{ largo: F, texto: 'FALDON 90 ABAJO' }, ...(R > 0 ? [{ largo: R, texto: 'RETORNO 90 ADENTRO' }] : [])];
    const tapa = bandeja({ ancho: L, alto: A, BD, alas: alasTapa });
    const lista = [{
      id: 'tapa', nombre: 'Tapa con faldón', cantidad: 1, material: mat, ...tapa, rotulo: rot(tapa),
      notas: ['Esquinas del faldón soldadas y pulidas', `Descuento por doblez: ${mm(BD)} mm por doblez de 90°`],
    }];
    const c = (e + R + PA / 2);
    const tubos = [{ nombre: 'Pata', perfil: 'Tubo cuadrado 1 1/2" cal. 16', cantidad: 4, largo: Math.round(H - e - NIVEL * 10) }];
    if (m.entrepano) {
      const x0 = c - PA / 2, w = L - 2 * x0, d = A - 2 * x0;
      const ent = bandeja({ ancho: w, alto: d, BD, muesca: PA + 2, alas: [{ largo: t.pestanaEntrepano * 10, texto: 'PESTANA 90 ABAJO' }] });
      lista.push({
        id: 'entrepano', nombre: 'Entrepaño', cantidad: 1, material: mat, ...ent, rotulo: rot(ent),
        notas: [`Muescas de ${mm(PA + 2)} mm en las esquinas para las patas`, `Superficie a ${fmt(hEnt(m))} cm del piso`],
      });
    } else {
      tubos.push({ nombre: 'Travesaño lateral', perfil: 'Tubo cuadrado 1" cal. 16', cantidad: 2, largo: Math.round(A - 2 * c - PA) });
      tubos.push({ nombre: 'Travesaño posterior', perfil: 'Tubo cuadrado 1" cal. 16', cantidad: 1, largo: Math.round(L - 2 * c - PA) });
    }
    tubos.push({ nombre: 'Nivelador', perfil: 'Regatón roscado para tubo 1 1/2" (se compra)', cantidad: 4, largo: null });
    return { descuento: BD, lista, tubos };
  },

  simulaciones: [
    { id: 'cocina', nombre: 'Cocina', detalle: 'El mesón contra la pared, dentro de la cocina', ambiente: true },
  ],
  escena(m, t) {
    const mod = this.modelo3d(m, t, { conCotas: false });
    mod.cotas = [{ desde: [m.largo, 0, 0], hasta: [m.largo, 0, m.alto], texto: fmt(m.alto), desfase: [10, 0, 0] }];
    return mod;
  },
};

/* La altura del entrepaño no puede quedar pegada a la tapa: máximo 30 cm por debajo del alto. */
function hEnt(m) { return Math.max(10, Math.min(m.hEntrepano, m.alto - 30)); }
