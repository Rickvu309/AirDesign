import type { ScreenLayout } from "@/lib/screen-layout"

export function messengerRoute(path: string, layout: ScreenLayout): boolean {
  if (path === "/screens" || path.startsWith("/screens/") || path.startsWith("/p/")) return false
  return !(layout === "aira" && /^\/s\/[A-Za-z0-9_-]{1,64}$/.test(path))
}
