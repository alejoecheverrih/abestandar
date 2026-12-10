/* AB Inoxidables · Estándar de modelos · PDF de vistas.
   Escritor de PDF mínimo, sin librerías: páginas A4 horizontales con imágenes JPEG (DCTDecode) y texto
   en Helvetica (WinAnsi, así salen las tildes y el ×). Funciona sin internet. */

const A4 = [842, 595]; // puntos, horizontal

/* Texto → bytes WinAnsi (Latin-1 cubre tildes, ñ, ×, ·, °). Lo que no cabe sale como "?". */
const latin1 = (s) => Uint8Array.from(String(s), (c) => (c.charCodeAt(0) < 256 ? c.charCodeAt(0) : 63));
const escPdf = (s) => String(s).replace(/[\\()]/g, (c) => '\\' + c);

export async function canvasAJpeg(cv, calidad = 0.9) {
  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', calidad));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height };
}

/* Página de trabajo: se dibuja con métodos simples y se guarda como flujo de contenido.
   Coordenadas desde arriba a la izquierda (se convierten a las del PDF, que van desde abajo). */
class Pagina {
  constructor() { this.ops = []; this.imgs = []; }
  rect(x, y, w, h, [r, g, b]) { this.ops.push(`${r} ${g} ${b} rg ${x} ${A4[1] - y - h} ${w} ${h} re f`); }
  linea(x1, y1, x2, y2, [r, g, b], ancho = 0.6) { this.ops.push(`${r} ${g} ${b} RG ${ancho} w ${x1} ${A4[1] - y1} m ${x2} ${A4[1] - y2} l S`); }
  texto(x, y, tam, s, [r, g, b] = [0.07, 0.08, 0.09], negrita = false) {
    this.ops.push({ t: `BT /${negrita ? 'F2' : 'F1'} ${tam} Tf ${r} ${g} ${b} rg ${x} ${A4[1] - y} Td (`, s, fin: ') Tj ET' });
  }
  /* Imagen ajustada dentro de la caja, centrada y sin deformar. */
  imagen(img, x, y, w, h) {
    const k = Math.min(w / img.w, h / img.h), iw = img.w * k, ih = img.h * k;
    const nombre = 'Im' + (this.imgs.length + 1);
    this.imgs.push({ nombre, img });
    this.ops.push(`q ${iw} 0 0 ${ih} ${x + (w - iw) / 2} ${A4[1] - y - (h + ih) / 2} cm /${nombre} Do Q`);
  }
}

export function nuevaPagina() { return new Pagina(); }

export function armarPdf(paginas, titulo) {
  const partes = [], offsets = [];
  let largo = 0;
  const poner = (x) => { const b = typeof x === 'string' ? latin1(x) : x; partes.push(b); largo += b.length; };
  const obj = (n, cuerpo) => { offsets[n] = largo; poner(`${n} 0 obj\n`); cuerpo(); poner('\nendobj\n'); };

  poner('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  // 1 catálogo, 2 páginas, 3 y 4 fuentes, 5 info; después, por página: página, contenido e imágenes
  let n = 6;
  const plan = paginas.map((p) => {
    const r = { pag: n++, cont: n++, imgs: p.imgs.map((i) => ({ ...i, num: n++ })) };
    return r;
  });
  obj(1, () => poner('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => poner(`<< /Type /Pages /Count ${paginas.length} /Kids [${plan.map((r) => r.pag + ' 0 R').join(' ')}] >>`));
  obj(3, () => poner('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'));
  obj(4, () => poner('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'));
  obj(5, () => { poner('<< /Title ('); poner(latin1(escPdf(titulo))); poner(') /Producer (AB Inoxidables - Estandar de modelos) >>'); });

  paginas.forEach((p, i) => {
    const r = plan[i];
    const xo = r.imgs.map((im) => `/${im.nombre} ${im.num} 0 R`).join(' ');
    obj(r.pag, () => poner(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4[0]} ${A4[1]}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${xo} >> >> /Contents ${r.cont} 0 R >>`));
    // contenido: las operaciones de texto llevan el texto en Latin-1
    const trozos = p.ops.map((op) => (typeof op === 'string' ? latin1(op + '\n') : concat([latin1(op.t), latin1(escPdf(op.s)), latin1(op.fin + '\n')])));
    const cont = concat(trozos);
    obj(r.cont, () => { poner(`<< /Length ${cont.length} >>\nstream\n`); poner(cont); poner('\nendstream'); });
    for (const im of r.imgs) {
      obj(im.num, () => {
        poner(`<< /Type /XObject /Subtype /Image /Width ${im.img.w} /Height ${im.img.h} /ColorSpace /DeviceRGB ` +
          `/BitsPerComponent 8 /Filter /DCTDecode /Length ${im.img.bytes.length} >>\nstream\n`);
        poner(im.img.bytes); poner('\nendstream');
      });
    }
  });

  const xref = largo, total = n;
  let tabla = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let k = 1; k < total; k++) tabla += String(offsets[k]).padStart(10, '0') + ' 00000 n \n';
  poner(tabla + `trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(partes, { type: 'application/pdf' });
}

function concat(arrs) {
  const out = new Uint8Array(arrs.reduce((a, b) => a + b.length, 0));
  let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}
