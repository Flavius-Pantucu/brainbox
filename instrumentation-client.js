// @sentry/browser, not @sentry/nextjs: the Next one adds 80 kB to every page for
// tracing that is switched off here.
import { init } from "@sentry/browser";

// Browser errors, to the same GlitchTip project. Baked in at build time.
init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  sendDefaultPii: false,
});
