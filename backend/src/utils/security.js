const jwt = require('jsonwebtoken');

const SENSITIVE_KEYS = new Set([
  'password',
  'password_hash',
  'login_password',
  'current_password',
  'new_password',
  'confirm_password',
  'authorization',
  'token',
  'jwt_secret',
  'secret',
]);

function getJwtSecret() {
  const secret = String(process.env.JWT_SECRET || '').trim();
  if (!secret || secret.length < 32 || secret.startsWith('CHANGE_ME')) {
    throw new Error('FATAL SECURITY CONFIG: JWT_SECRET must be configured with at least 32 random characters.');
  }
  return secret;
}

function getCorsConfig() {
  const raw = String(process.env.CORS_ORIGIN || '').trim();
  const isProd = process.env.NODE_ENV === 'production';

  if (!raw || raw === '*') {
    if (isProd) {
      return {
        allowAll: false,
        allowedOrigins: new Set(),
      };
    }
    // Development convenience: allow explicit localhost origins if wildcard or empty in non-prod
    return {
      allowAll: raw === '*',
      allowedOrigins: new Set(['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5478', 'http://127.0.0.1:5478']),
    };
  }

  const origins = raw.split(',').map((s) => s.trim()).filter(Boolean);
  return {
    allowAll: false,
    allowedOrigins: new Set(origins),
  };
}

function assertSecurityEnv() {
  getJwtSecret();
  const isProd = process.env.NODE_ENV === 'production';
  const rawCors = String(process.env.CORS_ORIGIN || '').trim();
  if (isProd && (!rawCors || rawCors === '*')) {
    console.warn('[SECURITY WARNING] NODE_ENV=production with wildcard/empty CORS_ORIGIN; cross-origin requests will be restricted.');
  }
}

function signJwt(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.full_name || user.name,
      tv: Number(user.token_version || 1),
    },
    getJwtSecret(),
    {
      algorithm: 'HS256',
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      issuer: 'scholaros-ggcck',
    }
  );
}

function verifyJwt(token) {
  return jwt.verify(token, getJwtSecret(), {
    algorithms: ['HS256'],
  });
}

function isStrongPassword(password) {
  const pw = String(password || '');
  if (pw.length < 8) return { ok: false, error: 'Password must be at least 8 characters long' };
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    return { ok: false, error: 'Password must include at least one letter and one number' };
  }
  return { ok: true };
}

function stripSensitiveFields(val, seen = new WeakSet()) {
  if (!val || typeof val !== 'object') return val;
  if (val instanceof Date || Buffer.isBuffer(val)) return val;
  if (seen.has(val)) return val;
  seen.add(val);

  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) {
      val[i] = stripSensitiveFields(val[i], seen);
    }
    return val;
  }

  for (const key of Object.keys(val)) {
    const low = key.toLowerCase();
    if (low === 'password_hash' || low === 'login_password') {
      delete val[key];
    } else if (val[key] && typeof val[key] === 'object') {
      stripSensitiveFields(val[key], seen);
    }
  }
  return val;
}

function sanitizeErrorForLog(err) {
  if (!err) return 'Unknown error';
  const raw = err instanceof Error ? err.message : String(err);
  let safe = raw
    .replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer [REDACTED]')
    .replace(/("(?:password|password_hash|login_password|token|jwt_secret)"\s*:\s*)"[^"]*"/gi, '$1"[REDACTED]"');
  if (safe.length > 500) safe = `${safe.slice(0, 500)}...`;
  return {
    name: err?.name || 'Error',
    code: err?.code || undefined,
    status: err?.status || undefined,
    message: safe,
  };
}

function getClientIp(req) {
  const raw = req?.ip || req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || req?.socket?.remoteAddress || '';
  return String(raw).slice(0, 64) || null;
}

function getUserAgent(req) {
  return String(req?.headers?.['user-agent'] || '').slice(0, 255) || null;
}

module.exports = {
  SENSITIVE_KEYS,
  getJwtSecret,
  getCorsConfig,
  assertSecurityEnv,
  signJwt,
  verifyJwt,
  isStrongPassword,
  stripSensitiveFields,
  sanitizeErrorForLog,
  getClientIp,
  getUserAgent,
};
