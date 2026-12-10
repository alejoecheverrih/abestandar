#!/bin/bash
# Publica app/ (el Estándar de modelos) en Cloudflare Pages, siempre en orden DEV → QA → PROD.
#
#   DEV  = este Mac: python3 herramientas/servir.py → http://localhost:8091 (con las mismas cabeceras de seguridad)
#   QA   = ./publicar.sh qa    → https://qa.abinoxidables-estandar.pages.dev (rama "qa")
#   PROD = ./publicar.sh prod  → https://estandar.abinoxidables.com (rama "main")
#
# PROD solo acepta exactamente lo mismo que se subió a QA. Antes de subir revisa que no haya JS en línea sin
# su hash en la CSP; después de subir revisa que la dirección pida inicio de sesión (Cloudflare Access).
# Cada subida queda como commit con etiqueta qa-AAAA-MM-DD o prod-AAAA-MM-DD y se envía a GitHub.
set -euo pipefail

cd "$(dirname "$0")"
PROYECTO="abinoxidables-estandar"
PROD_URL="https://estandar.abinoxidables.com"
QA_URL="https://qa.$PROYECTO.pages.dev"
MARCA_QA=".publicacion/qa.sha"

AMBIENTE="${1:-}"
case "$AMBIENTE" in
  qa)   RAMA="qa";   URL="$QA_URL" ;;
  prod) RAMA="main"; URL="$PROD_URL" ;;
  *) echo "Uso: ./publicar.sh qa | prod   (el orden siempre es DEV → QA → PROD)"; exit 1 ;;
esac

find app -name '.DS_Store' -delete

# 1. Seguridad antes de subir
#    - el hash del importmap en la CSP tiene que coincidir con el del visor
python3 herramientas/hash_importmap.py | grep -q 'Sin cambios' || { echo "✋ El hash del importmap cambió y ya se actualizó en app/_headers. Revísalo en DEV y vuelve a correr."; exit 1; }
#    - nada de <script> en línea fuera del importmap, ni manejadores onclick="…", ni recursos de otros dominios
if grep -RInE '<script>|<script type="module">|<script type="text/javascript">| on[a-z]+="' app --include='*.html' >/dev/null; then
  echo "✋ Hay JavaScript en línea en algún .html (la CSP lo bloquearía):"; grep -RInE '<script>|<script type="module">| on[a-z]+="' app --include='*.html'; exit 1
fi
if grep -RInE '(src|href)="https?://' app --include='*.html' >/dev/null; then
  echo "✋ Hay recursos de otros dominios en algún .html:"; grep -RInE '(src|href)="https?://' app --include='*.html'; exit 1
fi

# 2. QA antes que PROD
huella() { (cd app && find . -type f -print0 | sort -z | xargs -0 shasum -a 256) | shasum -a 256 | cut -d' ' -f1; }
ACTUAL="$(huella)"
if [ "$AMBIENTE" = "prod" ]; then
  if [ ! -f "$MARCA_QA" ] || [ "$(cat "$MARCA_QA")" != "$ACTUAL" ]; then
    echo "✋ No se sube a PROD: app/ no es lo mismo que está en QA."
    echo "   Primero ./publicar.sh qa, revísalo en $QA_URL y después ./publicar.sh prod"
    exit 1
  fi
fi

# 3. Subir
echo "Publicando app/ en $(echo "$AMBIENTE" | tr a-z A-Z) → $URL (proyecto $PROYECTO, rama $RAMA)…"
npx --yes wrangler@4 pages deploy app --project-name "$PROYECTO" --branch "$RAMA" --commit-dirty=true
if [ "$AMBIENTE" = "qa" ]; then mkdir -p .publicacion; echo "$ACTUAL" > "$MARCA_QA"; fi

# 4. Debe pedir inicio de sesión: sin Cloudflare Access, cualquiera con el enlace entraría
sleep 5
CODIGO="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$URL/" || true)"
case "$CODIGO" in
  30[1-8]*cloudflareaccess.com*|401*|403*) echo "🔒 $URL pide inicio de sesión (Cloudflare Access)." ;;
  *) echo "⚠️  $URL respondió \"$CODIGO\" sin pedir inicio de sesión. Configura Cloudflare Access (README.md, paso 3) antes de compartir el enlace." ;;
esac
echo "✅ Publicado en $(echo "$AMBIENTE" | tr a-z A-Z): $URL"

# 5. Versión por fecha en git (y a GitHub si hay "origin"). Si falla, la publicación ya quedó hecha.
if git rev-parse --git-dir >/dev/null 2>&1; then
  HOY="$(date +%Y-%m-%d)"
  git add -A
  git commit -q -m "$(echo "$AMBIENTE" | tr a-z A-Z) $(date '+%Y-%m-%d %H:%M')" || true
  ETIQUETA="$AMBIENTE-$HOY"; N=2
  while git rev-parse -q --verify "refs/tags/$ETIQUETA" >/dev/null; do ETIQUETA="$AMBIENTE-$HOY-$N"; N=$((N+1)); done
  git tag -a "$ETIQUETA" -m "Publicado en $URL"
  echo "🏷  Versión guardada: $ETIQUETA"
  if git remote get-url origin >/dev/null 2>&1; then
    git push -q origin HEAD --follow-tags && echo "☁️  Enviada a GitHub" || echo "⚠️  No se pudo enviar a GitHub; quedó en este Mac (git push --follow-tags)"
  fi
fi
