type Load = () => Promise<unknown>

const launcherAboveTicker = 64

const field = (value: unknown, name: string): unknown =>
  typeof value === "object" && value !== null ? Reflect.get(value, name) : undefined

export function messengerShown(pathname: string): boolean {
  return !/^\/sign-in(?:\/|$)/.test(pathname)
}

export async function startSiteMessenger(
  appId: string,
  color: string,
  load: Load = () => import("@intercom/messenger-js-sdk"),
): Promise<void> {
  const loaded = await load().catch(() => undefined)
  const outer = field(loaded, "default")
  const boot = typeof outer === "function" ? outer : field(outer, "default")
  if (typeof boot !== "function") return
  Reflect.apply(boot, undefined, [
    {
      app_id: appId,
      region: "us",
      action_color: color,
      background_color: color,
      theme_mode: "light",
      vertical_padding: launcherAboveTicker,
    },
  ])
}
