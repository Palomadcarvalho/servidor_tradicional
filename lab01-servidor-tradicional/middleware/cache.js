const cache = new Map();

const cacheMiddleware = (ttlSeconds = 60) => {
  return (req, res, next) => {
    // Só aplica cache em GET
    if (req.method !== 'GET') return next();

    const key = `${req.user?.id}:${req.originalUrl}`;
    const cached = cache.get(key);

    if (cached && Date.now() < cached.expiresAt) {
      return res.json({ ...cached.data, fromCache: true });
    }

    // Intercepta o res.json para salvar no cache
    const originalJson = res.json.bind(res);
    res.json = (data) => {
      if (res.statusCode === 200) {
        cache.set(key, {
          data,
          expiresAt: Date.now() + ttlSeconds * 1000
        });
      }
      return originalJson(data);
    };

    next();
  };
};

// Limpa o cache de um usuário (chamar após criar/editar/deletar tarefa)
const clearUserCache = (userId) => {
  for (const key of cache.keys()) {
    if (key.startsWith(`${userId}:`)) {
      cache.delete(key);
    }
  }
};

module.exports = { cacheMiddleware, clearUserCache };