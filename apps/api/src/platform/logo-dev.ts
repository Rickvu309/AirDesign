import { fetchBytes, fetchImage } from "./image-fetch.js"
import type { PinnedNet } from "./pinned-net.js"
import { sharpEnough, type SiteIcons } from "./site-icons.js"

const answerCap = 50_000
const cdnHost = "img.logo.dev"

export type LogoDev = { readonly key: string; readonly net: PinnedNet; readonly image: PinnedNet }

function downloadOf(bytes: Uint8Array): string | undefined {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes))
    const data = typeof parsed === "object" && parsed !== null && "data" in parsed ? parsed.data : undefined
    const url = typeof data === "object" && data !== null && "url" in data ? data.url : undefined
    return typeof url === "string" && URL.canParse(url) ? url : undefined
  } catch {
    return undefined
  }
}

export async function logoDevLogo(domain: string, logoDev: LogoDev, deadline: number): Promise<SiteIcons> {
  const left = () => Math.max(1, deadline - Date.now())
  const answer = await fetchBytes(
    `https://api.logo.dev/v2/brands/logo?${new URLSearchParams({ domain })}`,
    logoDev.net,
    {
      wait: left(),
      cap: answerCap,
      headers: { authorization: `Bearer ${logoDev.key}`, accept: "application/json" },
    },
  )
  const download = answer.ok ? downloadOf(answer.bytes) : undefined
  if (download === undefined) return { ok: false, miss: "none" }
  const url = new URL(download)
  if (url.hostname === cdnHost) return { ok: false, miss: "none" }
  url.searchParams.set("size", "800")
  url.searchParams.set("format", "png")
  const fetched = await fetchImage(url.href, logoDev.image, { wait: left() })
  if (!fetched.ok) return { ok: false, miss: "none" }
  return sharpEnough(fetched) ? { ok: true, icon: fetched } : { ok: false, miss: "small" }
}
