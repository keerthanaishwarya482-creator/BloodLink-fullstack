/**
 * Creates an idempotent shutdown handler for the HTTP server and MongoDB.
 * Existing requests are allowed to finish before the database disconnects.
 */
function createGracefulShutdown({
  getServer,
  disconnectDatabase,
  logger = console,
  timeoutMs = 10000,
}) {
  let shutdownPromise;
  let databaseDisconnectPromise;

  function disconnectOnce() {
    if (!databaseDisconnectPromise) {
      databaseDisconnectPromise = Promise.resolve().then(disconnectDatabase);
    }
    return databaseDisconnectPromise;
  }

  return function shutdown(signal) {
    if (shutdownPromise) return shutdownPromise;

    shutdownPromise = (async () => {
      const server = getServer();
      logger.info(`[shutdown] Received ${signal}. Closing HTTP server...`);

      let timeout;
      const closeAndDisconnect = (async () => {
        if (server && server.listening) {
          await new Promise((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
          });
        }
        await disconnectOnce();
      })();
      // The deadline may win the race; keep a later close error from becoming
      // an unhandled rejection while the timeout path performs its own cleanup.
      closeAndDisconnect.catch(() => {});

      const deadline = new Promise((_, reject) => {
        timeout = setTimeout(() => {
          if (server && typeof server.closeAllConnections === 'function') {
            server.closeAllConnections();
          }
          reject(new Error('Graceful shutdown timed out.'));
        }, timeoutMs);
        if (typeof timeout.unref === 'function') timeout.unref();
      });

      try {
        await Promise.race([closeAndDisconnect, deadline]);
        logger.info('[shutdown] HTTP server and MongoDB connection closed.');
        return 0;
      } catch (error) {
        logger.error('[shutdown] Could not complete graceful shutdown:', error.message);
        // Make a best-effort database disconnect even if HTTP draining timed out.
        try {
          await disconnectOnce();
        } catch (disconnectError) {
          logger.error('[shutdown] MongoDB disconnect failed:', disconnectError.message);
        }
        return 1;
      } finally {
        clearTimeout(timeout);
      }
    })();

    return shutdownPromise;
  };
}

module.exports = { createGracefulShutdown };
