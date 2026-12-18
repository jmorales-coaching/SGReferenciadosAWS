const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const env = require('./config/environment');
const errorHandler = require('./middlewares/errorHandler');
const { generalLimiter } = require('./middlewares/rateLimiter');

const authRoutes = require('./routes/authRoutes');
const campaignRoutes = require('./routes/campaignRoutes');
const landingRoutes = require('./routes/landingRoutes');
const rewardRoutes = require('./routes/rewardRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const adminRoutes = require('./routes/adminRoutes');
const publicRoutes = require('./routes/publicRoutes');
const leadRoutes = require('./routes/leadRoutes');
const configRoutes = require('./routes/configRoutes');

const app = express();

app.set('trust proxy', 1);

// Health check endpoint. It is registered before any middleware
// (helmet, cors, rate limiters, auth) so external probes are never rejected.
const healthHandler = (req, res) => {
  res.status(200).json({ status: 'ok', uptime: process.uptime() });
};
app.get('/health', healthHandler);
// Keep the legacy /api/health path with the same handler/response.
app.get('/api/health', healthHandler);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    // FRONTEND_URL / CORS_ORIGIN can be "*" (or unset in production) to accept
    // requests from any origin, which keeps Lambda deployments usable behind
    // API Gateway without a fixed frontend domain.
    if (env.app.allowAllOrigins) return cb(null, true);
    if (env.app.corsOrigins.includes(origin)) return cb(null, true);
    // Allow any Render onrender.com subdomain automatically
    if (origin.endsWith('.onrender.com')) return cb(null, true);
    cb(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

app.use('/uploads', express.static(path.join(__dirname, '..', env.upload.dir)));

app.use(generalLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/landing', landingRoutes);
app.use('/api/rewards', rewardRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', publicRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/config', configRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

app.use(errorHandler);

module.exports = app;
