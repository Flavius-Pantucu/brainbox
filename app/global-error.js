"use client";

// Only for a failure in the root layout itself, so it cannot lean on the
// layout's fonts or styles. Everything else lands in error.js.
import { useEffect } from "react";
import { captureException } from "@sentry/browser";

export default function GlobalError({ error }) {
  useEffect(() => {
    captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ background: "#0c1725", color: "#fff", fontFamily: "sans-serif", padding: 40 }}>
        <h1>BrainBox stopped working</h1>
        <p>Reload the page to try again.</p>
      </body>
    </html>
  );
}
