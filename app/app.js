/* AB Inoxidables · Estándar de modelos.
   Panel superior por objetos (Mesas, Estufas, Campanas, Mesones, Pozuelos), catálogo (#/catalogo),
   ficha de producto (#/p/<id>?largo=..) y grupos sin producto todavía (#/c/<grupo>).
   La ficha controla el visor 3D, que va en un iframe en modo incrustado (visor/index.html?embed=1)
   y expone window.abVisor. */
import { CALIBRES, ACABADOS, descuentoSugerido, mm } from './productos/comun.js';
import { pozuelo } from './productos/pozuelo.js';
import { meson } from './productos/meson.js';
import { dxf, svgPieza, bajar } from './dxf.js';
import { sugerirCorte, svgCorte, SEPARACION } from './laminas.js';
import { nuevaPagina, armarPdf, canvasAJpeg } from './pdf.js';

const PRODUCTOS = [pozuelo, meson];
/* Panel superior: un grupo por tipo de objeto. Los que no tienen producto muestran "próximamente". */
const GRUPOS = [
  { id: 'mesas', nombre: 'Mesas', icono: 'mesa' },
  { id: 'estufas', nombre: 'Estufas', icono: 'estufa' },
  { id: 'campanas', nombre: 'Campanas', icono: 'campana' },
  { id: 'mesones', nombre: 'Mesones', icono: 'meson', producto: 'meson' },
  { id: 'pozuelos', nombre: 'Pozuelos', icono: 'pozuelo', producto: 'pozuelo' },
];

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- Íconos de línea (isométrico simple) ---------- */
const ICONOS = {
  pozuelo: '<path d="M20 44 60 24l40 20-40 20Z"/><path d="M32 44 60 30l28 14-28 14Z"/><path d="M32 44v14l28 14 28-14V44"/><path d="M60 58v14"/><ellipse cx="60" cy="62" rx="4" ry="2"/>',
  meson: '<path d="M16 40 60 20l44 20-44 20Z"/><path d="M16 40v6l44 20 44-20v-6"/><path d="M22 49v30M60 66v30M98 49v30"/><path d="M22 70l38 17 38-17"/>',
  mesa: '<path d="M14 42 60 22l46 20-46 20Z"/><path d="M14 42v4l46 20 46-20v-4"/><path d="M20 48v34M60 66v28M100 48v34"/>',
  estufa: '<path d="M18 40 60 20l42 20-42 20Z"/><path d="M18 40v34l42 20 42-20V40"/><path d="M60 60v34"/><ellipse cx="44" cy="40" rx="7" ry="3.5"/><ellipse cx="72" cy="34" rx="7" ry="3.5"/><path d="M30 64l18 8M30 72l18 8"/>',
  campana: '<path d="M44 14l16-8 16 8-16 8Z"/><path d="M44 14v12M76 14v12M60 22v12"/><path d="M44 26 14 50l46 22 46-22-30-24"/><path d="M14 50v6l46 22 46-22v-6"/>',
};
const icono = (k) => `<svg viewBox="0 0 120 100" aria-hidden="true">${ICONOS[k] || ''}</svg>`;

function pintarNav(activo) {
  $('#nav').innerHTML = GRUPOS.map((g) => {
    const href = g.producto ? `#/p/${g.producto}` : `#/c/${g.id}`;
    return `<a href="${href}" class="${g.id === activo ? 'on' : ''}${g.producto ? '' : ' prox'}"${g.id === activo ? ' aria-current="page"' : ''}>${esc(g.nombre)}</a>`;
  }).join('');
}

function pintarCatalogo() {
  $('#tarjetas').innerHTML = GRUPOS.map((g) => {
    const p = PRODUCTOS.find((x) => x.id === g.producto);
    return p
      ? `<a class="tarjeta" href="#/p/${p.id}">${icono(g.icono)}<span class="mono">${esc(g.nombre.toUpperCase())}</span><h3>${esc(p.nombre)}</h3><p>${esc(p.resumen)}</p><span class="cta">Configurar →</span></a>`
      : `<a class="tarjeta tarjeta--prox" href="#/c/${g.id}">${icono(g.icono)}<span class="mono">${esc(g.nombre.toUpperCase())}</span><h3>${esc(g.nombre)}</h3><p>Próximamente en el estándar.</p></a>`;
  }).join('');
}

function pintarProximo(g) {
  $('#proxIcono').innerHTML = icono(g.icono);
  $('#proxTitulo').textContent = g.nombre;
}

/* ---------- Visor incrustado ---------- */
const iframe = $('#visor');
const visorListo = new Promise((ok) => {
  const probar = () => (iframe.contentWindow?.abVisor ? ok(iframe.contentWindow.abVisor) : setTimeout(probar, 80));
  iframe.addEventListener('load', probar); probar();
});

/* ---------- Estado de la ficha ---------- */
let prod = null, med = {}, tal = {}, modo = 'producto', escena = null, bdManual = false;

const esSiNo = (m) => m.tipo === 'si-no';
const limitar = (m, v) => esSiNo(m) ? (Number(v) ? 1 : 0) : clamp(Number.isFinite(v) ? Math.round(v / m.paso) * m.paso : m.def, m.min, m.max);

function leerHash() {
  const [ruta, q] = location.hash.slice(1).split('?');
  return { partes: ruta.split('/').filter(Boolean), qs: new URLSearchParams(q || '') };
}

/* Un control por medida: número (campo + barra) o sí/no (dos opciones). */
function controlPanel(m) {
  if (esSiNo(m)) return `
    <div class="medida medida--sino" data-id="${m.id}">
      <span class="etq"><b>${esc(m.nombre)}</b><small>${esc(m.ayuda)}</small></span>
      <div class="sino" role="radiogroup" aria-label="${esc(m.nombre)}">
        <label><input type="radio" name="p-${m.id}" value="1" data-med="${m.id}"><span>Sí</span></label>
        <label><input type="radio" name="p-${m.id}" value="0" data-med="${m.id}"><span>No</span></label>
      </div>
    </div>`;
  return `
    <div class="medida" data-id="${m.id}">
      <label for="n-${m.id}"><b>${esc(m.nombre)}</b><small>${esc(m.ayuda)}</small></label>
      <div class="campo"><input id="n-${m.id}" data-med="${m.id}" type="number" inputmode="decimal" min="${m.min}" max="${m.max}" step="${m.paso}"><span>cm</span></div>
      <input type="range" data-med="${m.id}" min="${m.min}" max="${m.max}" step="${m.paso}" aria-label="${esc(m.nombre)}">
      <div class="rango mono"><span>${m.min}</span><span>${m.max}</span></div>
    </div>`;
}
function controlVisor(m) {
  if (esSiNo(m)) return `
    <div class="mv-sino" data-id="${m.id}"><span>${esc(m.nombre)}</span>
      <div class="sino sino--chico" role="radiogroup" aria-label="${esc(m.nombre)}">
        <label><input type="radio" name="v-${m.id}" value="1" data-med="${m.id}"><span>Sí</span></label>
        <label><input type="radio" name="v-${m.id}" value="0" data-med="${m.id}"><span>No</span></label>
      </div></div>`;
  return `<label data-id="${m.id}"><span>${esc(m.corto || m.nombre)}</span><input data-med="${m.id}" type="number" inputmode="decimal" min="${m.min}" max="${m.max}" step="${m.paso}" title="${esc(m.ayuda)} · de ${m.min} a ${m.max} cm"><small>cm</small></label>`;
}

function abrirFicha(p, qs) {
  prod = p;
  med = Object.fromEntries(p.medidas.map((m) => [m.id, limitar(m, Number(qs.get(m.id) ?? m.def))]));
  tal = { ...p.taller };
  if (CALIBRES[qs.get('cal')]) tal.calibre = Number(qs.get('cal'));
  if (ACABADOS[qs.get('acab')]) tal.acabado = qs.get('acab');
  $('#fCat').textContent = GRUPOS.find((g) => g.id === p.grupo)?.nombre || p.categoria;
  $('#fNombre').textContent = p.nombre;
  $('#fResumen').textContent = p.resumen;
  $('#fNota').textContent = p.notaMedidas;
  $('#medidas').innerHTML = p.medidas.map(controlPanel).join('');
  $('#medVisor').innerHTML = `<p class="mono">MEDIDAS · ${esc(p.notaMedidas.toUpperCase())}</p>` + p.medidas.map(controlVisor).join('');
  for (const inp of document.querySelectorAll('[data-med]')) {
    const m = p.medidas.find((x) => x.id === inp.dataset.med);
    if (inp.type === 'radio') inp.onchange = () => inp.checked && cambiar(m, inp.value, false, inp);
    else if (inp.type === 'range') {
      inp.oninput = () => cambiar(m, inp.value, true, inp);
      inp.onchange = () => cambiar(m, inp.value, false, inp);
    } else {
      // mientras escribe: si el número ya es válido, el 3D se ajusta sin mover la cámara
      inp.oninput = () => { const v = Number(inp.value); const ok = v >= m.min && v <= m.max; inp.classList.toggle('fuera', !ok); if (ok) cambiar(m, v, true, inp); };
      inp.onchange = () => { inp.classList.remove('fuera'); cambiar(m, limitar(m, Number(inp.value)), false); };
      inp.onkeydown = (e) => { if (e.key === 'Enter') inp.blur(); };
    }
  }
  p.medidas.forEach((m) => sincronizar(m));
  visibles();
  pintarLamina();
  pintarTaller();
  $('#escenas').innerHTML = p.simulaciones.map((s) => `<button type="button" data-s="${s.id}" title="${esc(s.detalle)}">${esc(s.nombre)}</button>`).join('');
  document.querySelectorAll('#escenas button').forEach((b) => (b.onclick = () => simular(b.dataset.s)));
  $('#dxf').hidden = true;
  $('#rDesp').value = 0; $('#rDesp').closest('.despiece').classList.remove('on');
  modoProducto(true);
}

/* Todos los controles de una medida (panel, barra, imagen) muestran el mismo valor. */
function sincronizar(m, origen) {
  for (const inp of document.querySelectorAll(`[data-med="${m.id}"]`)) {
    if (inp === origen) continue;
    if (inp.type === 'radio') inp.checked = Number(inp.value) === med[m.id];
    else inp.value = med[m.id];
  }
}
/* Medidas que dependen de otra (la altura del entrepaño solo si lleva entrepaño). */
function visibles() {
  for (const m of prod.medidas) {
    const ver = !m.visibleSi || m.visibleSi(med);
    document.querySelectorAll(`[data-id="${m.id}"]`).forEach((el) => (el.hidden = !ver));
  }
}

/* Lámina: tipo (satinada u opaca) y calibre, debajo de las medidas. */
function pintarLamina() {
  const grupo = (id, nombre, ayuda, opciones, actual) => `
    <div class="medida medida--sino">
      <span class="etq"><b>${nombre}</b><small>${ayuda}</small></span>
      <div class="sino" role="radiogroup" aria-label="${nombre}">${opciones.map(([v, t]) =>
        `<label><input type="radio" name="l-${id}" value="${v}" data-lam="${id}"${String(v) === String(actual) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>
    </div>`;
  $('#lamina').innerHTML =
    grupo('acabado', 'Tipo de lámina', 'acabado del acero', Object.entries(ACABADOS), tal.acabado) +
    grupo('calibre', 'Calibre', Object.entries(CALIBRES).sort((a, b) => b[0] - a[0]).map(([c, e]) => `${c}: ${mm(e)} mm`).join(' · '),
      Object.keys(CALIBRES).sort((a, b) => b - a).map((c) => [c, c]), tal.calibre);
  for (const inp of document.querySelectorAll('[data-lam]')) inp.onchange = () => {
    if (!inp.checked) return;
    if (inp.dataset.lam === 'calibre') { tal.calibre = Number(inp.value); if (!bdManual) sugerirDescuento(); }
    else tal.acabado = inp.value;
    refrescar(false);
  };
}

/* El 3D con el acabado elegido: la lámina opaca se ve mate; las piezas con material propio no cambian. */
const conAcabado = (mod) => tal.acabado === 'opaco'
  ? { ...mod, piezas: mod.piezas.map((p) => (p.material ? p : { ...p, material: 'inox-opaco' })) } : mod;
const modelo3d = () => conAcabado(prod.modelo3d(med, tal));
const escena3d = () => conAcabado(prod.escena(med, tal));

function pintarTaller() {
  const campos = []
    .concat((prod.ajustes || []).map((a) => `<label>${esc(a.nombre)} <span><input data-aj="${a.id}" type="number" min="${a.min}" max="${a.max}" step="${a.paso}" value="${tal[a.id]}"> ${esc(a.unidad)}</span></label>`))
    .concat(`<label${prod.sinDescuento ? ' hidden' : ''}>Descuento por doblez <span><input id="tBd" type="number" min="0" max="6" step="0.1"> mm</span></label>`);
  $('#tallerCampos').innerHTML = campos.join('');
  sugerirDescuento();
  $('#tBd').onchange = () => { bdManual = true; tal.descuento = clamp(Number($('#tBd').value) || 0, 0, 6); $('#tBd').value = tal.descuento; refrescar(false); };
  for (const inp of document.querySelectorAll('[data-aj]')) {
    const a = prod.ajustes.find((x) => x.id === inp.dataset.aj);
    inp.onchange = () => { tal[a.id] = clamp(Number(inp.value) || prod.taller[a.id], a.min, a.max); inp.value = tal[a.id]; refrescar(false); };
  }
}
function sugerirDescuento() { bdManual = false; tal.descuento = descuentoSugerido(CALIBRES[tal.calibre]); $('#tBd').value = tal.descuento; }

function cambiar(m, v, arrastrando, origen) {
  med[m.id] = limitar(m, Number(v));
  sincronizar(m, origen);
  visibles();
  refrescar(arrastrando);
}

function refrescar(arrastrando, cargar = true) {
  $('#datos').innerHTML = prod.ficha(med, tal).map(([k, v]) => `<div><dt class="mono">${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
  if (!arrastrando) history.replaceState(null, '', `#/p/${prod.id}?` + new URLSearchParams({ ...med, cal: tal.calibre, acab: tal.acabado }));
  if (!cargar) return;
  if (modo === 'simulacion') pintarEscena(arrastrando);
  else visorListo.then((v) => v.cargar(modelo3d(), { mantener: arrastrando, ambiente: false }));
  if (!$('#dxf').hidden) pintarDxf();
}

function modoProducto(encuadrar) {
  modo = 'producto'; escena = null;
  $('#barraProducto').hidden = false; $('#barraSim').hidden = true; $('#pieSim').hidden = true;
  $('#bSim').classList.remove('on');
  refrescar(false, !encuadrar);
  visorListo.then((v) => v.despiece(factorDesp()));
  if (encuadrar) visorListo.then((v) => { v.cargar(modelo3d(), { ambiente: false }); v.vista('iso'); });
}

/* ---------- Simulación de espacio ---------- */
function simular(id) {
  modo = 'simulacion'; escena = prod.simulaciones.find((s) => s.id === id) || prod.simulaciones[0];
  $('#barraProducto').hidden = true; $('#barraSim').hidden = false; $('#pieSim').hidden = false;
  document.querySelectorAll('#escenas button').forEach((b) => b.classList.toggle('on', b.dataset.s === escena.id));
  $('#bSim').classList.add('on');
  visorListo.then((v) => v.despiece(0));
  pintarEscena(false);
}
function pintarEscena(mantener) {
  const m = escena3d();
  $('#pieSim').textContent = `${escena.nombre.toUpperCase()} · ${prod.titulo(med).toUpperCase()}`;
  visorListo.then((v) => { v.cargar(m, { mantener, ambiente: escena.ambiente }); v.cotas(true); if (!mantener) { v.orto(false); v.vista('iso'); } });
}

/* ---------- DXF ---------- */
let piezasDxf = null, piezaVista = 0;
function pintarDxf() {
  piezasDxf = prod.piezas(med, tal);
  const lista = piezasDxf.lista;
  piezaVista = Math.min(piezaVista, lista.length - 1);
  const p = lista[piezaVista];
  $('#dxfTitulo').textContent = prod.titulo(med);
  $('#dxfVista').innerHTML = svgPieza(p);
  zoomDxf.montar($('#dxfVista svg'));
  $('#dxfPiezas').innerHTML = lista.map((x, i) => `<li><button type="button" data-i="${i}" class="${i === piezaVista ? 'on' : ''}"><b>${esc(x.nombre)}</b><span class="mono">${x.cantidad} × · ${Math.round(x.ancho)} × ${Math.round(x.alto)} mm</span><small>${esc(x.material)}</small></button></li>`).join('');
  document.querySelectorAll('#dxfPiezas button').forEach((b) => (b.onclick = () => { piezaVista = Number(b.dataset.i); pintarDxf(); }));
  const tubos = piezasDxf.tubos || [];
  $('#dxfTubosCaja').hidden = !tubos.length;
  $('#dxfTubos').innerHTML = tubos.map((t) => `<li><b>${t.cantidad} × ${esc(t.nombre)}</b><span>${esc(t.perfil)}${t.largo ? ` · <span class="mono">${t.largo} mm</span>` : ''}</span></li>`).join('');
  $('#dxfNotas').innerHTML = (p.notas || []).map((n) => `<li>${esc(n)}</li>`).join('');
  pintarCorte(p);
}
/* Zoom del plano: se cambia el viewBox del SVG, así los trazos conservan su grosor en pantalla.
   Rueda o pellizco: zoom donde está el puntero · arrastrar: mover · doble clic o "Ajustar": todo el plano. */
const zoomDxf = (() => {
  let svg = null, base = null, vb = null;
  const MAX = 40; // hasta 40× para ver los triángulos de las esquinas
  const pintar = () => {
    svg.setAttribute('viewBox', vb.join(' '));
    $('#dxfNivel').textContent = `${Math.round((base[2] / vb[2]) * 100)} %`;
  };
  // punto de pantalla → coordenadas del plano
  const punto = (cx, cy) => {
    const r = svg.getBoundingClientRect();
    const s = Math.max(vb[2] / r.width, vb[3] / r.height); // preserveAspectRatio: meet
    return [vb[0] + vb[2] / 2 + (cx - r.left - r.width / 2) * s, vb[1] + vb[3] / 2 + (cy - r.top - r.height / 2) * s, s];
  };
  const escalar = (k, cx, cy) => {
    const z = base[2] / (vb[2] / k);
    if (z < 1) k = vb[2] / base[2]; else if (z > MAX) k = vb[2] / (base[2] / MAX);
    const [px, py] = cx == null ? [vb[0] + vb[2] / 2, vb[1] + vb[3] / 2] : punto(cx, cy);
    vb = [px - (px - vb[0]) / k, py - (py - vb[1]) / k, vb[2] / k, vb[3] / k];
    pintar();
  };
  const ajustar = () => { vb = [...base]; pintar(); };
  const toques = new Map();
  let previo = null;
  function montar(nuevo) {
    svg = nuevo;
    base = svg.getAttribute('viewBox').split(' ').map(Number);
    ajustar();
    svg.addEventListener('wheel', (e) => { e.preventDefault(); escalar(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
    svg.addEventListener('dblclick', ajustar);
    svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture(e.pointerId); toques.set(e.pointerId, [e.clientX, e.clientY]); svg.classList.add('moviendo'); previo = null; });
    svg.addEventListener('pointermove', (e) => {
      if (!toques.has(e.pointerId)) return;
      const antes = toques.get(e.pointerId);
      toques.set(e.pointerId, [e.clientX, e.clientY]);
      if (toques.size === 1) {
        const s = punto(0, 0)[2];
        vb[0] -= (e.clientX - antes[0]) * s; vb[1] -= (e.clientY - antes[1]) * s; pintar();
      } else if (toques.size === 2) {
        const [a, b] = [...toques.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (previo) escalar(d / previo, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        previo = d;
      }
    });
    const soltar = (e) => { toques.delete(e.pointerId); previo = null; if (!toques.size) svg.classList.remove('moviendo'); };
    svg.addEventListener('pointerup', soltar);
    svg.addEventListener('pointercancel', soltar);
  }
  $('#dxfMas').onclick = () => escalar(1.5);
  $('#dxfMenos').onclick = () => escalar(1 / 1.5);
  $('#dxfAjustar').onclick = ajustar;
  return { montar };
})();
/* Sugerencia de corte: cuántas piezas caben en cada lámina comercial y cuál desperdicia menos. */
function pintarCorte(p) {
  const pct = (x) => `${Math.round(x * 100)} %`;
  const m = (x) => (x / 1000).toFixed(2).replace('.', ',');
  $('#dxfCorte').innerHTML = sugerirCorte(p).map((o) => `<li class="${o.recomendada ? 'on' : ''}">
      <div><b>${esc(o.nombre)}</b> <span class="mono">${m(o.ancho)} × ${m(o.largo)} m</span>${o.recomendada ? '<em>Recomendada</em>' : ''}</div>
      ${o.porLamina ? `${svgCorte(o)}
      <span>${o.porLamina} ${o.porLamina === 1 ? 'pieza' : 'piezas'} por lámina · aprovechamiento <b>${pct(o.aprovechamiento)}</b></span>
      <small>Para ${p.cantidad} ${p.cantidad === 1 ? 'pieza' : 'piezas'}: ${o.laminas} ${o.laminas === 1 ? 'lámina' : 'láminas'}</small>`
      : '<span>La pieza no cabe en esta lámina</span>'}
    </li>`).join('');
  $('#dxfCorteNota').textContent = `Acomodo en cuadrícula con ${SEPARACION} mm entre piezas. Es una guía: revísalo en el programa de corte.`;
}
$('#bDxf').onclick = () => { piezaVista = 0; pintarDxf(); $('#dxf').hidden = false; };
$('#dxfCerrar').onclick = () => { $('#dxf').hidden = true; };
$('#dxfBajar').onclick = () => bajar(dxf(piezasDxf.lista, piezasDxf.tubos || []), prod.archivo(med, tal) + '.dxf');
addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#dxf').hidden = true; });

/* ---------- PDF de vistas: simulación, isométrico, lado izquierdo, lado derecho y vista superior ---------- */
const cuadros = () => new Promise((ok) => { const w = iframe.contentWindow; w.requestAnimationFrame(() => w.requestAnimationFrame(ok)); });
async function foto(v, vista, orto) {
  v.orto(orto); v.vista(vista); await cuadros();
  return canvasAJpeg(v.captura({ fondo: 'claro' }), 0.88);
}
async function exportarPdf() {
  const b = $('#bPdf'), txt = b.textContent;
  b.textContent = 'Preparando PDF…'; b.disabled = true;
  try {
    const v = await visorListo;
    const cotasOn = $('#bCotas').classList.contains('on');
    v.giro(false); $('#bGiro').classList.remove('on');
    v.despiece(0);
    // 1. simulación en su espacio
    v.cargar(escena3d(), { ambiente: prod.simulaciones[0].ambiente }); v.cotas(true);
    const sim = await foto(v, 'iso', false);
    // 2. el producto solo, con cotas
    v.cargar(modelo3d(), { ambiente: false }); v.cotas(true);
    const vistas = [
      ['ISOMÉTRICO', await foto(v, 'iso', false)],
      ['LADO IZQUIERDO', await foto(v, 'izquierda', true)],
      ['LADO DERECHO', await foto(v, 'lateral', true)],
      ['VISTA SUPERIOR', await foto(v, 'planta', true)],
    ];
    v.orto(false); v.cotas(cotasOn); if (modo !== 'simulacion') v.despiece(factorDesp());
    if (modo === 'simulacion') pintarEscena(false); else { v.cargar(modelo3d(), { ambiente: false }); v.vista($('#vistas .on')?.dataset.v || 'iso'); }

    const titulo = prod.titulo(med);
    const fecha = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
    const datos = prod.ficha(med, tal);
    const NEGRO = [0.05, 0.06, 0.07], BLANCO = [1, 1, 1], GRIS = [0.6, 0.62, 0.64], AZUL = [0.12, 0.31, 0.56], TINTA = [0.07, 0.08, 0.09];
    const cabecera = (pg, n) => {
      pg.rect(0, 0, 842, 66, NEGRO);
      pg.texto(36, 26, 8.5, 'AB INOXIDABLES · ESTÁNDAR DE MODELOS', GRIS);
      pg.texto(36, 50, 18, titulo, BLANCO, true);
      pg.texto(806 - fecha.length * 4.6, 26, 8.5, fecha, GRIS);
      pg.texto(790, 50, 8.5, `${n} / 2`, GRIS);
    };
    const pie = (pg) => {
      pg.linea(36, 540, 806, 540, [0.84, 0.85, 0.86]);
      const col = 770 / datos.length;
      datos.forEach(([k, val], i) => {
        pg.texto(36 + i * col, 556, 7, k.toUpperCase(), GRIS);
        pg.texto(36 + i * col, 572, 8.5, val, TINTA, true);
      });
    };
    const p1 = nuevaPagina();
    cabecera(p1, 1);
    p1.texto(36, 92, 8.5, `FIG. 01 · SIMULACIÓN · ${prod.simulaciones[0].nombre.toUpperCase()}`, AZUL);
    p1.imagen(sim, 36, 102, 770, 424);
    pie(p1);
    const p2 = nuevaPagina();
    cabecera(p2, 2);
    vistas.forEach(([nombre, img], i) => {
      const x = 36 + (i % 2) * 391, y = 88 + Math.floor(i / 2) * 226;
      p2.texto(x, y, 8.5, `FIG. 0${i + 2} · ${nombre}`, AZUL);
      p2.imagen(img, x, y + 8, 379, 206);
    });
    pie(p2);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(armarPdf([p1, p2], titulo)); a.download = prod.archivo(med, tal) + '-vistas.pdf'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    b.textContent = 'PDF descargado';
  } catch (e) { console.error(e); b.textContent = 'No se pudo exportar'; }
  setTimeout(() => { b.textContent = txt; b.disabled = false; }, 2200);
}
$('#bPdf').onclick = exportarPdf;
window.exportarPdf = exportarPdf; // para pruebas desde la consola

/* ---------- Barra del visor ---------- */
// Despiece: 0 = armado, 100 = piezas bien separadas. No aplica en la simulación ni en el PDF.
const factorDesp = () => (Number($('#rDesp').value) / 100) * 0.9;
$('#rDesp').oninput = () => { $('#rDesp').closest('.despiece').classList.toggle('on', factorDesp() > 0); visorListo.then((v) => v.despiece(factorDesp())); };
document.querySelectorAll('#vistas button').forEach((b) => (b.onclick = () => {
  document.querySelectorAll('#vistas button').forEach((x) => x.classList.toggle('on', x === b));
  visorListo.then((v) => v.vista(b.dataset.v));
}));
$('#bCotas').onclick = (e) => { const on = e.target.classList.toggle('on'); visorListo.then((v) => v.cotas(on)); };
$('#bGiro').onclick = (e) => { const on = e.target.classList.toggle('on'); visorListo.then((v) => v.giro(on)); };
$('#bSim').onclick = () => (modo === 'simulacion' ? modoProducto(true) : simular(prod.simulaciones[0].id));
$('#bVolver').onclick = () => modoProducto(true);

/* ---------- Rutas ---------- */
function ruta() {
  const { partes, qs } = leerHash();
  if (!partes.length) { location.replace('#/p/pozuelo'); return; }
  const p = partes[0] === 'p' && PRODUCTOS.find((x) => x.id === partes[1]);
  const g = partes[0] === 'c' && GRUPOS.find((x) => x.id === partes[1]);
  if (g && g.producto) { location.replace('#/p/' + g.producto); return; }
  const pagina = p ? 'ficha' : g ? 'proximo' : 'catalogo';
  $('#catalogo').hidden = pagina !== 'catalogo'; $('#ficha').hidden = pagina !== 'ficha'; $('#proximo').hidden = pagina !== 'proximo';
  document.body.dataset.pagina = pagina;
  pintarNav(p ? p.grupo : g ? g.id : null);
  if (p) { if (prod !== p) abrirFicha(p, qs); return; }
  prod = null;
  if (g) pintarProximo(g); else pintarCatalogo();
}
addEventListener('hashchange', ruta);
ruta();
