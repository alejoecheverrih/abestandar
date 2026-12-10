# Estándar de modelos · AB Inoxidables

Catálogo de productos estándar del taller. Cada producto tiene medidas que se ajustan, vista 3D, simulación en su espacio, PDF de vistas (simulación, isométrico, lados y planta) y DXF de corte por piezas para CorelDraw. Todo corre en el navegador: no hay servidor ni base de datos.

- **Producto actual:** pozuelo (`app/productos/pozuelo.js`).
- **Repositorio aparte** del sitio web (`abinoxidables`): otro ciclo de publicación, otra dirección y acceso solo con inicio de sesión.

## Carpetas

| Ruta | Qué es |
|---|---|
| `app/` | Lo que se publica. `index.html` + `app.js` (catálogo y ficha), `estandar.css`, `dxf.js`, `pdf.js`, `productos/`. |
| `app/visor/` | Visor 3D (three.js), incrustado en la ficha con `?embed=1` y manejado por `window.abVisor`. |
| `app/vendor/three/` | three.js 0.160.0 guardado aquí (sacado de npm), para no depender de otros dominios. |
| `app/fonts/`, `app/img/` | Fuentes y logos locales. |
| `app/_headers` | Cabeceras de seguridad y caché para Cloudflare. |
| `herramientas/servir.py` | Servidor de DEV con las mismas cabeceras. |
| `herramientas/hash_importmap.py` | Recalcula el hash del importmap en la CSP. |
| `publicar.sh` | Publica en QA o PROD. |

## Ambientes: DEV → QA → PROD (siempre en ese orden)

| Ambiente | Dirección | Cómo |
|---|---|---|
| DEV | http://localhost:8091 | `python3 herramientas/servir.py` |
| QA | https://qa.abinoxidables-estandar.pages.dev | `./publicar.sh qa` |
| PROD | https://estandar.abinoxidables.com | `./publicar.sh prod` (solo si es igual a lo que está en QA) |

## Seguridad

- **CSP estricta:** todo sale del mismo dominio (`'self'`). No hay CDN ni analítica. El único JS en línea es el importmap del visor, permitido por su hash. `publicar.sh` se niega si encuentra JS en línea o recursos de otros dominios.
- **Cabeceras:**
  - HSTS, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` sin cámara, micrófono ni ubicación.
  - COOP y CORP `same-origin`.
  - Contra marcos ajenos: `frame-ancestors 'self'` y `X-Frame-Options: SAMEORIGIN`.
- **Fuera de buscadores:** `X-Robots-Tag: noindex` y `robots.txt` que bloquea todo.
- **Acceso:** con Cloudflare Access (inicio de sesión por correo). Después de subir, `publicar.sh` revisa que la dirección pida inicio de sesión y avisa si no.
- **El visor solo abre incrustado:** si alguien entra a `visor/` directamente, lo devuelve al inicio.

## Primera publicación (una sola vez)

1. **Crear el proyecto en Cloudflare Pages:**
   `npx wrangler@4 pages project create abinoxidables-estandar --production-branch main`
2. **Dominio propio:** en Cloudflare → Workers & Pages → abinoxidables-estandar → Custom domains, agregar `estandar.abinoxidables.com`.
3. **Cloudflare Access** (Zero Trust → Access → Applications → Add → Self-hosted). Crea una aplicación con estos dominios:
   - `estandar.abinoxidables.com`
   - `abinoxidables-estandar.pages.dev`
   - `*.abinoxidables-estandar.pages.dev` (cubre QA y las vistas previas)

   Política **Allow** solo para los correos autorizados; método de inicio de sesión: código por correo (One-time PIN). Es gratis hasta 50 usuarios.
4. `./publicar.sh qa`, revisar, y después `./publicar.sh prod`.

## Agregar un producto

Copia `app/productos/pozuelo.js`. Cada producto define:

- `medidas`: mínimo, máximo y valor por defecto.
- `taller`: calibre, pestaña, etc.
- `modelo3d()`: el 3D en cm, con el formato del digitalizador.
- `piezas()`: láminas desarrolladas en mm, para el DXF.
- `simulaciones` y `escena()`.
- `ficha()`: datos que se muestran.

Después regístralo en `PRODUCTOS` de `app/app.js`.
