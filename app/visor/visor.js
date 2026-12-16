/* AB Inoxidables · Estándar de modelos · Visor 3D.
   En esta app el visor solo se usa incrustado en la ficha (?embed=1); abierto solo, vuelve al inicio. */
if (!new URLSearchParams(location.search).has('embed')) location.replace('../');
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { crearAmbiente } from 'ambiente';

const $ = (s) => document.querySelector(s);
const main = $('#main'), vistaEl = $('#vista'), canvas = $('#c');

/* ---------- Escena ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const labels = new CSS2DRenderer({ element: $('#labels') });

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0e10);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
scene.add(sun, new THREE.HemisphereLight(0xdde6ee, 0x20262b, 0.5));

const persp = new THREE.PerspectiveCamera(35, 1, 0.01, 200);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 200);
let camera = persp;
const controls = new OrbitControls(persp, canvas);
controls.enableDamping = true;

/* Raíz: el JSON es z-arriba y en cm; three/glTF es y-arriba y en metros. */
const root = new THREE.Group();
root.rotation.x = -Math.PI / 2;
root.scale.setScalar(0.01);
scene.add(root);
const piezasG = new THREE.Group(); piezasG.name = 'modelo';
const cotasG = new THREE.Group();
root.add(piezasG, cotasG);

const grid = new THREE.GridHelper(20, 200, 0x3a4248, 0x1d2328);
scene.add(grid);
const sombra = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.35 }));
sombra.rotation.x = -Math.PI / 2; sombra.receiveShadow = true;
scene.add(sombra);

/* ---------- Materiales ---------- */
const MAT = {
  'inox': () => new THREE.MeshStandardMaterial({ color: 0xc9d0d5, metalness: 0.9, roughness: 0.32 }),
  'inox-opaco': () => new THREE.MeshStandardMaterial({ color: 0xb4babe, metalness: 0.6, roughness: 0.62 }),
  'inox-brillante': () => new THREE.MeshStandardMaterial({ color: 0xe4e8eb, metalness: 1, roughness: 0.08 }),
  'negro': () => new THREE.MeshStandardMaterial({ color: 0x1a1d20, metalness: 0.3, roughness: 0.55 }),
  'vidrio': () => new THREE.MeshPhysicalMaterial({ color: 0xbfe3e0, metalness: 0, roughness: 0.05, transmission: 0.9, transparent: true, opacity: 0.35, thickness: 1, depthWrite: false }),
  'madera': () => new THREE.MeshStandardMaterial({ color: 0x9a6b43, roughness: 0.7 }),
  'concreto': () => new THREE.MeshStandardMaterial({ color: 0x8b8f91, roughness: 0.95 }),
  'muro': () => new THREE.MeshStandardMaterial({ color: 0xd6d3cc, roughness: 1 }),
  'caucho': () => new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.9 }),
};
const matCache = {};
function material(nombre) {
  const k = MAT[nombre] ? nombre : 'inox';
  return matCache[k] || (matCache[k] = MAT[k]());
}

/* ---------- Geometría a partir del JSON ---------- */
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

function geoCaja(p) {
  const [w, d, h] = p.dim;
  const g = new THREE.BoxGeometry(w, d, h);
  const m = new THREE.Mesh(g);
  m.position.set(p.pos[0] + w / 2, p.pos[1] + d / 2, p.pos[2] + h / 2);
  if (p.rotZ) m.rotation.z = THREE.MathUtils.degToRad(p.rotZ);
  return m;
}

function geoTubo(p) {
  const a = V(p.desde), b = V(p.hasta);
  const dir = b.clone().sub(a), L = dir.length();
  const dm = p.diametro || 3.8;
  const g = p.perfil === 'cuadrado' ? new THREE.BoxGeometry(dm, L, dm) : new THREE.CylinderGeometry(dm / 2, dm / 2, L, 24);
  const m = new THREE.Mesh(g);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

function geoPlaca(p) {
  const pts = p.puntos.map(V);
  const n = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) {           // normal de Newell
    const c = pts[i], d = pts[(i + 1) % pts.length];
    n.x += (c.y - d.y) * (c.z + d.z); n.y += (c.z - d.z) * (c.x + d.x); n.z += (c.x - d.x) * (c.y + d.y);
  }
  n.normalize();
  const u = pts[1].clone().sub(pts[0]).normalize();
  const v = new THREE.Vector3().crossVectors(n, u);
  const a2 = (q) => { const r = q.clone().sub(pts[0]); return new THREE.Vector2(r.dot(u), r.dot(v)); };
  const shape = new THREE.Shape(pts.map(a2));
  for (const h of p.huecos || []) shape.holes.push(new THREE.Path(h.map(V).map(a2)));
  const esp = p.espesor || 0.15;
  const g = new THREE.ExtrudeGeometry(shape, { depth: esp, bevelEnabled: false });
  g.translate(0, 0, -esp / 2);
  const m = new THREE.Mesh(g);
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, n));
  m.position.copy(pts[0]);
  return m;
}

/* logo: placa de marca AB Inoxidables. Cuerpo de inox pulido de 0,3 cm y, al frente,
   una cara con la marca (fondo grafito, "/B" en metal y "INOXIDABLES" en blanco).
   centro = centro de la placa; cara = hacia dónde mira (frente, atras, izq, der). */
const cargarImg = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const marcaLista = Promise.all([cargarImg('marca/marca-metal.png'), cargarImg('marca/palabra-blanca.png')]);
let texMarca = null;
function texturaMarca() {
  if (texMarca) return texMarca;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 330;
  texMarca = new THREE.CanvasTexture(c);
  texMarca.colorSpace = THREE.SRGBColorSpace;
  texMarca.anisotropy = 8;
  marcaLista.then(([marca, palabra]) => {
    const g = c.getContext('2d'), W = c.width, H = c.height, r = 34;
    const fondo = g.createLinearGradient(0, 0, 0, H);
    fondo.addColorStop(0, '#232a30'); fondo.addColorStop(1, '#0e1215');
    g.fillStyle = fondo; g.beginPath(); g.roundRect(0, 0, W, H, r); g.fill();
    g.strokeStyle = 'rgba(217,222,226,.55)'; g.lineWidth = 6; g.beginPath(); g.roundRect(12, 12, W - 24, H - 24, r - 10); g.stroke();
    if (marca) { const h = H * 0.62, w = h * marca.width / marca.height; g.drawImage(marca, 70, (H - h) / 2, w, h); }
    if (palabra) { const w = W * 0.56, h = w * palabra.height / palabra.width; g.drawImage(palabra, W - w - 70, (H - h) / 2, w, h); }
    // tornillos en las esquinas
    for (const [x, y] of [[40, 40], [W - 40, 40], [40, H - 40], [W - 40, H - 40]]) {
      const t = g.createRadialGradient(x - 3, y - 3, 1, x, y, 11); t.addColorStop(0, '#f3f5f6'); t.addColorStop(1, '#6b757d');
      g.fillStyle = t; g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fill();
    }
    texMarca.needsUpdate = true;
  });
  return texMarca;
}
const GIRO_CARA = { frente: 0, der: Math.PI / 2, atras: Math.PI, izq: -Math.PI / 2 };
function geoLogo(p) {
  const w = p.ancho || 14, h = p.alto || 4.5, e = 0.3;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, e, h));
  m.position.set(...p.centro);
  m.rotation.z = GIRO_CARA[p.cara || 'frente'] || 0;
  const cara = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: texturaMarca(), metalness: 0.35, roughness: 0.35 }));
  cara.rotation.x = Math.PI / 2;      // la normal del plano pasa de +z a -y (mira al frente)
  cara.position.y = -e / 2 - 0.01;
  cara.name = (p.id || 'logo') + '-cara';
  m.add(cara);
  return m;
}

const GEO = { caja: geoCaja, tubo: geoTubo, placa: geoPlaca, logo: geoLogo };

/* perfil: sección doblada (puntos 2D) en un plano, extruida "largo" cm. Se convierte en una placa por tramo. */
const MAPA = {
  xz: (o, u, v, w) => [o[0] + u, o[1] + w, o[2] + v],
  yz: (o, u, v, w) => [o[0] + w, o[1] + u, o[2] + v],
  xy: (o, u, v, w) => [o[0] + u, o[1] + v, o[2] + w],
};
function perfilAPlacas(p) {
  const f = MAPA[p.plano || 'xz'], o = p.origen || [0, 0, 0], L = p.largo, s = p.puntos2d, out = [];
  for (let i = 0; i < s.length - 1; i++) {
    const [a, b] = [s[i], s[i + 1]];
    out.push({ ...p, tipo: 'placa', _de: p.id, puntos: [f(o, a[0], a[1], 0), f(o, b[0], b[1], 0), f(o, b[0], b[1], L), f(o, a[0], a[1], L)] });
  }
  return out;
}

function expandir(piezas) {
  return expandirRep(piezas).flatMap((p) => (p.tipo === 'perfil' ? perfilAPlacas(p) : [p])).map(conPatron);
}

/* patronHuecos: un hueco que se repite n veces con un paso (ranuras, rejillas). Se convierte en huecos normales. */
function conPatron(p) {
  if (!p.patronHuecos) return p;
  const extra = p.patronHuecos.flatMap((pt) => Array.from({ length: pt.n }, (_, i) =>
    pt.hueco.map((q) => [q[0] + pt.paso[0] * i, q[1] + pt.paso[1] * i, q[2] + pt.paso[2] * i])));
  const c = { ...p, huecos: [...(p.huecos || []), ...extra] };
  delete c.patronHuecos;
  return c;
}

function expandirRep(piezas) {
  const out = [];
  for (const p of piezas) {
    const r = p.repetir;
    if (!r || !(r.n > 1)) { out.push(p); continue; }
    for (let i = 0; i < r.n; i++) {
      const s = r.paso.map((x) => x * i);
      const add = (q) => [q[0] + s[0], q[1] + s[1], q[2] + s[2]];
      const c = { ...p, id: `${p.id || p.tipo}-${i + 1}` };
      delete c.repetir;
      if (c.pos) c.pos = add(c.pos);
      if (c.desde) { c.desde = add(c.desde); c.hasta = add(c.hasta); }
      if (c.puntos) c.puntos = c.puntos.map(add);
      if (c.huecos) c.huecos = c.huecos.map((h) => h.map(add));
      if (c.patronHuecos) c.patronHuecos = c.patronHuecos.map((pt) => ({ ...pt, hueco: pt.hueco.map(add) }));
      if (c.origen) c.origen = add(c.origen);
      out.push(c);
    }
  }
  return out;
}

function medidas(p) {
  if (p.tipo === 'caja') return p.dim.map((x) => fmt(x) + ' cm').join(' × ');
  if (p.tipo === 'tubo') return `L ${fmt(V(p.desde).distanceTo(V(p.hasta)))} cm · Ø ${fmt(p.diametro || 3.8)} cm`;
  if (p._de) { const s = p.puntos2d; let d = 0; for (let i = 1; i < s.length; i++) d += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); return `perfil · desarrollo ${fmt(d)} cm × largo ${fmt(p.largo)} cm`; }
  if (p.tipo === 'logo') return `placa de marca · ${fmt(p.ancho || 14)} cm × ${fmt(p.alto || 4.5)} cm`;
  if (p.tipo === 'placa') return `${p.puntos.length} vértices${p.huecos ? ` · ${p.huecos.length} huecos` : ''} · e ${fmt(p.espesor || 0.15)} cm`;
  return '';
}
/* Todas las medidas son en centímetros: la cota siempre lleva "cm" (12,5 → 12,5 cm; "85 (supuesto)" → "85 cm (supuesto)"). */
const conCm = (t) => { t = String(t); return /cm/i.test(t) ? t : /^[\d.,]+/.test(t) ? t.replace(/^([\d.,]+)/, '$1 cm') : t + ' cm'; };
const fmt = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');

/* ---------- Carga ---------- */
let modelo = null, baseURL = '', urlActual = '', meshes = [];

function limpiar() {
  for (const g of [piezasG, cotasG]) {
    g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.element) o.element.remove(); });
    g.clear();
  }
  meshes = [];
}

function construir(m) {
  limpiar();
  modelo = m;
  const lista = $('#piezas'); lista.innerHTML = '';
  let grupoAnt = null, errores = [];
  expandir(m.piezas || []).forEach((p, i) => {
    const f = GEO[p.tipo];
    if (!f) { errores.push(`Pieza ${p.id || i}: tipo "${p.tipo}" desconocido`); return; }
    let mesh;
    try { mesh = f(p); } catch (e) { errores.push(`Pieza ${p.id || i}: ${e.message}`); return; }
    if (p.tipo === 'logo' && !p.material) p = { ...p, material: 'inox-brillante' };
    mesh.material = material(p.material);
    mesh.castShadow = mesh.receiveShadow = p.material !== 'vidrio';
    mesh.name = p.id || `${p.tipo}-${i}`;
    mesh.userData.p = p;
    piezasG.add(mesh); meshes.push(mesh);
    // Los tramos de un mismo perfil comparten una sola fila en la lista
    const prev = meshes[meshes.length - 2];
    if (p._de && prev && prev.userData.p._de === p._de) { mesh.name = p._de; mesh.userData.li = prev.userData.li; return; }
    if (p._de) mesh.name = p._de;
    if (p.grupo && p.grupo !== grupoAnt) {
      const g = document.createElement('li'), nombre = p.grupo;
      g.className = 'grp'; g.title = 'Mostrar u ocultar el grupo';
      g.innerHTML = `<span>${esc(nombre)}</span><span>👁</span>`;
      g.onclick = () => {
        const vis = g.classList.toggle('oculto');
        g.lastChild.textContent = vis ? '—' : '👁';
        meshes.forEach((x) => { if (x.userData.p.grupo === nombre) x.visible = !vis; });
      };
      lista.append(g); grupoAnt = p.grupo;
    }
    const li = document.createElement('li');
    li.innerHTML = `<span>${mesh.name}</span><span class="mono">${p.material || 'inox'}</span>`;
    li.onclick = () => seleccionar(mesh);
    li.ondblclick = () => { seleccionar(mesh); enfocar(mesh); };
    li.title = 'Clic: ver medidas · doble clic: acercar';
    mesh.userData.li = li;
    lista.append(li);
  });

  for (const c of m.cotas || []) {
    const off = c.desfase || [0, 0, 0];
    const a = V(c.desde).add(V(off)), b = V(c.hasta).add(V(off));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(c.desde), a, b, V(c.hasta)]),
      new THREE.LineBasicMaterial({ color: 0x5b8cff, transparent: true, opacity: 0.8 }));
    const el = document.createElement('div'); el.className = 'cota';
    el.textContent = conCm(c.texto ?? fmt(V(c.desde).distanceTo(V(c.hasta))));
    const lbl = new CSS2DObject(el); lbl.position.copy(a).add(b).multiplyScalar(0.5);
    cotasG.add(line, lbl);
  }

  // Info del modelo
  scene.updateMatrixWorld(true);
  const caja = cajaPropia();
  const t = caja.getSize(new THREE.Vector3()).multiplyScalar(100);
  const sup = (m.supuestos || []).map((s) => `<li>${esc(s)}</li>`).join('');
  $('#info').innerHTML = `<h2>Ficha</h2><b>${esc(m.nombre || 'Sin nombre')}</b><br>
    <span class="mono">${fmt(t.x)} cm ancho × ${fmt(t.z)} cm fondo × ${fmt(t.y)} cm alto · ${meshes.length} piezas</span>
    ${m.notas ? `<br>${esc(m.notas)}` : ''}
    ${sup ? `<br><br><b>Supuestos</b><ul>${sup}</ul>` : ''}
    ${errores.length ? `<br><b style="color:#ff6b5b">Errores</b><ul>${errores.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}`;

  // Fotos originales (una ruta o una lista)
  fotos = [].concat(m.fuente || []); fotoI = 0;
  mostrarFoto();

  $('#vacio').style.display = meshes.length ? 'none' : 'grid';
  $('#sel').style.display = 'none';
  prepararDespiece();
  encuadrar();
}

/* ---------- Despiece: cada pieza se aleja del centro del producto en la dirección de su propio centro.
   factor 0 = armado; 1 = cada pieza se aleja tanto como su distancia al centro. Las cotas se ocultan
   mientras está despiezado porque ya no coinciden con las piezas. */
let factorDespiece = 0, cotasUsuario = true;
const despCentro = new THREE.Vector3();
function prepararDespiece() {
  scene.updateMatrixWorld(true);
  const propias = meshes.filter((m) => m.userData.p.grupo !== 'Contexto');
  const caja = new THREE.Box3();
  for (const m of propias) {
    m.userData.base = m.position.clone();
    const c = new THREE.Box3().setFromObject(m, true).getCenter(new THREE.Vector3());
    m.userData.centro = piezasG.worldToLocal(c);
    caja.expandByPoint(m.userData.centro);
  }
  caja.getCenter(despCentro);
  aplicarDespiece();
}
/* Tamaño del conjunto con el despiece f (en unidades del modelo): sirve para alejar la cámara al separar. */
function tamanoDespiece(f) {
  const caja = new THREE.Box3();
  for (const m of meshes) if (m.userData.base) caja.expandByPoint(m.userData.centro.clone().sub(despCentro).multiplyScalar(1 + f));
  return caja.getSize(new THREE.Vector3()).length() || 1;
}
function aplicarDespiece(fAnterior) {
  if (fAnterior !== undefined && fAnterior !== factorDespiece && meshes.length) {
    const k = tamanoDespiece(factorDespiece) / tamanoDespiece(fAnterior);
    if (camera.isOrthographicCamera) { camera.zoom /= k; camera.updateProjectionMatrix(); }
    else { const off = camera.position.clone().sub(controls.target).multiplyScalar(k); camera.position.copy(controls.target).add(off); }
    controls.update();
  }
  for (const m of meshes) {
    if (!m.userData.base) continue;
    m.position.copy(m.userData.base).addScaledVector(m.userData.centro.clone().sub(despCentro), factorDespiece);
  }
  // la grilla y la sombra bajan con la pieza más baja
  if (meshes.length) { scene.updateMatrixWorld(true); grid.position.y = sombra.position.y = cajaPropia().min.y - 0.0005; }
  const ver = cotasUsuario && factorDespiece === 0;
  cotasG.visible = ver; $('#labels').style.display = ver ? '' : 'none';
}

let fotos = [], fotoI = 0;
/* Cuadro inferior con las miniaturas de los planos; el 3D queda arriba, sin nada encima. */
function mostrarFoto() {
  const panel = $('#planos'), tiras = $('#tiras');
  const urls = baseURL ? fotos.map((f) => new URL(f, baseURL).href) : [];
  panel.classList.toggle('con', urls.length > 0);
  tiras.innerHTML = '';
  $('#nplanos').textContent = urls.length > 1 ? `${urls.length} HOJAS` : '';
  urls.forEach((u, i) => {
    const b = document.createElement('button');
    b.title = 'Ampliar hoja ' + (i + 1);
    b.innerHTML = `<img alt="Hoja ${i + 1}" src="${esc(u)}" loading="lazy">${urls.length > 1 ? `<span>${i + 1}</span>` : ''}`;
    b.classList.toggle('on', i === fotoI && urls.length > 1);
    b.querySelector('img').onerror = () => b.remove();
    b.onclick = () => ampliar(i);
    tiras.append(b);
  });
}

function ampliar(i) {
  if (!fotos.length) return;
  fotoI = (i + fotos.length) % fotos.length;
  const lb = $('#lb');
  lb.querySelector('img').src = new URL(fotos[fotoI], baseURL).href;
  $('#lbN').textContent = `HOJA ${fotoI + 1} DE ${fotos.length}`;
  $('#lbAnt').style.visibility = $('#lbSig').style.visibility = fotos.length > 1 ? 'visible' : 'hidden';
  lb.classList.add('on');
  document.querySelectorAll('#tiras button').forEach((b, k) => b.classList.toggle('on', k === fotoI && fotos.length > 1));
}
const cerrarLb = () => $('#lb').classList.remove('on');
$('#lb img').onclick = cerrarLb;
$('#lbCerrar').onclick = cerrarLb;
$('#lbAnt').onclick = () => ampliar(fotoI - 1);
$('#lbSig').onclick = () => ampliar(fotoI + 1);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function cargarURL(url) {
  urlActual = url; modoSim = false;
  try {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status + ' ' + r.statusText);
    baseURL = new URL(url, location.href).href;
    construir(await r.json());
    history.replaceState(null, '', '?m=' + encodeURIComponent(url));
  } catch (e) { $('#info').innerHTML = `<b style="color:#ff6b5b">No se pudo cargar ${esc(url)}</b><br>${esc(e.message)}`; }
}

function cargarArchivo(file) {
  file.text().then((t) => { baseURL = ''; urlActual = ''; construir(JSON.parse(t)); })
    .catch((e) => { $('#info').innerHTML = `<b style="color:#ff6b5b">JSON inválido</b><br>${esc(e.message)}`; });
}

/* ---------- Cámara y vistas ---------- */
let centro = new THREE.Vector3(), radio = 1, vistaActual = 'iso';
const DIRS = { // en coordenadas three (y arriba); el frente del modelo mira a +z
  iso: [1, 0.82, 1], frente: [0, 0, 1], atras: [0, 0, -1], lateral: [1, 0, 0], izquierda: [-1, 0, 0], planta: [0, 1, 0.0001],
};

/* Caja envolvente sin el grupo "Contexto" (piso, muros), en metros de mundo. */
function cajaPropia() {
  const box = new THREE.Box3();
  const propias = meshes.filter((m) => m.userData.p.grupo !== 'Contexto');
  for (const m of propias.length ? propias : meshes) box.expandByObject(m, true);
  return box;
}

function encuadrar() {
  const box = cajaPropia();
  if (box.isEmpty()) return;
  box.getCenter(centro);
  radio = box.getSize(new THREE.Vector3()).length() / 2 || 1;
  grid.position.y = sombra.position.y = box.min.y - 0.0005;
  sun.position.set(centro.x + radio * 2, centro.y + radio * 4, centro.z + radio * 3);
  sun.target.position.copy(centro); sun.target.updateMatrixWorld();
  const sc = sun.shadow.camera; sc.left = sc.bottom = -radio * 2; sc.right = sc.top = radio * 2; sc.far = radio * 12; sc.updateProjectionMatrix();
  if (mantenerCamara) mantenerCamara = false; else vista(vistaActual);
  ponerAmbiente();
}
let mantenerCamara = false;

/* ---------- Ambiente: el producto dentro de una cocina industrial ---------- */
let ambienteOn = false, ambienteG = null;
const FONDO_OSCURO = new THREE.Color(0x0b0e10), FONDO_AMBIENTE = new THREE.Color(0xd9d4cb);
function ponerAmbiente() {
  if (ambienteG) { scene.remove(ambienteG); ambienteG.traverse((o) => { o.geometry?.dispose(); }); ambienteG = null; }
  grid.visible = sombra.visible = !ambienteOn;
  scene.background = ambienteOn ? FONDO_AMBIENTE : FONDO_OSCURO;
  if (!ambienteOn || !meshes.length) return;
  ambienteG = crearAmbiente(cajaPropia());
  scene.add(ambienteG);
  // Encuadre más abierto: el producto y la ventana de despacho de la pared izquierda
  const b = cajaPropia();
  b.max.y = Math.max(b.max.y, b.min.y + 2.1);
  b.min.x -= 1.3;
  b.getCenter(centro);
  radio = b.getSize(new THREE.Vector3()).length() / 2 * 0.9;
  vista(vistaActual);
}

/* Distancia para que el modelo entre completo, también en pantallas angostas (usa el ángulo más chico). */
function distanciaEncuadre(cam) {
  const v = THREE.MathUtils.degToRad(cam.fov / 2), h = Math.atan(Math.tan(v) * cam.aspect);
  return radio / Math.sin(Math.min(v, h)) * 1.1;
}
function vista(nombre) {
  vistaActual = nombre;
  document.querySelectorAll('#vistas button').forEach((b) => b.classList.toggle('on', b.dataset.v === nombre));
  const d = new THREE.Vector3(...DIRS[nombre]).normalize();
  const dist = distanciaEncuadre(persp);
  persp.position.copy(centro).addScaledVector(d, dist);
  ortho.position.copy(persp.position);
  controls.target.copy(centro);
  ortho.zoom = 1; ajustarOrto();
  controls.update();
}

function ajustarOrto() {
  const a = (vistaEl.clientWidth / vistaEl.clientHeight) || 1, h = radio * 1.15;
  ortho.left = -h * a; ortho.right = h * a; ortho.top = h; ortho.bottom = -h; ortho.far = radio * 40;
  ortho.updateProjectionMatrix();
}

function usarCamara(c) {
  c.position.copy(camera.position); c.quaternion.copy(camera.quaternion);
  camera = c; controls.object = c; controls.update();
}

/* ---------- Selección ---------- */
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let elegido = null, resaltado = null;

function seleccionar(mesh) {
  if (resaltado) { resaltado.parent.remove(resaltado); resaltado.geometry.dispose(); resaltado = null; }
  if (elegido) elegido.userData.li.classList.remove('sel');
  elegido = mesh;
  const sel = $('#sel');
  if (!mesh) { sel.style.display = 'none'; return; }
  mesh.userData.li.classList.add('sel');
  mesh.userData.li.scrollIntoView({ block: 'nearest' });
  resaltado = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 20), new THREE.LineBasicMaterial({ color: 0x5b8cff, depthTest: false }));
  resaltado.renderOrder = 10;
  resaltado.matrixAutoUpdate = false;
  mesh.updateMatrix(); resaltado.matrix.copy(mesh.matrix);
  piezasG.add(resaltado);
  const p = mesh.userData.p;
  sel.innerHTML = `<b>${esc(mesh.name)}</b><br>${p.tipo} · ${esc(p.material || 'inox')}<br>${medidas(p)}${p.nota ? `<br>${esc(p.nota)}` : ''}`;
  sel.style.display = 'block';
}

function pick(e) {
  const r = canvas.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const h = ray.intersectObjects(meshes, true)[0];
  if (h) while (!meshes.includes(h.object) && h.object.parent) h.object = h.object.parent; // la cara del logo es hija de su placa
  return h;
}
let down = null;
canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
  const h = pick(e); seleccionar(h ? h.object : null);
});
canvas.addEventListener('dblclick', (e) => {
  const h = pick(e); if (!h) return;
  const c = new THREE.Box3().setFromObject(h.object).getCenter(new THREE.Vector3());
  const off = camera.position.clone().sub(controls.target);
  controls.target.copy(c); camera.position.copy(c).add(off.multiplyScalar(0.6)); controls.update();
});
/* Doble clic en la lista: acerca la cámara a la pieza, mirándola desde la dirección actual. */
function enfocar(mesh) {
  const caja = new THREE.Box3().setFromObject(mesh, true);
  const c = caja.getCenter(new THREE.Vector3()), r = caja.getSize(new THREE.Vector3()).length() / 2 || 0.05;
  const dir = camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(c); camera.position.copy(c).addScaledVector(dir, Math.max(r * 3, 0.15));
  if (camera.isOrthographicCamera) { camera.zoom = radio / Math.max(r * 1.5, 0.05); camera.updateProjectionMatrix(); }
  controls.update();
}

/* ---------- Exportar ---------- */
function bajar(blob, nombre) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const slug = () => ([modelo?.proyecto, modelo?.nombre].filter(Boolean).join(' ') || 'modelo').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function grupoExport() {
  if (resaltado) resaltado.visible = false;
  const g = new THREE.Group(); g.rotation.x = -Math.PI / 2; g.scale.setScalar(0.01); g.name = slug();
  for (const m of meshes) if (m.visible) g.add(m.clone());
  if (resaltado) resaltado.visible = true;
  g.updateMatrixWorld(true);
  return g;
}
$('#glb').onclick = async () => { await marcaLista; new GLTFExporter().parse(grupoExport(), (r) => bajar(new Blob([r], { type: 'model/gltf-binary' }), slug() + '.glb'), console.error, { binary: true }); };
$('#obj').onclick = () => {
  const g = grupoExport(); g.scale.setScalar(1); g.updateMatrixWorld(true); // OBJ en cm: en SketchUp se importa eligiendo centímetros
  bajar(new Blob([new OBJExporter().parse(g)], { type: 'text/plain' }), slug() + '.obj');
};
/* ---------- Compartir: un .html autónomo que solo muestra el 3D ----------
   Lleva adentro el modelo (GLB), las cotas y la librería three.js, así que se abre
   sin servidor y sin internet. Se arma con visor/compartir-plantilla.html. */
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/';
const LIBS = {
  'three': 'build/three.module.js',
  'three/addons/controls/OrbitControls.js': 'examples/jsm/controls/OrbitControls.js',
  'three/addons/environments/RoomEnvironment.js': 'examples/jsm/environments/RoomEnvironment.js',
  'three/addons/renderers/CSS2DRenderer.js': 'examples/jsm/renderers/CSS2DRenderer.js',
  'three/addons/loaders/GLTFLoader.js': 'examples/jsm/loaders/GLTFLoader.js',
  'three/addons/utils/BufferGeometryUtils.js': 'examples/jsm/utils/BufferGeometryUtils.js',
};
function base64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function ambienteIncrustado() {
  const src = await (await fetch('ambiente.js', { cache: 'no-store' })).text();
  return 'data:text/javascript;base64,' + base64(new TextEncoder().encode(src));
}
async function importmapIncrustado() {
  try {
    const imports = {};
    for (const [nombre, ruta] of Object.entries(LIBS)) {
      const r = await fetch(CDN + ruta);
      if (!r.ok) throw new Error(ruta);
      // Los complementos importan con rutas relativas ("../utils/x.js"), que no funcionan desde data:. Se pasan al nombre del mapa.
      const src = (await r.text()).replace(/from\s*(['"])\.\.\/([^'"]+)\1/g, "from 'three/addons/$2'");
      imports[nombre] = 'data:text/javascript;base64,' + base64(new TextEncoder().encode(src));
    }
    imports.ambiente = await ambienteIncrustado();
    return { imports, offline: true };
  } catch {
    return { imports: { three: CDN + 'build/three.module.js', 'three/addons/': CDN + 'examples/jsm/', ambiente: await ambienteIncrustado() }, offline: false };
  }
}
async function armarCompartir() {
  if (!meshes.length) throw new Error('No hay modelo cargado');
  await marcaLista;
  const glb = await new Promise((ok, mal) => new GLTFExporter().parse(grupoExport(), ok, mal, { binary: true }));
  const [plantilla, mapa] = await Promise.all([fetch('compartir-plantilla.html', { cache: 'no-store' }).then((r) => r.text()), importmapIncrustado()]);
  const titulo = [modelo.proyecto, modelo.nombre].filter(Boolean).join(' · ') || 'Modelo 3D';
  const datos = {
    nombre: titulo,
    ficha: $('#info .mono')?.textContent + ' · AB INOXIDABLES · ' + new Date().toLocaleDateString('es-CO'),
    cotas: (modelo.cotas || []).map((c) => ({ ...c, texto: conCm(c.texto ?? fmt(V(c.desde).distanceTo(V(c.hasta)))) })),
    glb: base64(new Uint8Array(glb)),
    ambienteInicial: ambienteOn,
  };
  const enScript = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
  const html = plantilla
    .replace('__TITULO__', () => esc(titulo))
    .replace('/*__IMPORTMAP__*/', () => JSON.stringify({ imports: mapa.imports }))
    .replace('/*__DATOS__*/null', () => enScript(datos));
  return { html, offline: mapa.offline, nombre: titulo };
}
$('#compartir').onclick = async (e) => {
  const b = e.target, txt = b.textContent;
  b.textContent = 'Preparando…'; b.disabled = true;
  try {
    const r = await armarCompartir();
    bajar(new Blob([r.html], { type: 'text/html' }), slug() + '-3d.html');
    b.textContent = r.offline ? 'Listo · funciona sin internet' : 'Listo · necesita internet';
  } catch (err) { console.error(err); b.textContent = 'No se pudo exportar'; }
  setTimeout(() => { b.textContent = txt; b.disabled = false; }, 2500);
};
window.armarCompartir = armarCompartir; // para pruebas desde la consola

$('#png').onclick = () => { render(); canvas.toBlob((b) => bajar(b, slug() + '-' + vistaActual + '.png')); };

/* ---------- Controles de la interfaz ---------- */
document.querySelectorAll('#vistas button').forEach((b) => (b.onclick = () => vista(b.dataset.v)));
$('#orto').onclick = (e) => { const on = e.target.classList.toggle('on'); ajustarOrto(); usarCamara(on ? ortho : persp); };
$('#vcotas').onclick = (e) => { cotasG.visible = e.target.classList.toggle('on'); $('#labels').style.display = cotasG.visible ? '' : 'none'; };
$('#alambre').onclick = (e) => { const on = e.target.classList.toggle('on'); Object.values(matCache).forEach((m) => (m.wireframe = on)); };
$('#ambiente').onclick = (e) => { ambienteOn = e.target.classList.toggle('on'); encuadrar(); };
$('#giro').onclick = (e) => { controls.autoRotate = e.target.classList.toggle('on'); };
$('#recargar').onclick = async () => { await pintarLista(); if (modoSim) componer(); else if (urlActual) cargarURL(urlActual); };
$('#archivo').onchange = (e) => e.target.files[0] && cargarArchivo(e.target.files[0]);
$('#lista').onchange = (e) => e.target.value && cargarURL(e.target.value);
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT') return;
  if ($('#lb').classList.contains('on')) {
    if (e.key === 'Escape') cerrarLb();
    if (e.key === 'ArrowLeft') ampliar(fotoI - 1);
    if (e.key === 'ArrowRight') ampliar(fotoI + 1);
    return;
  }
  const k = { 1: 'iso', 2: 'frente', 3: 'lateral', 4: 'planta', 5: 'atras' }[e.key];
  if (k) vista(k);
  if (e.key === 'r' || e.key === 'R') $('#recargar').click();
});
main.addEventListener('dragover', (e) => { e.preventDefault(); main.classList.add('drag'); });
main.addEventListener('dragleave', () => main.classList.remove('drag'));
main.addEventListener('drop', (e) => { e.preventDefault(); main.classList.remove('drag'); const f = e.dataTransfer.files[0]; if (f) cargarArchivo(f); });

/* ---------- Bucle ---------- */
function tamano() {
  const w = vistaEl.clientWidth, h = vistaEl.clientHeight;
  if (!w || !h) return; // oculto (por ejemplo, dentro de un iframe que todavía no se ve)
  renderer.setSize(w, h, false); labels.setSize(w, h);
  persp.aspect = w / h; persp.updateProjectionMatrix(); ajustarOrto();
}
new ResizeObserver(tamano).observe(vistaEl);
function render() { renderer.render(scene, camera); labels.render(scene, camera); }
renderer.setAnimationLoop(() => { controls.update(); render(); });

/* ---------- Lista de modelos ----------
   Lee el listado de la carpeta modelos/ que da el servidor (python -m http.server lo genera)
   y abre cada JSON para sacar nombre, proyecto y hoja. Si el servidor no lista carpetas,
   usa modelos/index.json. */
async function listarModelos() {
  let archivos = [];
  try {
    const html = await (await fetch('../modelos/', { cache: 'no-store' })).text();
    archivos = [...html.matchAll(/href="([^"?#]+\.json)"/g)].map((m) => decodeURIComponent(m[1]).split('/').pop()).filter((f) => f !== 'index.json');
  } catch {}
  if (!archivos.length) {
    try { archivos = (await (await fetch('../modelos/index.json', { cache: 'no-store' })).json()).map((m) => m.archivo); } catch {}
  }
  const leidos = await Promise.all([...new Set(archivos)].map(async (f) => {
    try {
      const j = await (await fetch('../modelos/' + encodeURIComponent(f), { cache: 'no-store' })).json();
      return { url: '../modelos/' + f, nombre: j.nombre || f, proyecto: j.proyecto || 'Otros', hoja: j.hoja ?? 99 };
    } catch { return null; }
  }));
  return leidos.filter(Boolean).sort((a, b) => a.proyecto.localeCompare(b.proyecto, 'es') || a.hoja - b.hoja || a.nombre.localeCompare(b.nombre, 'es'));
}

async function pintarLista() {
  const sel = $('#lista'), actual = urlActual || sel.value;
  const ms = await listarModelos();
  if (!ms.length) { sel.innerHTML = '<option value="">(no hay modelos: abre un JSON)</option>'; return ms; }
  const grupos = {};
  for (const m of ms) (grupos[m.proyecto] ||= []).push(m);
  sel.innerHTML = '<option value="">— Elegir modelo —</option>' + Object.entries(grupos).map(([g, xs]) =>
    `<optgroup label="${esc(g)} (${xs.length})">${xs.map((m) => `<option value="${esc(m.url)}">${esc(m.nombre)}</option>`).join('')}</optgroup>`).join('');
  if (actual) sel.value = actual;
  productos = ms.filter((m) => m.hoja === 1);
  pintarSim();
  return ms;
}

/* ---------- Simulación: varios productos juntos, con sus medidas reales ----------
   Toma los productos armados (hoja 1 de cada proyecto), los pone de izquierda a derecha
   contra la pared del fondo, con la separación elegida, y arma un solo modelo con todas
   sus piezas y cotas. Agrega la cota de cada producto y la del largo total de la línea. */
let productos = [], sim = [], modoSim = false;
try { const g = JSON.parse(localStorage.getItem('ab-simulacion') || '{}'); sim = g.sim || []; $('#simSep').value = g.sep ?? 0; if (g.todas === false) $('#simTodas').checked = false; } catch {}
const guardarSim = () => { try { localStorage.setItem('ab-simulacion', JSON.stringify({ sim, sep: +$('#simSep').value || 0, todas: $('#simTodas').checked })); } catch {} };
const corto = (m) => (m.proyecto && !['Otros', 'Ejemplos'].includes(m.proyecto) ? m.proyecto : m.nombre);

function pintarSim() {
  $('#simProductos').innerHTML = productos.map((m) =>
    `<div class="fila"><span title="${esc(m.nombre)}">${esc(corto(m))}</span><button data-add="${esc(m.url)}">+ Agregar</button></div>`).join('')
    || '<div class="fila"><span>No hay productos armados (hoja 1).</span></div>';
  const porUrl = Object.fromEntries(productos.map((m) => [m.url, m]));
  sim = sim.filter((u) => porUrl[u]);
  $('#simLinea').innerHTML = sim.length ? sim.map((u, i) => `<li><span>${i + 1}. ${esc(corto(porUrl[u]))}</span><span class="ctrl">
      <button data-mv="${i}" data-d="-1" title="Mover a la izquierda" ${i ? '' : 'disabled'}>◀</button>
      <button data-mv="${i}" data-d="1" title="Mover a la derecha" ${i < sim.length - 1 ? '' : 'disabled'}>▶</button>
      <button data-rm="${i}" title="Quitar">✕</button></span></li>`).join('')
    : '<li class="vacia">Agrega productos de la lista de arriba.</li>';
  $('#simVer').disabled = !sim.length;
  guardarSim();
}
$('#sim').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.add) sim.push(b.dataset.add);
  else if (b.dataset.mv) { const i = +b.dataset.mv, j = i + +b.dataset.d; [sim[i], sim[j]] = [sim[j], sim[i]]; }
  else if (b.dataset.rm) sim.splice(+b.dataset.rm, 1);
  else if (b.id === 'simVaciar') sim = [];
  else if (b.id === 'simVer') { componer(); return; }
  else return;
  pintarSim();
  if (modoSim && sim.length) componer();
});
$('#simSep').onchange = () => { guardarSim(); if (modoSim) componer(); };
$('#simTodas').onchange = () => { guardarSim(); if (modoSim) componer(); };

const add3 = (a, t) => [a[0] + t[0], a[1] + t[1], a[2] + t[2]];
function trasladar(p, t) {
  const c = JSON.parse(JSON.stringify(p));
  for (const k of ['pos', 'desde', 'hasta', 'origen', 'centro']) if (c[k]) c[k] = add3(c[k], t);
  if (c.puntos) c.puntos = c.puntos.map((q) => add3(q, t));
  if (c.huecos) c.huecos = c.huecos.map((h) => h.map((q) => add3(q, t)));
  if (c.patronHuecos) c.patronHuecos = c.patronHuecos.map((pt) => ({ ...pt, hueco: pt.hueco.map((q) => add3(q, t)) }));
  return c;
}
/* Caja envolvente en cm (x, y, z del JSON) de una lista de piezas. */
function cajaJSON(piezas) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const meter = (q, e = [0, 0, 0]) => { for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], q[i] - e[i]); mx[i] = Math.max(mx[i], q[i] + e[i]); } };
  for (const p of expandir(piezas)) {
    if (p.tipo === 'caja') { meter(p.pos); meter(add3(p.pos, p.dim)); }
    else if (p.tipo === 'tubo') {
      const d = V(p.hasta).sub(V(p.desde)).normalize(), r = (p.diametro || 3.8) / 2;
      const e = [d.x, d.y, d.z].map((c) => r * Math.sqrt(Math.max(0, 1 - c * c)));
      meter(p.desde, e); meter(p.hasta, e);
    } else if (p.tipo === 'placa') p.puntos.forEach((q) => meter(q));
    else if (p.tipo === 'logo') meter(p.centro, [(p.ancho || 14) / 2, 0.15, (p.alto || 4.5) / 2]);
  }
  return { min: mn, max: mx };
}
function lineaCompuesta(items, sep) {
  const datos = items.map(({ m, info }) => {
    const piezas = (m.piezas || []).filter((p) => p.grupo !== 'Contexto');
    return { m, nombre: corto(info), piezas, bb: cajaJSON(piezas) };
  });
  const fondo = Math.max(...datos.map((d) => d.bb.max[1] - d.bb.min[1]));
  const piezas = [], cotas = [], fuentes = [], resumen = [], anchos = [];
  let x = 0, frente = Infinity, techo = 0;
  datos.forEach((d, k) => {
    const ancho = d.bb.max[0] - d.bb.min[0];
    const t = [x - d.bb.min[0], fondo - d.bb.max[1], -d.bb.min[2]];   // todos con la espalda contra la misma pared
    const pref = `${k + 1}. ${d.nombre}`;
    for (const p of d.piezas) piezas.push({ ...trasladar(p, t), id: `p${k + 1}-${p.id || p.tipo}`, grupo: `${pref} · ${p.grupo || 'Piezas'}` });
    for (const c of d.m.cotas || []) cotas.push({ ...c, desde: add3(c.desde, t), hasta: add3(c.hasta, t), deProducto: true });
    const f = [].concat(d.m.fuente || [])[0]; if (f && !fuentes.includes(f)) fuentes.push(f);
    frente = Math.min(frente, d.bb.min[1] + t[1]); techo = Math.max(techo, d.bb.max[2] + t[2]);
    anchos.push([x, ancho]); resumen.push(`${pref}: ${fmt(ancho)} cm`);
    x += ancho + sep;
  });
  const total = x - sep;
  for (const [x0, a] of anchos) cotas.push({ desde: [x0, frente, 0], hasta: [x0 + a, frente, 0], texto: `${fmt(a)} cm`, desfase: [0, -22, 0] });
  // el largo total va por encima de la línea, para no cruzarse con los anchos del piso
  if (datos.length > 1) cotas.push({ desde: [0, frente, techo], hasta: [total, frente, techo], texto: `${fmt(total)} cm · línea completa`, desfase: [0, 0, 25] });
  return {
    nombre: datos.map((d) => d.nombre).join(' + '), proyecto: 'Simulación', hoja: 0, unidades: 'cm', fuente: fuentes,
    notas: resumen.join(' · ') + (sep ? ` · ${fmt(sep)} cm entre productos` : ' · productos pegados'),
    supuestos: [
      'Cada producto conserva sus medidas y sus cotas originales.',
      `Van de izquierda a derecha en el orden de la lista, con la espalda contra la pared del fondo y ${sep ? fmt(sep) + ' cm' : 'sin espacio'} entre uno y otro.`,
      'Las cotas al piso muestran el ancho de cada producto y el largo total de la línea.',
    ],
    piezas, cotas,
  };
}
async function componer() {
  if (!sim.length) return;
  const porUrl = Object.fromEntries(productos.map((m) => [m.url, m]));
  try {
    const items = await Promise.all(sim.map(async (u) => ({ m: await (await fetch(u, { cache: 'no-store' })).json(), info: porUrl[u] })));
    baseURL = new URL('../modelos/', location.href).href; urlActual = ''; modoSim = true;
    const comp = lineaCompuesta(items, Math.max(0, +$('#simSep').value || 0));
    if (!$('#simTodas').checked) comp.cotas = comp.cotas.filter((c) => !c.deProducto);
    construir(comp);
    $('#lista').value = '';
    history.replaceState(null, '', '?sim=' + sim.map(encodeURIComponent).join(','));
    if (!ambienteOn) $('#ambiente').click();
  } catch (e) { $('#info').innerHTML = `<b style="color:#ff6b5b">No se pudo armar la simulación</b><br>${esc(e.message)}`; }
}

/* ---------- API para incrustar (estandar/) ----------
   La página que contiene el visor en un iframe del mismo origen llama a window.abVisor. */
const EMBED = new URLSearchParams(location.search).has('embed');
if (EMBED) document.body.classList.add('embed');
window.abVisor = {
  // m = modelo en el formato de FORMATO.md; mantener = no mover la cámara (al arrastrar una medida)
  cargar(m, { mantener = false, ambiente } = {}) {
    modoSim = false; baseURL = ''; urlActual = '';
    if (ambiente !== undefined) { ambienteOn = !!ambiente; $('#ambiente').classList.toggle('on', ambienteOn); }
    mantenerCamara = mantener && meshes.length > 0;
    tamano();
    construir(m);
  },
  vista: (v) => vista(v),
  cotas(on) { cotasUsuario = on; $('#vcotas').classList.toggle('on', on); aplicarDespiece(); },
  despiece(f) { const ant = factorDespiece; factorDespiece = Math.max(0, Number(f) || 0); aplicarDespiece(ant); },
  giro(on) { controls.autoRotate = on; $('#giro').classList.toggle('on', on); },
  png: () => new Promise((ok) => { render(); canvas.toBlob(ok); }),
  orto(on) { $('#orto').classList.toggle('on', on); ajustarOrto(); usarCamara(on ? ortho : persp); },
  /* Foto de la vista actual, en un tamaño fijo (ancho × alto px) y con las cotas pintadas encima
     (las cotas son HTML, no salen en el canvas). fondo 'claro' = fondo gris claro y sin grilla, para imprimir.
     En vista ortográfica ajusta el zoom para que el producto llene el cuadro. Devuelve un canvas. */
  captura({ ancho = 1600, alto = 880, fondo } = {}) {
    const fondoAnt = scene.background, gridAnt = grid.visible, prAnt = renderer.getPixelRatio();
    const claro = fondo === 'claro' && !ambienteOn, sombraAnt = sombra.visible, matsAnt = [];
    let foco = null; const aristas = [];
    if (claro) {
      // vista técnica: fondo claro, sin grilla ni sombra, el metal menos espejo y una luz desde la cámara
      scene.background = new THREE.Color(0xf2f3f4); grid.visible = false; sombra.visible = false;
      for (const m of Object.values(matCache)) if (m.metalness > 0.5) { matsAnt.push([m, m.metalness, m.roughness]); m.metalness = 0.55; m.roughness = 0.45; }
      foco = new THREE.DirectionalLight(0xffffff, 0.7); scene.add(foco, foco.target);
      // aristas oscuras, como en un dibujo técnico
      const mat = new THREE.LineBasicMaterial({ color: 0x2c3136 });
      for (const m of meshes) if (m.visible) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 25), mat); l.userData.arista = true; m.add(l); aristas.push(l); }
    }
    renderer.setPixelRatio(1); renderer.setSize(ancho, alto, false); labels.setSize(ancho, alto);
    persp.aspect = ancho / alto; persp.updateProjectionMatrix();
    const a = ancho / alto, hh = radio * 1.15;
    ortho.left = -hh * a; ortho.right = hh * a; ortho.top = hh; ortho.bottom = -hh; ortho.far = radio * 40;
    // misma vista, recalculada para este formato
    const d = new THREE.Vector3(...DIRS[vistaActual]).normalize();
    persp.position.copy(centro).addScaledVector(d, distanciaEncuadre(persp));
    ortho.position.copy(persp.position); controls.target.copy(centro); controls.update();
    if (camera === ortho) {
      camera.updateMatrixWorld();
      const b = cajaPropia(), inv = camera.matrixWorldInverse, ext = new THREE.Box3();
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z])
        ext.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(inv));
      const tam = ext.getSize(new THREE.Vector3());
      ortho.zoom = Math.min((ortho.right - ortho.left) / (tam.x * 1.45), (ortho.top - ortho.bottom) / (tam.y * 1.45));
    } else ortho.zoom = 1;
    ortho.updateProjectionMatrix();
    if (foco) { foco.position.copy(camera.position); foco.target.position.copy(centro); foco.target.updateMatrixWorld(); }
    render(); labels.render(scene, camera);
    const out = document.createElement('canvas'); out.width = ancho; out.height = alto;
    const g = out.getContext('2d'); g.drawImage(canvas, 0, 0);
    if (cotasG.visible) {
      const base = $('#labels').getBoundingClientRect();
      g.font = `500 30px 'IBM Plex Mono', monospace`; g.textBaseline = 'middle'; g.textAlign = 'center';
      for (const el of $('#labels').querySelectorAll('.cota')) {
        if (el.style.display === 'none') continue;
        const r = el.getBoundingClientRect();
        if (!r.width) continue;
        const cx = r.left - base.left + r.width / 2, cy = r.top - base.top + r.height / 2;
        const w = g.measureText(el.textContent).width + 24, h = 44;
        g.fillStyle = 'rgba(13,15,17,.88)'; g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, 6); g.fill();
        g.fillStyle = '#8db3e2'; g.fillText(el.textContent, cx, cy + 1);
      }
    }
    // dejar todo como estaba
    scene.background = fondoAnt; grid.visible = gridAnt; sombra.visible = sombraAnt;
    for (const [m, me, ro] of matsAnt) { m.metalness = me; m.roughness = ro; }
    if (foco) { scene.remove(foco, foco.target); foco.dispose(); }
    for (const l of aristas) { l.parent.remove(l); l.geometry.dispose(); }
    renderer.setPixelRatio(prAnt); tamano(); vista(vistaActual);
    return out;
  },
};

/* ---------- Inicio ---------- */
if (!EMBED) (async () => {
  const ms = await pintarLista();
  const qs = new URLSearchParams(location.search);
  if (qs.get('sim')) { sim = qs.get('sim').split(',').map(decodeURIComponent); pintarSim(); componer(); return; }
  const q = qs.get('m') || ms[0]?.url;
  if (q) { $('#lista').value = q; cargarURL(q); }
})();
