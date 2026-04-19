const fs = require('fs');
const path = require('path');

const logFile = path.join(__dirname, '../logs/app.log');

// Garante que a pasta logs existe
if (!fs.existsSync(path.join(__dirname, '../logs'))) {
  fs.mkdirSync(path.join(__dirname, '../logs'));
}

const log = (level, message, meta = {}) => {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...meta
  };

  const line = JSON.stringify(entry);
  console.log(line);
  fs.appendFileSync(logFile, line + '\n');
};

const logger = {
  info:  (msg, meta) => log('INFO',  msg, meta),
  warn:  (msg, meta) => log('WARN',  msg, meta),
  error: (msg, meta) => log('ERROR', msg, meta),
};

// Middleware de requisições HTTP
const requestLogger = (req, res, next) => {
  const start = Date.now();

  res.on('finish', () => {
    logger.info('HTTP Request', {
      method:     req.method,
      url:        req.originalUrl,
      status:     res.statusCode,
      duration:   `${Date.now() - start}ms`,
      userId:     req.user?.id || 'anonymous'
    });
  });

  next();
};

module.exports = { logger, requestLogger };