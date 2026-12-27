const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const env = require('../config/env');
const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');
const { setupDefaultUserData } = require('../services/defaultSetup');

function signToken(userId) {
  return jwt.sign({ userId }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    defaultCurrency: user.defaultCurrency,
    currencyFormat: user.currencyFormat,
    dateFormat: user.dateFormat,
    theme: user.theme,
    notificationPrefs: JSON.parse(user.notificationPrefs || '{}'),
    exportPrefs: JSON.parse(user.exportPrefs || '{}'),
    createdAt: user.createdAt,
  };
}

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
      },
    });
    await setupDefaultUserData(tx, created.id);
    return created;
  });

  const token = signToken(user.id);
  res.status(201).json({
    success: true,
    token,
    user: sanitizeUser(user),
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user || !user.passwordHash) {
    throw new AppError('Invalid email or password.', 401);
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = signToken(user.id);
  res.json({
    success: true,
    token,
    user: sanitizeUser(user),
  });
});

/**
 * Optional Google Sign-In using verified Google ID token via Google's tokeninfo endpoint
 * when GOOGLE_CLIENT_ID is configured.
 */
const googleAuth = asyncHandler(async (req, res) => {
  const { idToken } = req.body;
  if (!env.googleClientId) {
    throw new AppError('Google authentication is not configured on this server.', 501);
  }

  const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!resp.ok) {
    throw new AppError('Invalid Google token.', 401);
  }
  const info = await resp.json();
  if (info.aud !== env.googleClientId) {
    throw new AppError('Google token audience mismatch.', 401);
  }

  const email = String(info.email || '').toLowerCase();
  let user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: info.name || email.split('@')[0],
          email,
          googleId: info.sub,
          avatarUrl: info.picture || null,
        },
      });
      await setupDefaultUserData(tx, created.id);
      return created;
    });
  } else if (!user.googleId) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { googleId: info.sub, avatarUrl: user.avatarUrl || info.picture },
    });
  }

  const token = signToken(user.id);
  res.json({ success: true, token, user: sanitizeUser(user) });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const email = req.body.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  let devResetToken = null;
  if (user) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetToken: hashedToken,
        resetTokenExpiry: new Date(Date.now() + 30 * 60 * 1000),
      },
    });
    // In production, deliver via transactional email. In development, return reset token for testing.
    if (env.nodeEnv !== 'production') {
      devResetToken = rawToken;
    }
  }

  res.json({
    success: true,
    message: 'If an account exists for that email, password reset instructions have been generated.',
    ...(devResetToken ? { devResetToken } : {}),
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

  const user = await prisma.user.findFirst({
    where: {
      resetToken: hashedToken,
      resetTokenExpiry: { gt: new Date() },
    },
  });

  if (!user) {
    throw new AppError('Invalid or expired password reset token.', 400);
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      resetToken: null,
      resetTokenExpiry: null,
    },
  });

  res.json({ success: true, message: 'Password reset successful. You can now log in.' });
});

const logout = asyncHandler(async (req, res) => {
  res.json({ success: true, message: 'Logged out successfully.' });
});

const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, user: sanitizeUser(req.user) });
});

const updateProfile = asyncHandler(async (req, res) => {
  const { name, defaultCurrency, currencyFormat, dateFormat, theme, notificationPrefs, exportPrefs } = req.body;

  const updateData = {};
  if (name !== undefined) updateData.name = name.trim();
  if (defaultCurrency !== undefined) updateData.defaultCurrency = defaultCurrency;
  if (currencyFormat !== undefined) updateData.currencyFormat = currencyFormat;
  if (dateFormat !== undefined) updateData.dateFormat = dateFormat;
  if (theme !== undefined) updateData.theme = theme;
  if (notificationPrefs !== undefined) updateData.notificationPrefs = JSON.stringify(notificationPrefs);
  if (exportPrefs !== undefined) updateData.exportPrefs = JSON.stringify(exportPrefs);

  const updated = await prisma.user.update({
    where: { id: req.user.id },
    data: updateData,
  });

  res.json({ success: true, user: sanitizeUser(updated) });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });

  if (!user.passwordHash) {
    throw new AppError('Password change is unavailable for social-only accounts.', 400);
  }

  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) {
    throw new AppError('Current password is incorrect.', 400);
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: req.user.id },
    data: { passwordHash },
  });

  res.json({ success: true, message: 'Password updated successfully.' });
});

module.exports = {
  register,
  login,
  googleAuth,
  forgotPassword,
  resetPassword,
  logout,
  getMe,
  updateProfile,
  changePassword,
};
