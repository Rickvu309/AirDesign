import { pageView } from "./page-view"

export const appOrigin = () => import.meta.env.PUBLIC_APP_ORIGIN

export function startPageViews(): void {
  const key = import.meta.env.PUBLIC_POSTHOG_KEY
  if (!import.meta.env.PROD || import.meta.env.MODE !== "hosted" || !key) return
  void import("posthog-js").then(({ default: posthog }) => {
    posthog.init(key, {
      api_host: "https://e.airdesign.app",
      ui_host: "https://us.posthog.com",
      persistence: "memory",
      loaded: (client) => client.register({ $geoip_disable: true }),
      autocapture: false,
      capture_pageview: true,
      capture_pageleave: false,
      save_campaign_params: false,
      save_referrer: true,
      disable_session_recording: true,
      disable_surveys: true,
      disable_external_dependency_loading: true,
      advanced_disable_flags: true,
      person_profiles: "identified_only",
      before_send: pageView,
    })
  })
}
