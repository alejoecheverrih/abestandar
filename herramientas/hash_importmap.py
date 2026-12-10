#!/usr/bin/env python3
"""Recalcula el hash del importmap de visor/index.html y lo pone en la CSP de app/_headers.
Córrelo si cambias el importmap; si no, el navegador lo bloquea y el 3D no carga."""
import base64, hashlib, re
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / 'app'
html = (APP / 'visor/index.html').read_text()
im = re.search(r'<script type="importmap">(.*?)</script>', html, re.S).group(1)
h = base64.b64encode(hashlib.sha256(im.encode()).digest()).decode()
reglas = (APP / '_headers').read_text()
nuevas = re.sub(r"script-src 'self' 'sha256-[^']+'", f"script-src 'self' 'sha256-{h}'", reglas)
(APP / '_headers').write_text(nuevas)
print(('Actualizado' if nuevas != reglas else 'Sin cambios') + f': sha256-{h}')
