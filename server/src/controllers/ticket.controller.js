import {
  getTicketDetails,
  getTicketPosition,
  cancelTicket,
  completeTicket,
  markNoShow,
} from '../services/ticket.service.js';

export async function getTicketDetailsHandler(req, res, next) {
  try {
    const ticket = await getTicketDetails(req.params.id);
    return res.status(200).json({ status: 'ok', ticket });
  } catch (err) {
    return next(err);
  }
}

export async function getTicketPositionHandler(req, res, next) {
  try {
    const positionInfo = await getTicketPosition(req.params.id);
    return res.status(200).json({ status: 'ok', ...positionInfo });
  } catch (err) {
    return next(err);
  }
}

export async function cancelTicketHandler(req, res, next) {
  try {
    const cancelToken = req.headers['x-cancel-token'] || req.body?.cancelToken;
    const ticket = await cancelTicket(req.params.id, {
      user: req.user,
      cancelToken: typeof cancelToken === 'string' ? cancelToken.trim() : undefined,
    });
    return res.status(200).json({ status: 'ok', ticket });
  } catch (err) {
    return next(err);
  }
}

export async function completeTicketHandler(req, res, next) {
  try {
    const ticket = await completeTicket(req.params.id);
    return res.status(200).json({ status: 'ok', ticket });
  } catch (err) {
    return next(err);
  }
}

export async function markNoShowHandler(req, res, next) {
  try {
    const ticket = await markNoShow(req.params.id);
    return res.status(200).json({ status: 'ok', ticket });
  } catch (err) {
    return next(err);
  }
}
