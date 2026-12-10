/* AB Inoxidables · Ambientación del visor 3D.
   Arma alrededor del producto una cocina industrial: piso de baldosa antideslizante, paredes con
   azulejo tipo metro y, en la pared izquierda, una ventana de despacho hacia el restaurante, donde
   se ven dos mesas con sillas y lámparas colgantes.
   Todo se dibuja en el navegador (texturas en canvas): no descarga imágenes, así funciona sin internet
   y también dentro del HTML para compartir.

   Uso: crearAmbiente(caja)
   - caja: THREE.Box3 del producto en coordenadas de mundo (metros, y arriba; el frente mira a +z).
   Devuelve un THREE.Group listo para agregar a la escena. */
import * as THREE from 'three';

function azar(semilla) { let s = semilla; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function lienzo(px, dibujar) {
  const c = document.createElement('canvas'); c.width = c.height = px;
  dibujar(c.getContext('2d'), px);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/* Baldosas en una textura que representa 60 × 60 cm. */
function baldosas({ cols, filas, base, junta, trabado, variacion, semilla }) {
  return lienzo(1024, (g, n) => {
    const r = azar(semilla), w = n / cols, h = n / filas, j = Math.max(3, n / 220);
    g.fillStyle = junta; g.fillRect(0, 0, n, n);
    for (let f = 0; f < filas; f++) {
      const off = trabado && f % 2 ? w / 2 : 0;
      for (let k = -1; k <= cols; k++) {
        const x = k * w + off, y = f * h, v = (r() - 0.5) * variacion;
        g.fillStyle = `hsl(${base[0]} ${base[1]}% ${base[2] + v}%)`;
        g.fillRect(x + j / 2, y + j / 2, w - j, h - j);
        // brillo suave arriba de cada pieza
        const gr = g.createLinearGradient(0, y, 0, y + h);
        gr.addColorStop(0, 'rgba(255,255,255,.10)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(x + j / 2, y + j / 2, w - j, h - j);
      }
    }
  });
}

function conRepeticion(tex, ancho, alto, modulo = 0.6) {
  const t = tex.clone(); t.needsUpdate = true;
  t.repeat.set(ancho / modulo, alto / modulo);
  return t;
}

export function crearAmbiente(caja) {
  const g = new THREE.Group(); g.name = 'ambiente';
  const piso = caja.min.y, atras = caja.min.z - 0.02;
  const ancho = caja.max.x - caja.min.x, alto = caja.max.y - caja.min.y, fondoProd = caja.max.z - caja.min.z;
  const cx = (caja.min.x + caja.max.x) / 2;
  const xIzq = caja.min.x - 1.3, xDer = caja.max.x + 2.6, W = xDer - xIzq, D = 5.5, H = 2.8, ZOC = 1.8;

  const inox = new THREE.MeshStandardMaterial({ color: 0xc9d0d5, metalness: 0.9, roughness: 0.3 });
  const texPiso = baldosas({ cols: 2, filas: 2, base: [30, 6, 48], junta: '#5b5853', trabado: false, variacion: 6, semilla: 7 });
  const texAzulejo = baldosas({ cols: 4, filas: 8, base: [45, 12, 95], junta: '#cbc7bf', trabado: true, variacion: 2.5, semilla: 3 });
  const pintura = new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.95 });

  const plano = (w, h, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.receiveShadow = true; return m; };

  // Piso
  const suelo = plano(W, D, new THREE.MeshStandardMaterial({ map: conRepeticion(texPiso, W, D), roughness: 0.85 }));
  suelo.rotation.x = -Math.PI / 2; suelo.position.set(xIzq + W / 2, piso, atras + D / 2);
  g.add(suelo);

  // Pared del fondo (azulejo abajo, pintura arriba). Los planos solo se ven desde adentro, así la cámara puede mirar desde atrás.
  const fondoAz = plano(W, ZOC, new THREE.MeshStandardMaterial({ map: conRepeticion(texAzulejo, W, ZOC), roughness: 0.22, metalness: 0.02 }));
  fondoAz.position.set(xIzq + W / 2, piso + ZOC / 2, atras);
  const fondoPin = plano(W, H - ZOC, pintura); fondoPin.position.set(xIzq + W / 2, piso + ZOC + (H - ZOC) / 2, atras);
  g.add(fondoAz, fondoPin);

  // Pared izquierda con ventana de despacho hacia el restaurante.
  // Se arma con formas (ShapeGeometry): sus UV van en metros, así el azulejo conserva su módulo de 60 cm.
  const zV = atras + 1.95, anV = 2.0, yV0 = 0.85, yV1 = 2.1;            // centro, ancho y alturas de la ventana
  const u0 = (atras + D) - (zV + anV / 2), u1 = u0 + anV;               // en la pared, u corre de adelante (0) hacia atrás (D)
  const forma = (pts) => new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v)));
  const texAzM = texAzulejo.clone(); texAzM.needsUpdate = true; texAzM.repeat.set(1 / 0.6, 1 / 0.6);
  const azulejoM = new THREE.MeshStandardMaterial({ map: texAzM, roughness: 0.22, metalness: 0.02 });
  const paredIzq = (pts, mat) => {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(forma(pts)), mat);
    m.rotation.y = Math.PI / 2; m.position.set(xIzq, piso, atras + D); m.receiveShadow = true; return m;
  };
  g.add(paredIzq([[0, 0], [D, 0], [D, ZOC], [u1, ZOC], [u1, yV0], [u0, yV0], [u0, ZOC], [0, ZOC]], azulejoM));
  g.add(paredIzq([[0, ZOC], [u0, ZOC], [u0, yV1], [u1, yV1], [u1, ZOC], [D, ZOC], [D, H], [0, H]], pintura));

  // Marco de inox con espesor de muro y mesón de despacho que sale a los dos lados
  const muro = 0.14, xM = xIzq - muro / 2;
  const marco = (sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), inox); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); };
  marco(muro, 0.03, anV, xM, piso + yV1 + 0.015, zV);                     // dintel
  marco(muro, yV1 - yV0, 0.03, xM, piso + (yV0 + yV1) / 2, zV - anV / 2 - 0.015);
  marco(muro, yV1 - yV0, 0.03, xM, piso + (yV0 + yV1) / 2, zV + anV / 2 + 0.015);
  marco(0.62, 0.03, anV + 0.1, xIzq + 0.03, piso + yV0 - 0.015, zV);       // mesón de despacho
  const loza = new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.3 });
  for (const [dz, n] of [[-0.45, 3], [0.35, 1]]) {                          // platos esperando salir
    for (let k = 0; k < n; k++) {
      const plato = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.02, 40), loza);
      plato.position.set(xIzq + 0.05, piso + yV0 + 0.01 + k * 0.022, zV + dz); plato.castShadow = true; g.add(plato);
    }
  }

  // Guardaescoba de inox
  const zocalo = new THREE.Mesh(new THREE.BoxGeometry(W, 0.1, 0.01), inox); zocalo.position.set(xIzq + W / 2, piso + 0.05, atras + 0.005);
  const zocaloI = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.1, D), inox); zocaloI.position.set(xIzq + 0.005, piso + 0.05, atras + D / 2);
  g.add(zocalo, zocaloI);

  // ---------- Restaurante, del otro lado de la ventana ----------
  const R = 4.2, xR = xIzq - muro - R;                                     // fondo del salón
  const texMadera = lienzo(1024, (c, n) => {
    const r = azar(11), filas = 8, h = n / filas;
    for (let f = 0; f < filas; f++) {
      let x = -r() * n * 0.5;
      while (x < n) {
        const l = n * (0.35 + r() * 0.4), v = (r() - 0.5) * 8;
        c.fillStyle = `hsl(28 42% ${38 + v}%)`; c.fillRect(x, f * h, l, h);
        c.strokeStyle = 'rgba(40,22,10,.35)'; c.lineWidth = 3; c.strokeRect(x, f * h, l, h);
        for (let k = 0; k < 5; k++) { c.strokeStyle = `rgba(60,35,15,${0.08 + r() * 0.1})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, f * h + r() * h); c.lineTo(x + l, f * h + r() * h); c.stroke(); }
        x += l;
      }
    }
  });
  const madera = new THREE.MeshStandardMaterial({ map: conRepeticion(texMadera, D, R, 1.6), roughness: 0.6 });
  const pisoR = plano(R, D, madera); pisoR.rotation.x = -Math.PI / 2; pisoR.material.map.repeat.set(R / 1.6, D / 1.6);
  pisoR.position.set(xR + R / 2, piso, atras + D / 2); g.add(pisoR);
  const terracota = new THREE.MeshStandardMaterial({ color: 0xb5674a, roughness: 0.9 });
  const crema = new THREE.MeshStandardMaterial({ color: 0xeee3d0, roughness: 0.95 });
  const fondoR = plano(D, H, terracota); fondoR.rotation.y = Math.PI / 2; fondoR.position.set(xR, piso + H / 2, atras + D / 2); g.add(fondoR);
  const atrasR = plano(R, H, crema); atrasR.position.set(xR + R / 2, piso + H / 2, atras); g.add(atrasR);
  // cuadro en la pared del fondo
  const cuadro = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.6, 0.9), new THREE.MeshStandardMaterial({ color: 0x1b1f22, roughness: 0.5 }));
  cuadro.position.set(xR + 0.016, piso + 1.65, zV); g.add(cuadro);
  const lamina = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), new THREE.MeshStandardMaterial({ color: 0xd9b26f, roughness: 0.8 }));
  lamina.rotation.y = Math.PI / 2; lamina.position.set(xR + 0.033, piso + 1.65, zV); g.add(lamina);

  const metalNegro = new THREE.MeshStandardMaterial({ color: 0x1d2024, metalness: 0.6, roughness: 0.45 });
  const tapaMesa = new THREE.MeshStandardMaterial({ map: conRepeticion(texMadera, 0.8, 0.8, 1.6), roughness: 0.45 });
  const bloque = (sx, sy, sz, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
  const silla = (x, z, mira) => {                                          // mira: +1 o -1 en z, hacia la mesa
    const s = new THREE.Group();
    s.add(bloque(0.42, 0.04, 0.42, tapaMesa, 0, 0.46, 0));
    s.add(bloque(0.42, 0.42, 0.03, tapaMesa, 0, 0.7, -0.2 * mira));
    for (const [a, b] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) s.add(bloque(0.025, 0.46, 0.025, metalNegro, a, 0.23, b));
    s.position.set(x, piso, z); g.add(s);
  };
  const mesa = (x, z) => {
    g.add(bloque(0.8, 0.035, 0.8, tapaMesa, x, piso + 0.75, z));
    for (const [a, b] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) g.add(bloque(0.035, 0.73, 0.035, metalNegro, x + a, piso + 0.365, z + b));
    silla(x, z - 0.62, 1); silla(x, z + 0.62, -1);
    // lámpara colgante encima
    const yL = piso + 1.75;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, H - (yL - piso)), metalNegro); cable.position.set(x, yL + (H - (yL - piso)) / 2, z);
    const pantalla = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.16, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x1d2024, metalness: 0.5, roughness: 0.4, side: THREE.DoubleSide }));
    pantalla.position.set(x, yL, z);
    const bombillo = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffc77a, emissiveIntensity: 2.5 }));
    bombillo.position.set(x, yL - 0.07, z);
    const luz = new THREE.PointLight(0xffc98a, 1.2, 3.2, 2); luz.position.set(x, yL - 0.12, z);
    g.add(cable, pantalla, bombillo, luz);
  };
  mesa(xIzq - 1.35, zV - 0.55);
  mesa(xIzq - 2.85, zV + 0.85);
  // planta en la esquina del salón
  const matera = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.45, 32), new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.7 }));
  matera.position.set(xR + 0.35, piso + 0.225, atras + 0.4); matera.castShadow = true;
  const follaje = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.85, flatShading: true }));
  follaje.position.set(xR + 0.35, piso + 0.85, atras + 0.4); follaje.scale.set(1, 1.25, 1); follaje.castShadow = true;
  g.add(matera, follaje);

  return g;
}
