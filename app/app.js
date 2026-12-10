/* AB Inoxidables · Estándar de modelos.
   Catálogo (#/) y ficha de producto (#/p/<id>?largo=..&ancho=..). La ficha controla el visor 3D,
   que va en un iframe en modo incrustado (../visor/index.html?embed=1) y expone window.abVisor. */
import { pozuelo, CALIBRES, descuentoSugerido, fmt } from './productos/pozuelo.js';
import { dxf, svgPieza, bajar } from './dxf.js';
import { nuevaPagina, armarPdf, canvasAJpeg } from './pdf.js';

const PRODUCTOS = [pozuelo];
const PROXIMOS = [
  { nombre: 'Mesón', categoria: 'Gastronomía', icono: 'meson' },
  { nombre: 'Estufa', categoria: 'Gastronomía', icono: 'estufa' },
  { nombre: 'Campana', categoria: 'Gastronomía', icono: 'campana' },
  { nombre: 'Pasamanos', categoria: 'Arquitectura', icono: 'pasamanos' },
];

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- Íconos de línea para las tarjetas (isométrico simple) ---------- */
const ICONOS = {
  pozuelo: '<path d="M20 44 60 24l40 20-40 20Z"/><path d="M32 44 60 30l28 14-28 14Z"/><path d="M32 44v14l28 14 28-14V44"/><path d="M60 58v14"/><ellipse cx="60" cy="62" rx="4" ry="2"/>',
  meson: '<path d="M16 40 60 20l44 20-44 20Z"/><path d="M16 40v6l44 20 44-20v-6"/><path d="M22 49v30M60 66v30M98 49v30"/><path d="M22 70l38 17 38-17"/>',
  estufa: '<path d="M18 40 60 20l42 20-42 20Z"/><path d="M18 40v34l42 20 42-20V40"/><path d="M60 60v34"/><ellipse cx="44" cy="40" rx="7" ry="3.5"/><ellipse cx="72" cy="34" rx="7" ry="3.5"/><path d="M30 64l18 8M30 72l18 8"/>',
  campana: '<path d="M44 14l16-8 16 8-16 8Z"/><path d="M44 14v12M76 14v12M60 22v12"/><path d="M44 26 14 50l46 22 46-22-30-24"/><path d="M14 50v6l46 22 46-22v-6"/>',
  pasamanos: '<path d="M14 92l92-46"/><path d="M14 92v-8l92-46v8"/><path d="M26 34l80-40" opacity=".0"/><path d="M22 52l80-40"/><path d="M28 84V49M52 72V37M76 60V25M100 48V13"/>',
};
const icono = (k) => `<svg viewBox="0 0 120 100" aria-hidden="true">${ICONOS[k] || ''}</svg>`;

function pintarCatalogo() {
  $('#tarjetas').innerHTML =
    PRODUCTOS.map((p) => `<a class="tarjeta" href="#/p/${p.id}">
      ${icono(p.id)}<span class="mono">${esc(p.categoria.toUpperCase())}</span><h3>${esc(p.nombre)}</h3>
      <p>${esc(p.resumen)}</p><span class="cta">Configurar →</span></a>`).join('') +
    PROXIMOS.map((p) => `<div class="tarjeta tarjeta--prox" aria-disabled="true">
      ${icono(p.icono)}<span class="mono">${esc(p.categoria.toUpperCase())}</span><h3>${esc(p.nombre)}</h3>
      <p>Próximamente en el estándar.</p></div>`).join('');
}

/* ---------- Visor incrustado ---------- */
const iframe = $('#visor');
const visorListo = new Promise((ok) => {
  const probar = () => (iframe.contentWindow?.abVisor ? ok(iframe.contentWindow.abVisor) : setTimeout(probar, 80));
  iframe.addEventListener('load', probar); probar();
});

/* ---------- Estado de la ficha ---------- */
let prod = null, med = {}, tal = {}, modo = 'producto', escena = null;

function leerHash() {
  const [ruta, q] = location.hash.slice(1).split('?');
  return { partes: ruta.split('/').filter(Boolean), qs: new URLSearchParams(q || '') };
}

function abrirFicha(p, qs) {
  prod = p;
  med = Object.fromEntries(p.medidas.map((m) => [m.id, limitar(m, Number(qs.get(m.id) ?? m.def))]));
  tal = { ...p.taller };
  if (CALIBRES[qs.get('cal')]) tal.calibre = Number(qs.get('cal'));
  $('#fCat').textContent = p.categoria;
  $('#fNombre').textContent = p.nombre;
  $('#fResumen').textContent = p.resumen;
  $('#medidas').innerHTML = p.medidas.map((m) => `
    <div class="medida" data-id="${m.id}">
      <label for="n-${m.id}"><b>${esc(m.nombre)}</b><small>${esc(m.ayuda)}</small></label>
      <div class="campo"><input id="n-${m.id}" type="number" inputmode="decimal" min="${m.min}" max="${m.max}" step="${m.paso}" value="${med[m.id]}"><span>cm</span></div>
      <input type="range" min="${m.min}" max="${m.max}" step="${m.paso}" value="${med[m.id]}" aria-label="${esc(m.nombre)}">
      <div class="rango mono"><span>${m.min}</span><span>${m.max}</span></div>
    </div>`).join('');
  // Las mismas medidas, sobre la imagen 3D: se escriben y el modelo cambia mientras escribes
  $('#medVisor').innerHTML = `<p class="mono">MEDIDAS · CM POR DENTRO</p>` + p.medidas.map((m) => `
    <label><span>${esc(m.nombre)}</span><input data-med="${m.id}" type="number" inputmode="decimal" min="${m.min}" max="${m.max}" step="${m.paso}" value="${med[m.id]}" title="${esc(m.ayuda)} · de ${m.min} a ${m.max} cm"><small>cm</small></label>`).join('');
  for (const el of document.querySelectorAll('.medida')) {
    el.querySelector('[type=number]').dataset.med = el.dataset.id;
    el.querySelector('[type=range]').dataset.med = el.dataset.id;
  }
  for (const inp of document.querySelectorAll('[data-med]')) {
    const m = p.medidas.find((x) => x.id === inp.dataset.med);
    if (inp.type === 'range') {
      inp.oninput = () => cambiar(m, inp.value, true, inp);
      inp.onchange = () => cambiar(m, inp.value, false, inp);
    } else {
      // mientras escribe: si el número ya es válido, el 3D se ajusta sin mover la cámara
      inp.oninput = () => { const v = Number(inp.value); inp.classList.toggle('fuera', !(v >= m.min && v <= m.max)); if (v >= m.min && v <= m.max) cambiar(m, v, true, inp); };
      inp.onchange = () => { inp.classList.remove('fuera'); cambiar(m, limitar(m, Number(inp.value)), false); };
      inp.onkeydown = (e) => { if (e.key === 'Enter') inp.blur(); };
    }
  }
  // ajustes del taller
  $('#tCal').innerHTML = Object.entries(CALIBRES).map(([c, e]) => `<option value="${c}">Cal. ${c} · ${String(e).replace('.', ',')} mm</option>`).join('');
  $('#tCal').value = tal.calibre;
  $('#tPes').value = tal.pestana; $('#tDes').value = tal.desague;
  sugerirDescuento();
  $('#tCal').onchange = () => { tal.calibre = Number($('#tCal').value); if (!bdManual) sugerirDescuento(); refrescar(false); };
  $('#tPes').onchange = () => { tal.pestana = clamp(Number($('#tPes').value) || 3, 1, 6); $('#tPes').value = tal.pestana; refrescar(false); };
  $('#tDes').onchange = () => { tal.desague = clamp(Number($('#tDes').value) || 9, 4, 12); $('#tDes').value = tal.desague; refrescar(false); };
  $('#tBd').onchange = () => { bdManual = true; tal.descuento = clamp(Number($('#tBd').value) || 0, 0, 6); refrescar(false); };
  $('#escenas').innerHTML = p.simulaciones.map((s) => `<button type="button" data-s="${s.id}" title="${esc(s.detalle)}">${esc(s.nombre)}</button>`).join('');
  document.querySelectorAll('#escenas button').forEach((b) => (b.onclick = () => simular(b.dataset.s)));
  modoProducto(true);
}

let bdManual = false;
function sugerirDescuento() { bdManual = false; tal.descuento = descuentoSugerido(CALIBRES[tal.calibre]); $('#tBd').value = tal.descuento; }

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const limitar = (m, v) => clamp(Number.isFinite(v) ? Math.round(v / m.paso) * m.paso : m.def, m.min, m.max);

function cambiar(m, v, arrastrando, origen) {
  med[m.id] = Number(v);
  // todos los campos de esa medida (panel, barra y los de la imagen) muestran el mismo valor
  for (const inp of document.querySelectorAll(`[data-med="${m.id}"]`)) if (inp !== origen) inp.value = med[m.id];
  refrescar(arrastrando);
}

function refrescar(arrastrando, cargar = true) {
  $('#datos').innerHTML = prod.ficha(med, tal).map(([k, v]) => `<div><dt class="mono">${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
  if (!arrastrando) history.replaceState(null, '', `#/p/${prod.id}?` + new URLSearchParams({ ...med, cal: tal.calibre }));
  if (!cargar) return;
  if (modo === 'simulacion') pintarEscena(arrastrando);
  else visorListo.then((v) => v.cargar(prod.modelo3d(med, tal), { mantener: arrastrando, ambiente: false }));
  if (!$('#dxf').hidden) pintarDxf();
}

function modoProducto(encuadrar) {
  modo = 'producto'; escena = null;
  $('#barraProducto').hidden = false; $('#barraSim').hidden = true; $('#pieSim').hidden = true;
  $('#bSim').classList.remove('on');
  refrescar(false, !encuadrar);
  if (encuadrar) visorListo.then((v) => { v.cargar(prod.modelo3d(med, tal), { ambiente: false }); v.vista('iso'); });
}

/* ---------- Simulación de espacio ---------- */
function simular(id) {
  modo = 'simulacion'; escena = prod.simulaciones.find((s) => s.id === id) || prod.simulaciones[0];
  $('#barraProducto').hidden = true; $('#barraSim').hidden = false; $('#pieSim').hidden = false;
  document.querySelectorAll('#escenas button').forEach((b) => b.classList.toggle('on', b.dataset.s === escena.id));
  $('#bSim').classList.add('on');
  pintarEscena(false);
}
function pintarEscena(mantener) {
  const m = prod.escena(med, tal);
  $('#pieSim').textContent = `${escena.nombre.toUpperCase()} · ${m.nombre.toUpperCase()}`;
  visorListo.then((v) => { v.cargar(m, { mantener, ambiente: escena.ambiente }); v.cotas(true); });
}

/* ---------- DXF ---------- */
let piezasDxf = null;
function pintarDxf() {
  piezasDxf = prod.piezas(med, tal);
  const p = piezasDxf.lista[0];
  $('#dxfTitulo').textContent = `${prod.nombre} ${fmt(med.largo)} × ${fmt(med.ancho)} × ${fmt(med.profundo)} cm`;
  $('#dxfVista').innerHTML = svgPieza(p);
  $('#dxfPiezas').innerHTML = piezasDxf.lista.map((x) => `<li><b>${esc(x.nombre)}</b><span class="mono">${x.cantidad} × · ${Math.round(x.ancho)} × ${Math.round(x.alto)} mm</span><small>${esc(x.material)}</small></li>`).join('');
  $('#dxfNotas').innerHTML = p.notas.map((n) => `<li>${esc(n)}</li>`).join('');
}
$('#bDxf').onclick = () => { pintarDxf(); $('#dxf').hidden = false; };
$('#dxfCerrar').onclick = () => { $('#dxf').hidden = true; };
$('#dxfBajar').onclick = () => {
  const nombre = `${prod.id}-${med.largo}x${med.ancho}x${med.profundo}-cal${tal.calibre}.dxf`;
  bajar(dxf(piezasDxf.lista), nombre);
};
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
    // 1. simulación en la cocina
    v.cargar(prod.escena(med, tal), { ambiente: prod.simulaciones[0].ambiente }); v.cotas(true);
    const sim = await foto(v, 'iso', false);
    // 2. el producto solo, con cotas
    v.cargar(prod.modelo3d(med, tal), { ambiente: false }); v.cotas(true);
    const vistas = [
      ['ISOMÉTRICO', await foto(v, 'iso', false)],
      ['LADO IZQUIERDO', await foto(v, 'izquierda', true)],
      ['LADO DERECHO', await foto(v, 'lateral', true)],
      ['VISTA SUPERIOR', await foto(v, 'planta', true)],
    ];
    v.orto(false); v.cotas(cotasOn);
    if (modo === 'simulacion') pintarEscena(false); else { v.cargar(prod.modelo3d(med, tal), { ambiente: false }); v.vista($('#vistas .on')?.dataset.v || 'iso'); }

    const titulo = `${prod.nombre} ${fmt(med.largo)} × ${fmt(med.ancho)} × ${fmt(med.profundo)} cm`;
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
        pg.texto(36 + i * col, 572, 9, val, TINTA, true);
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
    const nombre = `${prod.id}-${med.largo}x${med.ancho}x${med.profundo}-vistas.pdf`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(armarPdf([p1, p2], titulo)); a.download = nombre; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    b.textContent = 'PDF descargado';
  } catch (e) { console.error(e); b.textContent = 'No se pudo exportar'; }
  setTimeout(() => { b.textContent = txt; b.disabled = false; }, 2200);
}
$('#bPdf').onclick = exportarPdf;
window.exportarPdf = exportarPdf; // para pruebas desde la consola

/* ---------- Barra del visor ---------- */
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
  if (!partes.length && PRODUCTOS.length === 1) { location.replace('#/p/' + PRODUCTOS[0].id); return; } // por ahora solo el pozuelo
  const p = partes[0] === 'p' && PRODUCTOS.find((x) => x.id === partes[1]);
  $('#catalogo').hidden = !!p; $('#ficha').hidden = !p;
  $('#dxf').hidden = true;
  document.body.dataset.pagina = p ? 'ficha' : 'catalogo';
  if (p) { if (prod !== p) abrirFicha(p, qs); }
  else { prod = null; pintarCatalogo(); }
}
addEventListener('hashchange', ruta);
ruta();
