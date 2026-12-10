import { buildSettings } from "@/lib/build-settings"

export function signInAddress(page: { readonly pathname: string; readonly search: string }): string {
  const base = buildSettings.signIn
  return `${base}?next=${encodeURIComponent(`${page.pathname}${page.search}`)}`
}
