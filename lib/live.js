// Telling the other browsers that something moved.
//
// Not a transport: the room still lives in Redis or Postgres and the client
// still fetches it over HTTP. All that goes down this channel is a version
// number — "there is something past N" — and the client asks for it the same
// way it always has. That keeps one shape of state instead of two, and means a
// dropped connection degrades to the polling that was already there.
//
// Redis pub/sub between servers, server-sent events to the browser
// (app/api/live). Unset REDIS_URL and the board polls, which is a supported way
// to run, not a broken one.
import { PREFIX, redis, redisConfigured, subscriber } from "./redis.js";

export const liveOn = redisConfigured;

export const roomChannel = (code) => `room:${String(code).toUpperCase()}`;
export const lobbyChannel = (code) => `lobby:${String(code).toUpperCase()}`;

// Only a name and a code can appear in a channel, so a client cannot listen to
// anything else by dressing the parameter up.
const SHAPE = /^(room|lobby):[A-Z0-9]{4,6}$/;
export const validChannel = (name) => SHAPE.test(String(name || ""));

const topic = (channel) => `${PREFIX}rt:${channel}`;

// Not awaited by anyone: a Redis that is slow to answer must not hold up the
// move that was just saved. If the word never leaves, the other side polls.
export function announce(channel, version) {
  if (!liveOn()) return;
  redis()
    .publish(topic(channel), JSON.stringify({ version }))
    .catch((error) => console.warn(`[live] could not announce ${channel}: ${error.message}`));
}

// topic -> { fns, ready }. One Redis subscription however many browsers listen.
function topics() {
  if (!globalThis.__brainboxTopics) {
    const held = (globalThis.__brainboxTopics = new Map());
    subscriber().on("message", (key, message) => held.get(key)?.fns.forEach((fn) => fn(message)));
  }
  return globalThis.__brainboxTopics;
}

// Resolves to the function that stops listening, once Redis has confirmed the
// subscription. Nothing announced after that is missed.
export async function listen(channel, fn) {
  const held = topics();
  const key = topic(channel);
  let entry = held.get(key);
  if (!entry) {
    entry = { fns: new Set(), ready: subscriber().subscribe(key) };
    held.set(key, entry);
  }
  entry.fns.add(fn);

  const off = () => {
    entry.fns.delete(fn);
    if (entry.fns.size || held.get(key) !== entry) return;
    held.delete(key);
    subscriber().unsubscribe(key).catch(() => {});
  };
  try {
    await entry.ready;
  } catch (error) {
    off();
    throw error;
  }
  return off;
}
