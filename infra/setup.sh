#!/usr/bin/env bash
# =============================================================================
# setup.sh - sets up ABA on a new laptop, or checks an existing setup (FR9).
# Run inside WSL Ubuntu, from the repo:   bash infra/setup.sh
#
# It never overwrites a secret or setting that already exists, so it is safe
# to run again at any time. What it does, in order:
#   1. checks the tools: git, Node 24+, pnpm, openssl, python3, curl, and
#      Docker reachable without sudo;
#   2. creates infra/.env (database password) if missing;
#   3. runs the Hermes setup wizard if Hermes has no model yet (this is where
#      the OpenRouter key and the model are entered) and turns on its API;
#   4. copies the ABA skills, starts the database and Hermes, sets the Hermes
#      options ABA needs, and installs the persona files (FR8);
#   5. creates apps/api/.env with random secrets if missing;
#   6. installs packages, prepares the database tables and builds edit mode.
# =============================================================================
set -uo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA="$HOME/aba-data"
HERMES_DIR="$DATA/hermes"
COMPOSE=(docker compose -f "$REPO/infra/compose.yml")
MODEL="google/gemma-4-31b-it"

# ----- Output helpers -----
ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
info() { printf '  - %s\n' "$*"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*"; }
bad()  { printf '  \033[31m✗\033[0m %s\n' "$*"; }
step() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die()  { bad "$*"; exit 1; }

# Reads KEY from a KEY=value file (empty if missing).
read_key() { [ -f "$2" ] && grep -m1 "^$1=" "$2" | cut -d= -f2- || true; }
# Adds KEY=value to a file only if KEY is not there yet.
add_key() { grep -q "^$1=" "$3" 2>/dev/null || printf '%s=%s\n' "$1" "$2" >> "$3"; }

# =============================================================================
step "1. Checking the tools"
# =============================================================================
missing=0
need() { # need <command> <how to fix>
  if command -v "$1" >/dev/null 2>&1; then ok "$1 found"; else bad "$1 is missing. $2"; missing=1; fi
}
[ "$(id -u)" -eq 0 ] && die "Do not run this as root or with sudo. Run it as your normal Ubuntu user."
grep -qi microsoft /proc/version 2>/dev/null || warn "This does not look like WSL. ABA is tested on WSL Ubuntu."
case "$REPO" in /mnt/*) warn "The repo is on the Windows drive ($REPO). Clone it inside WSL (~/aba-poc) for speed.";; esac

need git     "Install it: sudo apt install -y git"
need curl    "Install it: sudo apt install -y curl"
need openssl "Install it: sudo apt install -y openssl"
need python3 "Install it: sudo apt install -y python3"
need node    "Install Node 24 inside Ubuntu (not Windows): curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash - && sudo apt install -y nodejs"
need pnpm    "Install it: sudo corepack enable && corepack prepare pnpm@12.18.0 --activate"
need docker  "Open Docker Desktop > Settings > Resources > WSL integration, turn on Ubuntu, then restart Ubuntu."

if command -v node >/dev/null 2>&1; then
  major="$(node -p 'process.versions.node.split(".")[0]')"
  if [ "$major" -ge 24 ]; then ok "Node $(node -v)"; else bad "Node $(node -v) is too old; ABA needs Node 24."; missing=1; fi
  case "$(command -v node)" in /mnt/*) bad "node is the Windows one ($(command -v node)). Install Node inside Ubuntu."; missing=1;; esac
fi
if command -v docker >/dev/null 2>&1; then
  if docker info >/dev/null 2>&1; then
    ok "Docker is running and usable without sudo"
  elif [ -S /var/run/docker.sock ] && ! [ -w /var/run/docker.sock ]; then
    bad "Docker needs sudo. Fix: sudo usermod -aG docker \$USER, then in PowerShell: wsl -t Ubuntu, and open Ubuntu again."; missing=1
  else
    bad "Docker is not running. Start Docker Desktop and wait until it says 'Engine running'."; missing=1
  fi
fi
[ "$(id -u)" -ne 1000 ] && warn "Your user id is $(id -u), but Hermes runs as 1000 (infra/compose.yml). File permissions in ~/aba-data may fail."
[ "$missing" -eq 0 ] || die "Fix the items marked ✗ above, then run this script again."

# =============================================================================
step "2. Database password (infra/.env)"
# =============================================================================
if [ -n "$(read_key DB_PASSWORD "$REPO/infra/.env")" ]; then
  ok "infra/.env already has DB_PASSWORD (kept)"
else
  add_key DB_PASSWORD "$(openssl rand -hex 24)" "$REPO/infra/.env"
  chmod 600 "$REPO/infra/.env"
  ok "Created infra/.env with a random DB_PASSWORD"
fi
mkdir -p "$HERMES_DIR" "$DATA/workspaces" "$DATA/trash"
ok "Folders ready in $DATA"

# =============================================================================
step "3. Hermes: model, OpenRouter key and API"
# =============================================================================
image="$(sed -n 's/^ *image: *\(nousresearch[^ ]*\).*/\1/p' "$REPO/infra/compose.yml" | head -1)"
if grep -q "^model:" "$HERMES_DIR/config.yaml" 2>/dev/null && [ -n "$(read_key OPENROUTER_API_KEY "$HERMES_DIR/.env")" ]; then
  ok "Hermes already has a model and an OpenRouter key (kept)"
else
  info "Hermes is not set up yet. Starting its setup wizard:"
  info "choose 'own API key', then OpenRouter, paste your key, and enter the model $MODEL"
  [ -t 0 ] || die "The wizard needs a terminal. Run this script directly in Ubuntu, not through a pipe."
  docker run -it --rm -e PUID=1000 -e PGID=1000 -v "$HERMES_DIR:/opt/data" "$image" setup \
    || die "The Hermes wizard did not finish. Run this script again to retry."
  grep -q "^model:" "$HERMES_DIR/config.yaml" 2>/dev/null || die "The wizard finished without a model. Run this script again."
  ok "Hermes wizard finished"
fi
touch "$HERMES_DIR/.env"
add_key API_SERVER_ENABLED true "$HERMES_DIR/.env"
add_key API_SERVER_HOST 0.0.0.0 "$HERMES_DIR/.env"
add_key API_SERVER_KEY "$(openssl rand -hex 32)" "$HERMES_DIR/.env"
ok "Hermes API is turned on (its key is in ~/aba-data/hermes/.env)"

# =============================================================================
step "4. Skills, containers, Hermes options and persona files"
# =============================================================================
mkdir -p "$HERMES_DIR/skills"
rm -rf "$HERMES_DIR/skills/aba" && cp -r "$REPO/skills/aba" "$HERMES_DIR/skills/aba"
ok "ABA skills copied to ~/aba-data/hermes/skills/aba"

"${COMPOSE[@]}" up -d >/dev/null 2>&1 || die "Could not start the containers. Run: docker compose -f infra/compose.yml up -d  to see why."
db="$("${COMPOSE[@]}" ps -q db)"
for _ in $(seq 1 30); do docker exec "$db" pg_isready -q -U aba 2>/dev/null && break; sleep 1; done
docker exec "$db" pg_isready -q -U aba 2>/dev/null && ok "Database is running" || die "The database did not start."
for _ in $(seq 1 60); do curl -sf http://127.0.0.1:8642/health >/dev/null && break; sleep 2; done
curl -sf http://127.0.0.1:8642/health >/dev/null && ok "Hermes is running" || die "Hermes did not answer on port 8642. Check: docker logs hermes"

# Options ABA needs (the "not a recognized config key" warnings are harmless).
for s in "terminal.cwd /workspaces" "provider_routing.require_parameters true" \
         "skills.creation_nudge_interval 0" "memory.nudge_interval 0" "auxiliary.background_review.enabled false"; do
  # shellcheck disable=SC2086
  docker exec -u 1000 hermes hermes config set $s >/dev/null 2>&1 || warn "Could not set Hermes option: $s"
done
ok "Hermes options set (workspace folder, no self-changing skills)"
bash "$REPO/infra/hermes/install-persona.sh" >/dev/null 2>&1 && ok "Persona files installed and Hermes restarted" \
  || warn "Could not install the persona files. Run: bash infra/hermes/install-persona.sh"

# =============================================================================
step "5. API settings (apps/api/.env)"
# =============================================================================
ENV="$REPO/apps/api/.env"
if [ -f "$ENV" ]; then
  ok "apps/api/.env already exists (kept)"
  # The API cannot start without these three; the other settings have safe defaults.
  for k in DATABASE_URL JWT_SECRET HERMES_API_KEY; do
    [ -n "$(read_key "$k" "$ENV")" ] || bad "apps/api/.env has no $k (see apps/api/.env.example)"
  done
  [ "$(read_key HERMES_API_KEY "$ENV")" = "$(read_key API_SERVER_KEY "$HERMES_DIR/.env")" ] \
    || warn "HERMES_API_KEY in apps/api/.env is not Hermes' API_SERVER_KEY; the API will not reach Hermes."
else
  cat > "$ENV" <<EOF
DATABASE_URL=postgresql://aba:$(read_key DB_PASSWORD "$REPO/infra/.env")@localhost:5432/aba
JWT_SECRET=$(openssl rand -hex 32)
HERMES_URL=http://127.0.0.1:8642
HERMES_API_KEY=$(read_key API_SERVER_KEY "$HERMES_DIR/.env")
WORKSPACES_DIR=$DATA/workspaces
PREVIEW_PORT=4000
TRASH_DIR=$DATA/trash
GUI_ORIGIN=http://localhost:5173
PUBLISH_BASE_URL=http://157.230.117.76
EOF
  chmod 600 "$ENV"
  ok "Created apps/api/.env with random secrets"
fi

# =============================================================================
step "6. Packages, database tables and edit mode"
# =============================================================================
cd "$REPO" || die "Cannot open $REPO"
pnpm install --frozen-lockfile >/tmp/aba-setup.log 2>&1 && ok "Packages installed" || die "pnpm install failed; see /tmp/aba-setup.log"
pnpm --filter api exec prisma generate >>/tmp/aba-setup.log 2>&1 && ok "Database client generated" || die "prisma generate failed; see /tmp/aba-setup.log"
if out="$(pnpm --filter api exec prisma migrate deploy 2>&1)"; then
  ok "Database tables are up to date"
else
  echo "$out" >>/tmp/aba-setup.log
  if echo "$out" | grep -q P1000; then
    bad "The database was first created with a different password."
    info "If it holds nothing you need, reset it and run this script again:"
    info "  docker compose -f infra/compose.yml down && docker volume rm aba-poc_dbdata"
    exit 1
  fi
  die "prisma migrate deploy failed; see /tmp/aba-setup.log"
fi
pnpm --filter @aba/edit-mode build >>/tmp/aba-setup.log 2>&1 && ok "Edit mode built" || die "Edit mode build failed; see /tmp/aba-setup.log"

# =============================================================================
step "Done. Start ABA in two Ubuntu terminals:"
# =============================================================================
info "cd ~/aba-poc/apps/api && pnpm start:dev"
info "cd ~/aba-poc/apps/web && pnpm dev"
info "then open http://localhost:5173 and register an account."
info "Publishing also needs this laptop's SSH key on the droplet."
