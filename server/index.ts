/**
 * Project Bala — Backend Server Entrypoint
 */

import { getServerConfig } from './config.ts';
import { createDatabase } from './db.ts';
import { createAppServer } from './app.ts';

const config = getServerConfig();
const db = createDatabase(config.dbPath);
const server = createAppServer(config, db);

server.listen(config.port, config.host, () => {
  console.log(
    `[Project Bala API] Listening on http://${config.host}:${config.port} (SMTP=${config.smtp.configured ? 'configured' : 'not_configured'})`
  );
});
