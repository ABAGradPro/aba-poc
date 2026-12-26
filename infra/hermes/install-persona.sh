#!/usr/bin/env bash
# =============================================================================
# install-persona.sh - copies ABA's persona files to where Hermes reads them (FR8).
#   SOUL.md   -> ~/aba-data/hermes/SOUL.md             (who the agent is)
#   USER.md   -> ~/aba-data/hermes/memories/USER.md    (who the users are)
#   AGENTS.md -> ~/aba-data/workspaces/AGENTS.md       (code style and limits)
# Hermes reads them when it starts, so this restarts Hermes if it is running.
# Usage (from anywhere):  bash infra/hermes/install-persona.sh
# =============================================================================
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
DATA="${ABA_DATA:-$HOME/aba-data}"

# ----- Copy the three files -----
mkdir -p "$DATA/hermes/memories" "$DATA/workspaces"
install -m 644 "$HERE/SOUL.md"   "$DATA/hermes/SOUL.md"
install -m 644 "$HERE/USER.md"   "$DATA/hermes/memories/USER.md"
install -m 644 "$HERE/AGENTS.md" "$DATA/workspaces/AGENTS.md"
echo "Persona files copied to $DATA."

# ----- Restart Hermes so it loads them -----
if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx hermes; then
  docker compose -f "$REPO/infra/compose.yml" restart hermes >/dev/null
  echo "Hermes restarted."
else
  echo "Hermes is not running; it will load them when it starts."
fi
