# Deployment Setup — VisaCert Studio (Project Bala)

## Runtime Requirements
- **Node.js:** v24+ (uses built-in `node:sqlite` and native TypeScript type-stripping in `node server/index.ts`).
- **Build Artifact:** `npm run build` generates the static SPA in `dist/`, which `server/app.ts` automatically serves alongside `/api/*` endpoints when running in single-server production mode.

## Local Development Setup (Two Processes)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment template:
   ```bash
   cp .env.example .env
   ```
3. Start the backend API server (port `3001`):
   ```bash
   npm run start:server
   ```
4. Start the Vite frontend dev server (port `3000`, proxies `/api` to `http://127.0.0.1:3001`):
   ```bash
   npm run dev
   ```

## Production Single-Server Deployment
1. Configure `.env` (or inject environment variables cleanly via systemd / container orchestrator):
   - Set `NODE_ENV=production`
   - Set `COOKIE_SECURE=true` (when served behind HTTPS)
   - Set `APP_BASE_URL=https://your-domain.example`
   - Set persistent `DATABASE_PATH=/var/lib/project-bala/project_bala.sqlite`
   - Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
2. Build static frontend assets and verify types/tests:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
3. Start the Node server:
   ```bash
   npm run start:server
   ```
   The server listens on `http://$HOST:$PORT` (`127.0.0.1:3001` by default) and serves `dist/index.html` for non-`/api/*` requests.
4. Configure an HTTPS reverse proxy (Nginx or Caddy) forwarding traffic cleanly to `127.0.0.1:3001` and forwarding `X-Forwarded-For` headers.
5. Schedule automated encrypted filesystem backups of `DATABASE_PATH` (`project_bala.sqlite` + `-wal` / `-shm` or SQLite online `.backup`).
