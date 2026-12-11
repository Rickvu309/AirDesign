import { intercomTokenRoute, readIntercomToken } from "@airdesign/catalog"

type Settings = Parameters<typeof import("@intercom/messenger-js-sdk").default>[0]

export type MessengerSdk = {
  readonly default: (settings: Settings) => void
  readonly show: () => void
  readonly update: (settings: { readonly last_request_at: number }) => void
  readonly shutdown: () => void
  readonly onUnreadCountChange: (callback: (unread: number) => void) => void
}

type MessengerState = { readonly ready: boolean; readonly unread: number }

type MessengerStart = {
  readonly appId: string | undefined
  readonly color: string
  readonly send?: typeof fetch
  readonly load?: () => Promise<MessengerSdk>
}

const closed: MessengerState = { ready: false, unread: 0 }
const listeners = new Set<() => void>()
let state = closed
let booted: MessengerSdk | undefined
let starting = false
let wanted = false

function publish(next: MessengerState) {
  state = next
  for (const listener of listeners) listener()
}

export function messengerState(): MessengerState {
  return state
}

export function subscribeMessenger(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function isSdk(value: unknown): value is MessengerSdk {
  return (
    typeof value === "object" &&
    value !== null &&
    ["default", "show", "update", "shutdown", "onUnreadCountChange"].every(
      (name) => typeof Reflect.get(value, name) === "function",
    )
  )
}

export async function loadMessengerSdk(
  load: () => Promise<unknown> = () => import("@intercom/messenger-js-sdk"),
): Promise<MessengerSdk> {
  const loaded = await load()
  if (isSdk(loaded)) return loaded
  const wrapped: unknown = typeof loaded === "object" && loaded !== null ? Reflect.get(loaded, "default") : undefined
  if (isSdk(wrapped)) return wrapped
  throw new TypeError("The Intercom SDK did not load as expected.")
}

async function signedToken(send: typeof fetch): Promise<string | undefined> {
  try {
    const answer = await send(intercomTokenRoute.path, {
      method: intercomTokenRoute.method,
      credentials: "same-origin",
    })
    if (!answer.ok) return undefined
    return readIntercomToken(await answer.json().catch(() => undefined))
  } catch {
    return undefined
  }
}

export async function startMessenger({
  appId,
  color,
  send = fetch,
  load = loadMessengerSdk,
}: MessengerStart): Promise<void> {
  wanted = true
  if (!appId || booted !== undefined || starting) return
  starting = true
  try {
    const token = await signedToken(send)
    if (token === undefined) return
    const sdk = await load().catch(() => undefined)
    if (sdk === undefined || !wanted) return
    sdk.default({
      app_id: appId,
      region: "us",
      hide_default_launcher: true,
      intercom_user_jwt: token,
      action_color: color,
      background_color: color,
      theme_mode: "light",
    })
    booted = sdk
    publish({ ready: true, unread: 0 })
    sdk.onUnreadCountChange((unread: number) => publish({ ready: true, unread }))
  } finally {
    starting = false
  }
}

export function showMessenger(): void {
  booted?.show()
}

function pauseMessenger(): void {
  wanted = false
  booted?.shutdown()
  booted = undefined
  if (state !== closed) publish(closed)
}

export function updateMessenger(shown: boolean): void {
  if (shown) booted?.update({ last_request_at: Math.floor(Date.now() / 1000) })
  else pauseMessenger()
}

function cookieDomains(hostname: string): readonly string[] {
  const labels = hostname.split(".")
  return labels.slice(0, -1).map((_, index) => labels.slice(index).join("."))
}

export function stopMessenger(page: Document = document): void {
  pauseMessenger()
  const names = page.cookie
    .split(";")
    .map((pair) => pair.split("=")[0]?.trim() ?? "")
    .filter((name) => name.startsWith("intercom-"))
  for (const name of names)
    for (const domain of ["", ...cookieDomains(page.location.hostname).map((each) => `; domain=${each}`)])
      page.cookie = `${name}=; max-age=0; path=/${domain}`
}
