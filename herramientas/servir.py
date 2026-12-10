#!/usr/bin/env python3
"""Servidor de DEV del Estándar de modelos: sirve app/ con las mismas cabeceras de seguridad de app/_headers,
para ver en este Mac lo que va a pasar en Cloudflare (si la CSP bloquea algo, sale en la consola del navegador).

Uso: python3 herramientas/servir.py [puerto]     (por defecto 8091, solo en este Mac)
     python3 herramientas/servir.py 8091 --red    (también desde el celular, en la misma red Wi-Fi)

En local quita HSTS y upgrade-insecure-requests, que solo tienen sentido con https."""
import functools, http.server, sys
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / 'app'


def leer_reglas():
    reglas, actual = [], None
    for linea in (APP / '_headers').read_text().splitlines():
        if not linea.strip() or linea.lstrip().startswith('#'):
            continue
        if not linea.startswith((' ', '\t')):
            actual = (linea.strip(), []); reglas.append(actual)
        elif actual:
            k, v = linea.strip().split(':', 1); actual[1].append((k.strip(), v.strip()))
    return reglas


def coincide(patron, ruta):
    return ruta.startswith(patron[:-1]) if patron.endswith('*') else ruta == patron


class Manejador(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        ruta = self.path.split('?')[0]
        for patron, cabeceras in leer_reglas():
            if coincide(patron, ruta):
                for k, v in cabeceras:
                    if k.lower() == 'strict-transport-security':
                        continue
                    if k.lower() == 'content-security-policy':
                        v = v.replace('; upgrade-insecure-requests', '')
                    self.send_header(k, v)
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def send_error(self, code, message=None, explain=None):
        if code == 404 and (APP / '404.html').exists():
            cuerpo = (APP / '404.html').read_bytes()
            self.send_response(404); self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(cuerpo))); self.end_headers(); self.wfile.write(cuerpo)
        else:
            super().send_error(code, message, explain)


if __name__ == '__main__':
    puerto = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 8091
    host = '0.0.0.0' if '--red' in sys.argv else '127.0.0.1'
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    srv = http.server.ThreadingHTTPServer((host, puerto), functools.partial(Manejador, directory=str(APP)))
    print(f'Estándar de modelos en http://localhost:{puerto}/ (cabeceras de app/_headers)', flush=True)
    srv.serve_forever()
