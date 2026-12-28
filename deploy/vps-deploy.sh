#!/usr/bin/env bash
set -euo pipefail

# Déploiement simple du portail HUMANET sur un VPS Ubuntu/Debian.
# Usage : sudo bash deploy/vps-deploy.sh
# Options (variables d'environnement) :
#   APP_DIR=/opt/humanet
#   PORT=3000
#   LETSENCRYPT_EMAIL=admin@exemple.org   (optionnel : active HTTPS avec certbot)

APP_DIR="${APP_DIR:-/opt/humanet}"
SERVICE_NAME="humanet"
SERVICE_USER="humanet"
NODE_MIN_MAJOR=22
NODE_MIN_MINOR=18
NODE_INSTALL_MAJOR=24
PNPM_VERSION="12.31.0"

log() { printf '\n==> %s\n' "$*"; }
fail() { printf 'ERREUR : %s\n' "$*" >&2; exit 1; }

if [[ ${EUID} -ne 0 ]]; then
  fail "Exécutez ce script avec sudo : sudo bash deploy/vps-deploy.sh"
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

LOG_ENV="${SOURCE_DIR}/.env.production"
if [[ ! -f "${LOG_ENV}" && -f "${APP_DIR}/.env.production" ]]; then
  LOG_ENV="${APP_DIR}/.env.production"
fi
if [[ ! -f "${LOG_ENV}" ]]; then
  cp "${SOURCE_DIR}/.env.example" "${SOURCE_DIR}/.env.production"
  chmod 600 "${SOURCE_DIR}/.env.production"
  fail "Le fichier ${SOURCE_DIR}/.env.production vient d'être créé. Renseignez APP_URL, SUPABASE_URL, SUPABASE_ANON_KEY et PORTAL_SIGNING_SECRET, puis relancez le script."
fi

set -a
# shellcheck disable=SC1090
source "${LOG_ENV}"
set +a

PORT="${PORT:-3000}"
for name in APP_URL SUPABASE_URL SUPABASE_ANON_KEY PORTAL_SIGNING_SECRET; do
  [[ -n "${!name:-}" ]] || fail "${name} est manquant dans .env.production."
done
[[ "${PORTAL_SIGNING_SECRET}" =~ ^[a-f0-9]{64}$ ]] || fail "PORTAL_SIGNING_SECRET doit contenir 64 caractères hexadécimaux minuscules."
[[ "${APP_URL}" =~ ^https?://[^/]+$ ]] || fail "APP_URL doit être une origine exacte, sans chemin ni barre finale (par exemple https://humanet.example.org)."
[[ "${APP_URL}" != *localhost* && "${APP_URL}" != *127.0.0.1* ]] || fail "APP_URL doit être l'adresse publique du VPS, pas localhost."

log "Installation des prérequis système"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends curl ca-certificates nginx rsync

node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  local version major minor
  version="$(node -v)"
  version="${version#v}"
  major="${version%%.*}"
  minor="${version#*.}"
  minor="${minor%%.*}"
  (( major > NODE_MIN_MAJOR || (major == NODE_MIN_MAJOR && minor >= NODE_MIN_MINOR) ))
}

if ! node_ok; then
  log "Installation de Node.js ${NODE_INSTALL_MAJOR}.x"
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_INSTALL_MAJOR}.x" -o /tmp/nodesource_setup.sh
  bash /tmp/nodesource_setup.sh
  apt-get install -y nodejs
fi

NODE_BIN="$(command -v node)"
NODE_FLAGS=""
NODE_VERSION="$(node -v)"
NODE_VERSION="${NODE_VERSION#v}"
NODE_MAJOR="${NODE_VERSION%%.*}"
NODE_MINOR="${NODE_VERSION#*.}"
NODE_MINOR="${NODE_MINOR%%.*}"
if (( NODE_MAJOR == 22 && NODE_MINOR < 18 )); then
  NODE_FLAGS="--experimental-strip-types"
fi

log "Activation de pnpm"
corepack enable
corepack prepare "pnpm@${PNPM_VERSION}" --activate || npm install -g "pnpm@${PNPM_VERSION}"
PNPM_BIN="$(command -v pnpm)" || fail "pnpm n'a pas pu être installé."

log "Copie du projet dans ${APP_DIR}"
mkdir -p "${APP_DIR}"
if [[ "${SOURCE_DIR}" != "${APP_DIR}" ]]; then
  rsync -a --delete \
    --exclude node_modules --exclude .git --exclude dist \
    --exclude .env.production --exclude .env.local \
    "${SOURCE_DIR}/" "${APP_DIR}/"
fi
if [[ "${LOG_ENV}" != "${APP_DIR}/.env.production" ]]; then
  cp "${LOG_ENV}" "${APP_DIR}/.env.production"
fi
chmod 600 "${APP_DIR}/.env.production"

log "Installation des dépendances et compilation"
cd "${APP_DIR}"
"${PNPM_BIN}" install --frozen-lockfile
"${PNPM_BIN}" build

if ! id "${SERVICE_USER}" >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin "${SERVICE_USER}"
fi
chown -R "${SERVICE_USER}:${SERVICE_USER}" "${APP_DIR}"

log "Création du service systemd"
cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<EOF
[Unit]
Description=HUMANET FOUNDATION - portail membre
After=network.target

[Service]
Type=simple
User=${SERVICE_USER}
Group=${SERVICE_USER}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${APP_DIR}/.env.production
Environment=NODE_ENV=production
ExecStart=${NODE_BIN} ${NODE_FLAGS} server/index.ts
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true

[Install]
WantedBy=multi-user.target
EOF

log "Configuration de Nginx"
SERVER_NAME="$(printf '%s' "${APP_URL}" | sed -E 's#^https?://##; s#[:/].*$##')"
cat > "/etc/nginx/sites-available/${SERVICE_NAME}" <<EOF
server {
  listen 80;
  listen [::]:80;
  server_name ${SERVER_NAME};

  location / {
    proxy_pass http://127.0.0.1:${PORT};
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_read_timeout 30s;
  }
}
EOF
ln -sf "/etc/nginx/sites-available/${SERVICE_NAME}" "/etc/nginx/sites-enabled/${SERVICE_NAME}"
if [[ -L /etc/nginx/sites-enabled/default ]]; then
  rm -f /etc/nginx/sites-enabled/default
fi
nginx -t
systemctl enable nginx
systemctl reload nginx || systemctl restart nginx

if [[ -n "${LETSENCRYPT_EMAIL:-}" ]]; then
  log "Activation de HTTPS avec Let's Encrypt"
  apt-get install -y certbot python3-certbot-nginx
  certbot --nginx -d "${SERVER_NAME}" --non-interactive --agree-tos -m "${LETSENCRYPT_EMAIL}" --redirect
elif [[ "${APP_URL}" == https://* ]]; then
  printf '\nNote HTTPS : APP_URL utilise https://. Pour activer le certificat, relancez avec LETSENCRYPT_EMAIL=vous@exemple.org.\n'
fi

log "Démarrage du service"
systemctl daemon-reload
systemctl enable "${SERVICE_NAME}"
systemctl restart "${SERVICE_NAME}"
sleep 2
systemctl --no-pager --full status "${SERVICE_NAME}" || true

log "Déploiement terminé"
cat <<EOF
Vérifiez la configuration : curl "${APP_URL}/api/portal?action=config"

Avant d'ouvrir le portail :
1. Appliquez dans l'ordre toutes les migrations Supabase, y compris 20261123000000_network_badges.sql.
2. Configurez Supabase Auth : confirmation d'adresse obligatoire, mot de passe de 12 caractères,
   et ajoutez à la liste blanche les URL :
   ${APP_URL}/api/confirm
   ${APP_URL}/api/confirm?flow=recovery
3. Renseignez private.portal_settings (URL des documents, versions, signing_secret, is_open=true).
4. Mettez PORTAL_ENABLED=true et PORTAL_READINESS_CONFIRMED=true dans ${APP_DIR}/.env.production.
5. Redémarrez le service : systemctl restart ${SERVICE_NAME}

Service : systemctl status ${SERVICE_NAME}
Journaux : journalctl -u ${SERVICE_NAME} -f
EOF
