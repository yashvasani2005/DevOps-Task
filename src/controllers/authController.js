const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const User = require('../models/User');

const SALT_ROUNDS = 12;

const generateTokens = (userId, email) => {
  const accessToken = jwt.sign(
    { id: userId, email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
  );
  const refreshToken = jwt.sign(
    { id: userId, email, type: 'refresh' },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );
  return { accessToken, refreshToken };
};

// ─── POST /auth/signup ─────────────────────────────────────────────────────────
const signup = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    }

    const { email, password } = req.body;

    const existing = await User.findOne({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: 'Email is already registered.' });
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await User.create({ email, password: hashedPassword });

    const { accessToken, refreshToken } = generateTokens(user.id, user.email);

    // Store refresh token hash
    await User.update(
      { refreshToken: await bcrypt.hash(refreshToken, 8) },
      { where: { id: user.id } }
    );

    return res.status(201).json({
      message: 'User registered successfully.',
      token: accessToken,
      refreshToken,
      user: { id: user.id, email: user.email, createdAt: user.createdAt },
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /auth/login ──────────────────────────────────────────────────────────
const login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    }

    const { email, password } = req.body;

    const user = await User.scope('withPassword').findOne({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const { accessToken, refreshToken } = generateTokens(user.id, user.email);

    await User.update(
      { refreshToken: await bcrypt.hash(refreshToken, 8) },
      { where: { id: user.id } }
    );

    return res.status(200).json({
      message: 'Login successful.',
      token: accessToken,
      refreshToken,
      user: { id: user.id, email: user.email },
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /auth/refresh ────────────────────────────────────────────────────────
const refreshAccessToken = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(401).json({ error: 'Refresh token required.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch {
      return res.status(401).json({ error: 'Invalid or expired refresh token.' });
    }

    if (decoded.type !== 'refresh') {
      return res.status(401).json({ error: 'Invalid token type.' });
    }

    const user = await User.scope('withRefreshToken').findByPk(decoded.id);
    if (!user || !user.refreshToken) {
      return res.status(401).json({ error: 'Refresh token not found. Please login again.' });
    }

    const isValid = await bcrypt.compare(refreshToken, user.refreshToken);
    if (!isValid) {
      return res.status(401).json({ error: 'Refresh token is invalid.' });
    }

    const newAccessToken = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
    );

    return res.status(200).json({ token: newAccessToken });
  } catch (err) {
    next(err);
  }
};

// ─── POST /auth/logout ─────────────────────────────────────────────────────────
const logout = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        await User.update({ refreshToken: null }, { where: { id: decoded.id } });
      } catch {
        // Token may be expired, still clear refresh token if user is identifiable
      }
    }
    return res.status(200).json({ message: 'Logged out successfully.' });
  } catch (err) {
    next(err);
  }
};

module.exports = { signup, login, refreshAccessToken, logout };
