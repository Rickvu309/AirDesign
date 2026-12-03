export const intercomTokenRoute = { method: "GET", path: "/intercom/token" } as const

export function readIntercomToken(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null || !("token" in body)) return undefined
  return typeof body.token === "string" && body.token !== "" ? body.token : undefined
}
