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
- El descuento por doblez es provisional (fórmula con K 0,44) hasta tener el valor de la dobladora del taller.
- Identidad visual del sitio:
  - Colores: grafito, grises fríos y azul acero `#1f4f8f`.
  - Fuentes: Bricolage Grotesque, Manrope y DM Mono.
  - Botones de 3px de radio.
