const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    let token = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    const payload = jwt.verify(token, env.jwtSecret);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        defaultCurrency: true,
        currencyFormat: true,
        dateFormat: true,
        theme: true,
        notificationPrefs: true,
        exportPrefs: true,
        createdAt: true,
      },
    });

    if (!user) {
      return next(new AppError('Account not found or session expired.', 401));
    }

    // Never trust userId from frontend params/body; always use req.user.id from verified JWT + DB
    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return next(new AppError('Invalid or expired session token.', 401));
    }
    next(err);
  }
}

module.exports = { requireAuth };
