// Better Auth, server side. Email and password only — no OAuth provider, so
// there is nothing to register with anyone and no client secret to carry.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { captcha } from "better-auth/plugins";
import * as Sentry from "@sentry/nextjs";
import { db, schema } from "./db/index.js";
import { sendEmail } from "./email.js";

function report(error) {
  console.error("[auth]", error);
  Sentry.captureException(error);
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),

  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL,

  emailAndPassword: {
    enabled: true,
    // An account is optional and holds nothing but games, so an unproven address
    // is not worth locking anybody out over.
    requireEmailVerification: false,
    minPasswordLength: 8,
    resetPasswordTokenExpiresIn: 60 * 60, // an hour, as the email says
    // the usual reason to reset is that somebody else knows the old password
    revokeSessionsOnPasswordReset: true,
    // Not awaited: how long the answer takes would say whether the account
    // exists. The name is left out of the email because whoever opened the
    // account chose it, and that need not be the owner of the address.
    sendResetPassword: async ({ user, url }) => {
      sendEmail({
        to: user.email,
        subject: "Reset your BrainBox password",
        text:
          "Somebody asked to reset the password of the BrainBox account on this address.\n\n" +
          `Choose a new one here, within the hour:\n\n${url}\n\n` +
          "If that was not you, ignore this email and nothing changes.\n",
      }).catch(report);
    },
  },

  // Reset tokens are stored hashed, so reading the table or a backup of it is not
  // enough to take over an account.
  verification: { storeIdentifier: "hashed" },

  // Better Auth answers its own errors, so Next never sees them. A refusal (4xx)
  // is it working; anything else is ours to hear about.
  onAPIError: {
    onError: (error) => {
      if (!(error?.statusCode < 500)) report(error);
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 30, // a month
    updateAge: 60 * 60 * 24, // slide it forward at most once a day
  },

  // Bot check on the two endpoints a stranger can use to make us store or send
  // something. Off until the key is set (local dev).
  plugins: process.env.TURNSTILE_SECRET_KEY
    ? [
        captcha({
          provider: "cloudflare-turnstile",
          secretKey: process.env.TURNSTILE_SECRET_KEY,
          endpoints: ["/sign-up/email", "/request-password-reset"],
        }),
      ]
    : [],

  // The board is one small app on one domain; there is nothing to advertise.
  advanced: {
    cookiePrefix: "brainbox",
    // Rate limits are per client IP. Behind the Cloudflare Tunnel that is
    // cf-connecting-ip, named by TRUSTED_IP_HEADER. Set it only where a proxy
    // overwrites the header, or clients can forge it.
    ipAddress: {
      ipAddressHeaders: [process.env.TRUSTED_IP_HEADER, "x-forwarded-for"].filter(Boolean),
    },
  },
});

// The signed-in user, or null. Every route that touches player data goes
// through this rather than trusting anything the client sent.
export async function currentUser(headers) {
  const result = await auth.api.getSession({ headers });
  return result?.user ?? null;
}
