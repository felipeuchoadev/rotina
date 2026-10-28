const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function encaminharRejeicao(handler) {
  if (handler.length === 4) {
    return function asyncErrorHandler(error, req, res, next) {
      try { return Promise.resolve(handler.call(this, error, req, res, next)).catch(next); }
      catch (caught) { return next(caught); }
    };
  }
  return function asyncHandler(req, res, next) {
    try { return Promise.resolve(handler.call(this, req, res, next)).catch(next); }
    catch (error) { return next(error); }
  };
}

// Express 4 does not forward rejected promises to its error middleware.
// Wrap async handlers in each router before mounting it on the app.
export function protegerRotasAssincronas(router) {
  for (const layer of router?.stack || []) {
    if (layer.route?.stack) {
      for (const routeLayer of layer.route.stack) {
        if (routeLayer.handle?.constructor === AsyncFunction) {
          routeLayer.handle = encaminharRejeicao(routeLayer.handle);
        }
      }
    } else if (layer.handle?.stack) {
      protegerRotasAssincronas(layer.handle);
    } else if (layer.handle?.constructor === AsyncFunction) {
      layer.handle = encaminharRejeicao(layer.handle);
    }
  }
  return router;
}
