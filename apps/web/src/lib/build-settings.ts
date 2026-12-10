const mode = import.meta.env.MODE === "hosted" ? "production" : import.meta.env.MODE

export const buildSettings = {
  signIn: import.meta.env.VITE_SIGN_IN_URL || "/sign-in",
  intercomAppId: import.meta.env.VITE_INTERCOM_APP_ID,
  sentry: { MODE: mode, VITE_SENTRY_DSN: import.meta.env.VITE_SENTRY_DSN },
  replay: { MODE: mode, VITE_POSTHOG_KEY: import.meta.env.VITE_POSTHOG_KEY },
} as const
