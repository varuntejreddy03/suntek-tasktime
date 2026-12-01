# VPS configuration

Copies of the files that run Tasktime on the VPS, so the server can be rebuilt from this repo. Secrets are not here; the `*.example` files list the keys to fill in.

| File here | Lives on the server at | What it does |
| --- | --- | --- |
| `compose.yaml` | `/var/www/flymeds-site/compose.yaml` | `db` (PostgreSQL 16), `api` (Express), `web` (Nginx), on the shared `coolify` network |
| `Dockerfile` | `/var/www/flymeds-site/Dockerfile` | Builds the client and server once; `api` and `web` are targets of the same build |
| `dockerignore` | `/var/www/flymeds-site/.dockerignore` | Keeps secrets, `node_modules` and the rollback copy out of the build |
| `postgres-init.sh` | `/var/www/flymeds-site/postgres-init.sh` | First start only: creates a least-privilege `flymeds_app` database role |
| `nginx-site.conf` | `/etc/nginx/sites-available/flymeds-site` | Serves the React build, proxies `/api/` to Express, blocks login over plain HTTP on the bare IP |
| `traefik-suntek.yaml` | `/data/coolify/proxy/dynamic/flymeds-suntek.yaml` | Routes `suntek.varuntej.in` to the `web` container with a Let's Encrypt certificate; HTTP redirects to HTTPS |
| `env.example` | `/var/www/flymeds-site/.env` | Database passwords |
| `env.openrouter.example` | `/var/www/flymeds-site/.env.openrouter` | OpenRouter key and model |
| `../tasktime-deploy.sh` | `/usr/local/bin/tasktime-deploy` | The deploy script GitHub Actions runs on every push to `main` |

## Rebuilding the server from scratch

1. Copy `compose.yaml`, `Dockerfile`, `postgres-init.sh` and `dockerignore` (renamed to `.dockerignore`) into `/var/www/flymeds-site/`, along with `client/`, `server/` and `package.json` from the repo root.
2. Create `.env` and `.env.openrouter` from the examples, with `chmod 600`.
3. Put `nginx-site.conf` and `traefik-suntek.yaml` at the paths above.
4. Run `docker compose up -d --build --wait` in `/var/www/flymeds-site`.
5. Install `../tasktime-deploy.sh` as `/usr/local/bin/tasktime-deploy` and add the GitHub deploy key to `/root/.ssh/authorized_keys` with `command="/usr/local/bin/tasktime-deploy",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty`.

Only application code (`client/`, `server/`, `package.json`) deploys automatically. If you change a file in this folder, copy it to the server by hand.
