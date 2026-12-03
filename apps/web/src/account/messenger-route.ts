export function messengerRoute(path: string, mobile: boolean): boolean {
  if (path === "/screens" || path.startsWith("/screens/")) return false
  return !(mobile && /^\/s\/[A-Za-z0-9_-]{1,64}$/.test(path))
}
