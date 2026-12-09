require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const {
  assertSecurityEnv,
  getCorsConfig,
  stripSensitiveFields,
  sanitizeErrorForLog,
} = require('./utils/security');

assertSecurityEnv();

const app = express();
const PORT = parseInt(process.env.PORT || '5478', 10);
const isProd = process.env.NODE_ENV === 'production';

// Ensure upload dirs
const upDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
['avatars', 'branding'].forEach((d) => {
  const p = path.join(upDir, d);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
});

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
      },
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    crossOriginEmbedderPolicy: false,
    hsts: isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
  })
);

app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  next();
});

const corsCfg = getCorsConfig();
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || corsCfg.allowAll || corsCfg.allowedOrigins.has(origin)) {
        return cb(null, true);
      }
      const err = new Error('CORS policy: Origin not allowed');
      err.status = 403;
      return cb(err);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  })
);

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Defense-in-depth: strip any sensitive credential keys from JSON API responses
app.use((_req, res, next) => {
  const origJson = res.json.bind(res);
  res.json = (body) => origJson(stripSensitiveFields(body));
  next();
});

// Global & auth rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again shortly.' },
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts from this IP, please wait 15 minutes.' },
});
const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many registration attempts, please wait 15 minutes.' },
});
const admissionsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many admission submissions from this IP, please wait.' },
});

app.use('/api', apiLimiter);
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth/register', registerLimiter);
app.use('/api/auth/change-password', loginLimiter);
app.use('/api/admissions/apply', admissionsLimiter);

// Hardened static uploads (no script execution, no dotfiles, no directory index)
app.use(
  '/uploads',
  express.static(upDir, {
    dotfiles: 'deny',
    index: false,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    },
  })
);

// Health
app.get('/api/health', (_req, res) => res.json({
  status: 'ok',
  institution: 'Govt. Graduate College of Commerce Kamoke',
  time: new Date().toISOString(),
}));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/students', require('./routes/students'));
app.use('/api/admissions', require('./routes/admissions'));
app.use('/api/classes', require('./routes/classes'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/notices', require('./routes/notices'));
app.use('/api/timetable', require('./routes/timetable'));
app.use('/api/exams', require('./routes/exams'));
app.use('/api/results', require('./routes/results'));
app.use('/api/fees', require('./routes/fees'));
app.use('/api/assignments', require('./routes/assignments'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/roles', require('./routes/roles'));
app.use('/api/security', require('./routes/security'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/dashboard', require('./routes/dashboard'));

// Serve frontend build
const frontendDist = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get(/^\/(?!api|uploads).*/, (_req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Error handler (sanitized logs, no internal leaks in production)
app.use((err, _req, res, _next) => {
  console.error('[ERROR]', JSON.stringify(sanitizeErrorForLog(err)));
  if (err && (err.name === 'MulterError' || err.code === 'LIMIT_FILE_SIZE')) {
    return res.status(400).json({ error: err.message || 'File upload error' });
  }
  const status = err?.status || 500;
  const message = isProd && status >= 500 ? 'Internal server error' : (err?.message || 'Internal server error');
  res.status(status).json({ error: message });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Govt. Graduate College of Commerce Kamoke SMS server listening on port ${PORT} [${isProd ? 'production' : 'development'}]`);
});
