const requests = new Map();

const userRateLimit = (maxRequests = 100, windowSeconds = 60) => {
  return (req, res, next) => {
    const userId = req.user?.id || req.ip;
    const now = Date.now();
    const windowMs = windowSeconds * 1000;

    if (!requests.has(userId)) {
      requests.set(userId, []);
    }

    // Remove requisições fora da janela de tempo
    const userRequests = requests.get(userId).filter(time => now - time < windowMs);
    userRequests.push(now);
    requests.set(userId, userRequests);

    const remaining = maxRequests - userRequests.length;

    // Adiciona headers informativos
    res.setHeader('X-RateLimit-Limit', maxRequests);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, remaining));
    res.setHeader('X-RateLimit-Window', `${windowSeconds}s`);

    if (userRequests.length > maxRequests) {
      return res.status(429).json({
        success: false,
        message: `Limite de ${maxRequests} requisições por ${windowSeconds}s atingido`,
        retryAfter: `${windowSeconds}s`
      });
    }

    next();
  };
};

module.exports = { userRateLimit };