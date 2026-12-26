# aba-poc

Proof of concept for ABA: a logged-in user describes an app, Hermes builds it with its DevOps skills while thinking with Gemma 4 through OpenRouter, the user edits it by clicking and dragging, every change is versioned, and one button publishes it to the management droplet.

## Layout

| Folder | What it holds |
| --- | --- |
| `apps/web` | React GUI |
| `apps/api` | NestJS API and preview server |
| `skills/` | The Hermes DevOps skills (`aba-generate-spa`, `aba-edit-element`, `aba-verify`, `aba-publish`, `aba-rollback`) |
| `infra/` | `compose.yml`, Hermes identity files (SOUL.md, USER.md, AGENTS.md), droplet config |
| `docs/` | `build-log.md`, demo notes |

## Setting up a laptop

Needs Windows with WSL Ubuntu and Docker Desktop (WSL integration turned on for Ubuntu). In Ubuntu:

```bash
git clone https://github.com/ABAGradPro/aba-poc.git ~/aba-poc
cd ~/aba-poc && bash infra/setup.sh
```

The script checks the tools and says how to fix anything missing, runs the Hermes wizard the first time (enter your own OpenRouter key and the model `google/gemma-4-31b-it`), creates the secrets, starts the database and Hermes, and prepares the code. It never overwrites existing settings, so run it again after `git pull` or whenever something seems wrong. Then start the API (`cd apps/api && pnpm start:dev`) and the GUI (`cd apps/web && pnpm dev`) and open http://localhost:5173.

## Rules

- This repo is public. Never commit keys, passwords or `.env` files.
- Work on a branch and open a pull request; don't push straight to `main`.
- Clone and work inside WSL (`~/aba-poc`), never under `C:\`.
