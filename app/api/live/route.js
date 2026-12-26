// Server-sent events for one room or lobby: a version number each time it moves.
//
// The channel is not checked against a real room. It carries nothing but that
// number, anyone holding the code can already join the room itself, and
// checking would cost a store read on every reconnect.
import { listen, liveOn, validChannel } from "../../../lib/live";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// a comment line now and then, so Cloudflare does not close a quiet stream
const HEARTBEAT_MS = 25_000;
// then the browser reconnects by itself, so no abandoned stream lives forever
const MAX_STREAM_MS = 15 * 60_000;

export async function GET(request) {
  // Not an error, just the polling build: the client stays on its loop.
  if (!liveOn()) return Response.json({ error: "not-configured" }, { status: 503 });

  const channel = new URL(request.url).searchParams.get("channel");
  if (!validChannel(channel)) return Response.json({ error: "bad-channel" }, { status: 400 });

  const encoder = new TextEncoder();
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const send = (text) => writer.write(encoder.encode(text)).catch(() => {});

  let off;
  try {
    off = await listen(channel, (message) => send(`data: ${message}\n\n`));
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503 });
  }

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(heartbeat);
    clearTimeout(expiry);
    off();
    writer.close().catch(() => {});
  };
  const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);
  const expiry = setTimeout(stop, MAX_STREAM_MS);
  // the reader going away, however it goes
  writer.closed.then(stop, stop);
  request.signal.addEventListener("abort", stop);
  if (request.signal.aborted) stop();

  send("retry: 3000\n\n");

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      // no-transform also stops gzip from buffering the stream
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
