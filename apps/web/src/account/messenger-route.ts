const linkedPage = /^\/[pst]\/[A-Za-z0-9_-]{1,64}$/

export function messengerRoute(path: string): boolean {
  return !(path === "/screens" || path.startsWith("/screens/") || path.startsWith("/p/") || linkedPage.test(path))
}
