# Environment Variables Reference — Project Bala

Reference template: [.env.example](file:///e:/project2/CA/.env.example) · Loader: [server/config.ts](file:///e:/project2/CA/server/config.ts)

| Variable | Default | Required in Prod? | Description |
|---|---|---|---|
| `PORT` | `3001` | Optional | TCP port for the backend HTTP + static server. |
| `HOST` | `127.0.0.1` | Optional | Bind address (`127.0.0.1` behind reverse proxy). |
| `NODE_ENV` | `development` | Recommended (`production`) | Runtime mode; automatically enables `Secure` cookies when `production`. |
| `APP_BASE_URL` | `http://localhost:3000` | Yes | Public origin used when constructing email verification and password reset links. |
| `DATABASE_PATH` | `data/project_bala.sqlite` | Recommended | File path (or `:memory:` in unit tests) for SQLite storage. |
| `COOKIE_SECURE` | `false` | Yes (`true` on HTTPS) | Marks `bala_session` cookie with `Secure` flag (`true` recommended in HTTPS production). |
| `SESSION_TTL_HOURS` | `12` | Optional | Default login session lifetime when "Remember me" is unchecked. |
| `REMEMBER_ME_TTL_DAYS` | `14` | Optional | Extended login session lifetime when "Remember me" is checked. |
| `EMAIL_VERIFY_TTL_MINUTES` | `60` | Optional | Expiry window for newly generated email verification tokens. |
| `PASSWORD_RESET_TTL_MINUTES` | `30` | Optional | Expiry window for forgot-password reset tokens. |
| `SMTP_HOST` | *(empty)* | Yes for live email | SMTP server hostname (**Waiting for External Config**). |
| `SMTP_PORT` | `587` | Optional | SMTP port (`587` STARTTLS/TCP or `465` implicit TLS). |
| `SMTP_SECURE` | `false` | Optional | Enables direct TLS socket connection (`true` automatically if `SMTP_PORT=465`). |
| `SMTP_USER` | *(empty)* | Conditional | SMTP username for `AUTH PLAIN` when required by mail provider. |
| `SMTP_PASS` | *(empty)* | Conditional | SMTP password/app-key for `AUTH PLAIN` (never commit to git). |
| `SMTP_FROM` | *(empty)* | Yes for live email | Sender email address in RFC `From` / `MAIL FROM` envelope. |
| `MAILER_TEST_OUTBOX_DIR` | *(empty)* | Testing Only | When set, writes transactional emails as JSON to a local test folder for automated E2E verification. Leave unset in production. |
