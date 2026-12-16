'use strict';

/**
 * Registers the `/health` route, tracking startup completion via the given
 * startup promises.
 * @param {express.Application} app Express application.
 * @param {Array<Promise>} startupPromises Promises that must all resolve before the server reports healthy.
 * @returns {Promise<void>} The startup promise (resolves once all startupPromises have settled and logs "Startup complete").
 */
export function registerHealthRoute(app, startupPromises) {
  let startupComplete = false;
  const startupPromise = Promise.all(startupPromises).then(() => {
    console.log('Startup complete');
    startupComplete = true;
  });

  /**
   * Handles requests to see the health of the server.
   * @param {object} req - Express request object.
   * @param {object} res - Express response object.
   * @returns {void}
   */
  app.get('/health', (req, res) => {
    if (startupComplete) {
      return res.status(200).send('OK');
    } else {
      return res.status(503).send('Starting');
    }
  });

  return startupPromise;
}
