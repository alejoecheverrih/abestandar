# CLAUDE.md

Estándar de modelos de AB Inoxidables (taller de acero inoxidable en Medellín). Todo va en español: respuestas, textos, comentarios y documentación. Ver `README.md` para carpetas, seguridad y publicación.

- Sitio estático sin build ni npm: `app/` se publica tal cual en Cloudflare Pages (proyecto `abinoxidables-estandar`).
- DEV: `python3 herramientas/servir.py` (puerto 8091, con las cabeceras de `app/_headers`).
  - Si algo no carga, revisa la consola: puede ser la CSP.
- DEV → QA → PROD, siempre en ese orden, con `./publicar.sh qa|prod`. No publicar si el usuario no lo pide.
- No hacer commits ni push por fuera de `publicar.sh`, salvo que el usuario lo pida.
- Seguridad:
  - No agregar JS en línea ni recursos de otros dominios.
  - Si cambias el importmap de `app/visor/index.html`, corre `python3 herramientas/hash_importmap.py`.
- Unidades:
  - 3D en cm, con z hacia arriba (formato del digitalizador del repositorio `abinoxidables`).
  - DXF en mm, versión R12, con capas CORTE (color 7, continua), DOBLEZ (color 1 rojo, CENTER: trazo y punto, como los planos del taller) y TEXTO. Los textos van en ASCII.
- El visor tiene despiece (`abVisor.despiece(f)`): cada pieza se aleja del centro; las cotas se ocultan mientras está despiezado.
- Pozuelo, regla del taller (`app/productos/pozuelo.js`). Las medidas son por dentro y la caída es de 6 cm:
  - Lámina: (largo + 2·profundo − caída) × (ancho + 2·profundo − caída).
  - Marca de esquina, desde cada esquina y en cada borde: (lámina − (medida − 1)) / 2, que da profundo − 2,5. Entre marcas queda la medida menos 1 cm.
  - Desde cada marca sale una línea roja hasta el punto (profundo − 0,5) × (profundo − 0,5).
  - Ejemplos:
    - 50 × 40 × 20: lámina 84 × 74, marca 17,5, punto 19,5.
    - Largo 60 y profundo 18: lámina 90, marca 15,5, punto 17,5.
  - El desagüe es siempre de Ø 8,3 cm, al centro. No lleva pestaña.
  - El DXF solo lleva lo de la lámina: contorno y desagüe (corte) y las líneas rojas. Las referencias no van.
  - El 3D usa las medidas del cliente, no la lámina.
- Lámina, debajo de las medidas en el panel: tipo (satinada u opaca, `ACABADOS`) y calibre (solo 20, 18 y 16, `CALIBRES`), ambos en `app/productos/comun.js`. Van en la URL como `acab` y `cal`. La opaca se ve mate en el 3D (`inox-opaco`).
- Láminas comerciales para la sugerencia de corte (`app/laminas.js`):
  - 4 × 8 pies = 1,22 × 2,44 m;
  - 5 × 10 pies = 1,52 × 3,05 m.
  - Se acomoda en cuadrícula con 3 mm entre piezas y se recomienda la lámina que menos desperdicia.
- El descuento por doblez es provisional (fórmula con K 0,44) hasta tener el valor de la dobladora del taller.
- Identidad visual del sitio:
  - Colores: grafito, grises fríos y azul acero `#1f4f8f`.
  - Fuentes: Bricolage Grotesque, Manrope y DM Mono.
  - Botones de 3px de radio.
