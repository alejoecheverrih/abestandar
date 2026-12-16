/* AB Inoxidables · Estándar de modelos · DXF de corte y vista previa.

   El DXF es R12 (AC1009), el más compatible: CorelDraw, LibreCAD, AutoCAD y las máquinas de corte lo abren.
   Unidades en milímetros. Capas:
     CORTE   (blanco/negro, continua)  contorno exterior y huecos: lo que corta la máquina
     DOBLEZ  (rojo, trazo y punto)     líneas de doblez: se marcan, no se cortan
   Los dobleces siguen la convención de los planos del taller (capa CEN del tanque de freidora):
   color 1 rojo y tipo de línea CENTER, a una escala de unos 40 mm por ciclo.
     TEXTO   (blanco/negro)     nombre de la pieza, material y la indicación de cada doblez
   Los textos van sin tildes porque R12 no maneja bien UTF-8. */

const sinTildes = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ñ/gi, 'n').replace(/°/g, '%%d').replace(/[·•]/g, '-').replace(/[^\x20-\x7e]/g, '');
const n = (x) => (Math.round(x * 1000) / 1000).toString();

export function dxf(piezas, tubos = []) {
  const L = [];
  const g = (code, val) => L.push(String(code), String(val));
  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$INSUNITS'); g(70, 4); // 4 = milímetros
  g(0, 'ENDSEC');

  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 2);
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
  g(0, 'LTYPE'); g(2, 'CENTER'); g(70, 0); g(3, '____ _ ____ _ ____'); g(72, 65); g(73, 4); g(40, 40); g(49, 25); g(49, -5); g(49, 5); g(49, -5);
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, 3);
  for (const [nombre, color, tipo] of [['CORTE', 7, 'CONTINUOUS'], ['DOBLEZ', 1, 'CENTER'], ['TEXTO', 7, 'CONTINUOUS']]) {
    g(0, 'LAYER'); g(2, nombre); g(70, 0); g(62, color); g(6, tipo);
  }
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');

  g(0, 'SECTION'); g(2, 'ENTITIES');
  let ox = 0;
  for (const p of piezas) {
    const P = ([x, y]) => [x + ox, y];
    // contorno cerrado
    g(0, 'POLYLINE'); g(8, 'CORTE'); g(66, 1); g(70, 1);
    for (const v of p.contorno) { const [x, y] = P(v); g(0, 'VERTEX'); g(8, 'CORTE'); g(10, n(x)); g(20, n(y)); }
    g(0, 'SEQEND'); g(8, 'CORTE');
    for (const c of p.circulos || []) { const [x, y] = P(c.c); g(0, 'CIRCLE'); g(8, 'CORTE'); g(10, n(x)); g(20, n(y)); g(40, n(c.r)); }
    for (const d of p.dobleces || []) {
      const [x1, y1] = P(d.a), [x2, y2] = P(d.b);
      g(0, 'LINE'); g(8, 'DOBLEZ'); g(6, 'CENTER'); g(62, 1); g(10, n(x1)); g(20, n(y1)); g(11, n(x2)); g(21, n(y2));
    }
    const texto = (x, y, h, s, rot = 0) => { g(0, 'TEXT'); g(8, 'TEXTO'); g(10, n(x)); g(20, n(y)); g(40, n(h)); g(1, sinTildes(s)); if (rot) g(50, rot); };
    // rótulo dentro de la zona central de la pieza
    const [rx, top, h] = p.rotulo, izq = rx + ox;
    texto(izq, top, h, p.nombre.toUpperCase());
    texto(izq, top - h * 1.8, h * 0.75, p.material.toUpperCase());
    texto(izq, top - h * 3.4, h * 0.75, `CANT. ${p.cantidad} · DESARROLLO ${Math.round(p.ancho)} x ${Math.round(p.alto)} MM`);
    for (const c of p.circulos || []) if (c.texto) texto(c.c[0] + ox + c.r + 4, c.c[1] - h / 2, h * 0.7, c.texto);
    // indicación de cada doblez, junto a la línea
    for (const d of p.dobleces || []) {
      if (!d.texto) continue;
      const vertical = d.a[0] === d.b[0];
      const mx = (d.a[0] + d.b[0]) / 2 + ox, my = (d.a[1] + d.b[1]) / 2;
      if (vertical) texto(mx - 2, my - 40, h * 0.55, d.texto, 90);
      else texto(mx - 40, my + 2, h * 0.55, d.texto);
    }
    ox += p.ancho + 50; // las piezas van una al lado de la otra, separadas 5 cm
  }
  // lista de tubos (no se cortan en láser: van como texto, debajo de las láminas)
  if (tubos.length) {
    const h = 10;
    const t = (y, s) => { g(0, 'TEXT'); g(8, 'TEXTO'); g(10, 0); g(20, n(y)); g(40, h); g(1, sinTildes(s)); };
    t(-40, 'LISTA DE TUBOS');
    tubos.forEach((x, i) => t(-40 - (i + 1) * h * 1.8, `${x.cantidad} x ${x.nombre.toUpperCase()} · ${x.perfil.toUpperCase()}${x.largo ? ` · L ${x.largo} MM` : ''}`));
  }
  g(0, 'ENDSEC');
  g(0, 'EOF');
  return L.join('\r\n') + '\r\n';
}

/* Vista previa en SVG de una pieza, con cotas generales y la posición de cada doblez. */
export function svgPieza(p) {
  const W = p.ancho, H = p.alto;
  const fs = Math.max(W, H) / 34, m = fs * (p.cotasX2 ? 6 : 4.5);
  const vb = `${-m} ${-m} ${W + 2 * m} ${H + 2 * m}`;
  const Y = (y) => H - y; // el DXF tiene y hacia arriba, el SVG hacia abajo
  const f1 = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
  const contorno = p.contorno.map(([x, y]) => `${x},${Y(y)}`).join(' ');
  const dob = (p.dobleces || []).map((d) => `<line class="d" x1="${d.a[0]}" y1="${Y(d.a[1])}" x2="${d.b[0]}" y2="${Y(d.b[1])}"/>`).join('');
  const circ = (p.circulos || []).map((c) => `<circle class="c" cx="${c.c[0]}" cy="${Y(c.c[1])}" r="${c.r}"/>`).join('');
  // diámetro de los huecos que lo piden (por ejemplo, el desagüe): una línea de lado a lado y el valor encima
  const diam = (p.circulos || []).filter((c) => c.cota).map((c) => {
    const [x, y] = [c.c[0], Y(c.c[1])], r = c.r;
    return `<g class="k dia"><line class="kl" x1="${x - r}" y1="${y}" x2="${x + r}" y2="${y}"/>` +
      `<text x="${x}" y="${y - r - fs * 0.5}" font-size="${fs * 1.2}" font-weight="700" text-anchor="middle">${c.cota}</text></g>`;
  }).join('');
  // cotas: tramos en x abajo, tramos en y a la derecha, total arriba e izquierda
  const cota = (x1, y1, x2, y2, t, lado, total = false) => {
    const hor = y1 === y2, d = lado * fs * 1.6, ft = total ? fs * 1.4 : fs; // los totales, más grandes y en negrita
    const a = hor ? [x1, y1 + d] : [x1 + d, y1], b = hor ? [x2, y2 + d] : [x2 + d, y2];
    const tx = (a[0] + b[0]) / 2 + (hor ? 0 : lado * ft * 0.4), ty = (a[1] + b[1]) / 2 + (hor ? lado * ft * 0.4 + (lado > 0 ? ft * 0.7 : -ft * 0.2) : 0);
    const rot = hor ? '' : ` transform="rotate(-90 ${tx} ${ty})"`;
    return `<g class="k"><line x1="${x1}" y1="${y1}" x2="${a[0]}" y2="${a[1]}"/><line x1="${x2}" y1="${y2}" x2="${b[0]}" y2="${b[1]}"/>` +
      `<line class="kl" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>` +
      `<text x="${tx}" y="${ty}" font-size="${ft}" text-anchor="middle"${total ? ' font-weight="700"' : ''}${rot}>${f1(Math.abs(hor ? x2 - x1 : y2 - y1))}</text></g>`;
  };

  const X = p.cotasX, YY = p.cotasY;
  let cotas = '';
  for (let i = 0; i < X.length - 1; i++) cotas += cota(X[i], H, X[i + 1], H, '', 1);
  for (let i = 0; i < YY.length - 1; i++) cotas += cota(W, Y(YY[i]), W, Y(YY[i + 1]), '', 1);
  // segunda fila opcional, más afuera: tramos sueltos [desde, hasta] (por ejemplo, el 19,5 del pozuelo desde cada esquina)
  for (const [a, b] of p.cotasX2 || []) cotas += cota(a, H, b, H, '', 2.4);
  for (const [a, b] of p.cotasY2 || []) cotas += cota(W, Y(a), W, Y(b), '', 2.4);
  cotas += cota(0, 0, W, 0, '', -1.6, true);
  cotas += cota(0, H, 0, 0, '', -1.6, true);
  return `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Desarrollo de ${p.nombre}">
    <polygon class="p" points="${contorno}"/>${dob}${circ}${diam}${cotas}</svg>`;
}

export function bajar(texto, nombre, tipo = 'application/dxf') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
  a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
