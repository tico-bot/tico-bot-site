'use strict';

require('dotenv').config();

const http = require('node:http');
const mongoose = require('mongoose');
const { createApp } = require('./app');
const { validateEnvironment } = require('./config/env');

async function start() {
  validateEnvironment(process.env);
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 15000,
  });

  const app = createApp(process.env);
  const port = Number(process.env.PORT) || 3101;
  const server = http.createServer(app);
  const host = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');

  server.listen(port, host, () => {
    console.log('[Tico Site API] Serviço iniciado na porta ' + port + '.');
  });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('[Tico Site API] Encerramento solicitado (' + signal + ').');
    server.close(async error => {
      if (error) console.error('[Tico Site API] Erro ao fechar HTTP:', error.message);
      try { await mongoose.disconnect(); } catch (disconnectError) {
        console.error('[Tico Site API] Erro ao fechar MongoDB:', disconnectError.message);
      }
      process.exit(error ? 1 : 0);
    });
    setTimeout(() => {
      server.closeAllConnections?.();
      process.exit(1);
    }, 10000).unref();
  }

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  return server;
}

if (require.main === module) {
  start().catch(error => {
    console.error('[Tico Site API] Falha ao iniciar:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { start };
