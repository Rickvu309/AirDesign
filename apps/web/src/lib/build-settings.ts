const mode = import.meta.env.MODE === "hosted" ? "production" : import.meta.env.MODE

export const buildSettings = {
  films: import.meta.env.VITE_AIR_MOTION === "on",
  signIn: import.meta.env.VITE_SIGN_IN_URL || "/sign-in",
  intercomAppId: import.meta.env.VITE_INTERCOM_APP_ID,
  sentry: { MODE: mode, VITE_SENTRY_DSN: import.meta.env.VITE_SENTRY_DSN, VITE_COMMIT: import.meta.env.VITE_COMMIT },
  replay: { MODE: mode, VITE_POSTHOG_KEY: import.meta.env.VITE_POSTHOG_KEY, VITE_COMMIT: import.meta.env.VITE_COMMIT },
} as const
