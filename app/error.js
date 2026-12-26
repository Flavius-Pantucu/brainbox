"use client";

import { useEffect } from "react";
import { captureException } from "@sentry/browser";

export default function PageError({ error, reset }) {
  // a boundary hides the error from the SDK's own handlers
  useEffect(() => {
    captureException(error);
  }, [error]);

  return (
    <div className="board__inner play__head" style={{ display: "block", paddingTop: 80, paddingBottom: 120 }}>
      <p className="zone-label">Something slipped</p>
      <h1 className="play__title">This plate fell off its hook</h1>
      <p className="note" style={{ marginTop: 20 }}>
        The page stopped working. Trying again usually puts it back.
      </p>
      <button type="button" className="key" style={{ marginTop: 28 }} onClick={reset}>
        Try again
      </button>
    </div>
  );
}
