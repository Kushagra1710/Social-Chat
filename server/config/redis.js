import Redis from 'ioredis';

/**
 * Redis Connection for Pub/Sub
 * Uses Upstash Redis free tier (10,000 commands/day)
 * Enables horizontal scaling of WebSocket servers
 */
let redisClient = null;
let redisSub = null;

export const connectRedis = () => {
  try {
    if (!process.env.REDIS_URL) {
      console.warn('⚠️ REDIS_URL not set. Redis disabled.');
      return { redisClient: null, redisSub: null };
    }

    const rawUrl = process.env.REDIS_URL.trim();
    const isTls = rawUrl.startsWith('rediss://');
    const isUpstash = rawUrl.includes('upstash.io');
    const redisUrl = !isTls && isUpstash
      ? rawUrl.replace(/^redis:\/\//, 'rediss://')
      : rawUrl;

    const redisOptions = {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      keepAlive: 10000,
      family: 4,
      retryStrategy(times) {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
    };

    // Force TLS for Upstash (works even if REDIS_URL uses redis://)
    if (isTls || isUpstash) {
      redisOptions.tls = { rejectUnauthorized: false };
    }

    // Publisher client
    redisClient = new Redis(redisUrl, redisOptions);

    // Subscriber client (separate connection required for pub/sub)
    redisSub = new Redis(redisUrl, redisOptions);

    redisClient.once('connect', () => {
      console.log('✅ Redis publisher connected');
    });

    redisSub.once('connect', () => {
      console.log('✅ Redis subscriber connected');
    });

    redisClient.on('reconnecting', () => {
      // Silent or low-priority log
    });

    redisClient.on('error', (err) => {
      if (err.message.includes('ECONNRESET')) return; // Ignore common reset errors
      console.error('❌ Redis publisher error:', err.message);
    });

    redisSub.on('error', (err) => {
      if (err.message.includes('ECONNRESET')) return; // Ignore common reset errors
      console.error('❌ Redis subscriber error:', err.message);
    });

    return { redisClient, redisSub };
  } catch (error) {
    console.error('❌ Redis connection failed:', error.message);
    throw error;
  }
};

export const getRedisClient = () => redisClient;
export const getRedisSub = () => redisSub;

export const disconnectRedis = async () => {
  if (redisClient) await redisClient.quit();
  if (redisSub) await redisSub.quit();
  console.log('🔌 Redis connections closed');
};
