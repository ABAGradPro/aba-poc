# Hermes setup (Step 4)

Copies of the Hermes identity files (FR8). The live copies are outside the repo:

| File here | Live copy (WSL) | Hermes sees it as |
| --- | --- | --- |
| `SOUL.md` | `~/aba-data/hermes/SOUL.md` | `/opt/data/SOUL.md` |
| `USER.md` | `~/aba-data/hermes/memories/USER.md` | `/opt/data/memories/USER.md` |
| `AGENTS.md` | `~/aba-data/workspaces/AGENTS.md` | `/workspaces/AGENTS.md` |

- `SOUL.md`: who the agent is, how it speaks, and what it never does.
- `USER.md`: who the users are and what they expect.
- `AGENTS.md`: code style for generated sites and execution limits (workspace only, no installs, no git, 10-minute runs).

After changing one here, run `bash infra/hermes/install-persona.sh`. It copies all three to their live paths and restarts Hermes so it loads them.

## Settings each member makes on their own laptop (never commit these)

1. Run the setup wizard, choose **OpenRouter**, paste your own key, and set the model to `google/gemma-4-31b-it` (use "Enter custom model name"):
   `docker run -it --rm -e PUID=1000 -e PGID=1000 -v ~/aba-data/hermes:/opt/data nousresearch/hermes-agent setup`
2. Add to `~/aba-data/hermes/config.yaml`:
   ```yaml
   provider_routing:
     require_parameters: true
   ```
   and set `terminal.cwd` to `/workspaces`:
   `docker exec -u 1000 hermes hermes config set terminal.cwd /workspaces`
   Turn off Hermes's self-improvement, so it never rewrites the ABA skills by itself (the repo's `skills/aba` stays the only source):
   ```bash
   docker exec -u 1000 hermes hermes config set skills.creation_nudge_interval 0
   docker exec -u 1000 hermes hermes config set memory.nudge_interval 0
   docker exec -u 1000 hermes hermes config set auxiliary.background_review.enabled false
   ```
3. In `~/aba-data/hermes/.env`: `API_SERVER_ENABLED=true`, `API_SERVER_HOST=0.0.0.0`, and `API_SERVER_KEY=<openssl rand -hex 32>` (the wizard may already have set one).
4. Copy the ABA skills (everything in `skills/aba`, including `aba-verify/check.sh` and `aba-generate-spa/get_image.py`) to `~/aba-data/hermes/skills/aba/`; Hermes sees them as `/opt/data/skills/aba/`. Repeat after every change to a skill.
5. Start Hermes (`docker compose -f infra/compose.yml up -d hermes`), then install the three files above: `bash infra/hermes/install-persona.sh`.

## Talking to Hermes

Start the CLI from `/workspaces` so it loads `AGENTS.md`:

```bash
docker exec -it -u 1000 -w /workspaces hermes hermes
```

Health check: `curl -s http://localhost:8642/health` should return `{"status": "ok", ...}`.
