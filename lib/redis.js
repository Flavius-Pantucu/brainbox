// The shared Redis: where live rooms sit (lib/rooms-store.js) and what carries
// the word that one of them moved (lib/live.js). Unset REDIS_URL and neither
// uses it: rooms go to Postgres and the board polls.
import { Redis } from "ioredis";

// The instance is shared with other apps, and this app's login can only touch
// keys and channels that start with this. Written out at every use, because
// ioredis's own keyPrefix does not cover pub/sub channels.
export const PREFIX = "brainbox:";

export const redisConfigured = () => !!process.env.REDIS_URL;

// redis+sentinel://user:pass@host:26379/mymaster asks the Sentinels at host
// which node is the primary, and follows failovers. The cluster uses that form;
// a plain redis:// URL connects directly.
function options(url) {
  const u = new URL(url);
  return {
    sentinels: [{ host: u.hostname, port: Number(u.port) || 26379 }],
    name: decodeURIComponent(u.pathname.slice(1)) || "mymaster",
    username: decodeURIComponent(u.username) || undefined,
    password: decodeURIComponent(u.password) || undefined,
    // reconnect when a new primary is announced, not when the old one times out
    failoverDetector: true,
  };
}

function connect() {
  const url = process.env.REDIS_URL;
  const client = url.startsWith("redis+sentinel://") ? new Redis(options(url)) : new Redis(url);
  // without a listener every failed reconnect prints a stack trace
  client.on("error", (error) => console.warn(`[redis] ${error.message}`));
  return client;
}

// On globalThis because Next bundles each route apart and reloads modules in
// development, and either would otherwise open more connections.
export const redis = () => (globalThis.__brainboxRedis ??= connect());

// A connection that has subscribed can run nothing else, so it needs its own.
export const subscriber = () => (globalThis.__brainboxSubscriber ??= connect());
