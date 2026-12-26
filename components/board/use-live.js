"use client";

import { useEffect, useRef, useState } from "react";

// EventSource retries a dropped stream by itself, but gives up for good on an
// error status, which is also what a server mid-restart answers with.
const RETRY_MS = 30_000;

// Listens on one channel and says when something moved. It does not carry the
// thing that moved: the caller already knows how to fetch a room, and having
// one path to state rather than two is the whole point. See lib/live.js.
//
// Nothing here is load-bearing. While the stream is down, or on a build with no
// Redis, the caller keeps polling exactly as it did before.
export function useLive(channel, onMoved) {
  const [connected, setConnected] = useState(false);
  const moved = useRef(onMoved);

  useEffect(() => {
    moved.current = onMoved;
  }, [onMoved]);

  useEffect(() => {
    if (!channel) return undefined;

    let source = null;
    let retry = null;

    const open = () => {
      source = new EventSource(`/api/live?channel=${encodeURIComponent(channel)}`);
      source.onopen = () => {
        setConnected(true);
        moved.current?.(); // whatever happened while nobody was listening
      };
      source.onmessage = () => moved.current?.();
      source.onerror = () => {
        setConnected(false);
        if (source.readyState === EventSource.CLOSED) retry = setTimeout(open, RETRY_MS);
      };
    };
    open();

    return () => {
      clearTimeout(retry);
      source.close();
      setConnected(false);
    };
  }, [channel]);

  return connected;
}
