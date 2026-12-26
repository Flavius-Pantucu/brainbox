import * as Sentry from "@sentry/nextjs";

// Server errors go to GlitchTip, which speaks Sentry's protocol. Pods cannot
// resolve the tailnet host, so SENTRY_DSN there is GlitchTip's in-cluster
// address. No DSN and the SDK stays off.
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    tracesSampleRate: 0, // errors only
    sendDefaultPii: false,
  });
}

export const onRequestError = Sentry.captureRequestError;
