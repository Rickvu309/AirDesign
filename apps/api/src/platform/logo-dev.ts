import type { Hex } from "@airdesign/doom"

import { fetchBytes, fetchImage } from "./image-fetch.js"
import type { PinnedNet } from "./pinned-net.js"
import { iconCap, sharpEnough, type SiteIcons } from "./site-icons.js"

const answerCap = 50_000
const downloadHost = "img.logo.dev"
const downloadPath = "/assets/"
const hex = /^#[0-9a-f]{6}$/i

export type LogoDev = { readonly key: string; readonly net: PinnedNet; readonly image: PinnedNet }

export type LogoDevLogo = SiteIcons & { readonly color?: Hex }

type Brand = { readonly download?: URL; readonly color?: Hex }

const field = (value: unknown, name: string): unknown =>
  typeof value === "object" && value !== null && name in value ? (value as Record<string, unknown>)[name] : undefined

function brandOf(bytes: Uint8Array): Brand {
  try {
    const data = field(JSON.parse(new TextDecoder().decode(bytes)), "data")
    const url = field(field(data, "logo"), "url")
    const colors = field(data, "colors")
    const first = Array.isArray(colors) ? field(colors[0], "hex") : undefined
    const download = typeof url === "string" && URL.canParse(url) ? new URL(url) : undefined
    return {
      ...(download?.protocol === "https:" &&
      download.hostname === downloadHost &&
      download.pathname.startsWith(downloadPath)
        ? { download }
        : {}),
      ...(typeof first === "string" && hex.test(first) ? { color: first.toLowerCase() as Hex } : {}),
    }
  } catch {
    return {}
  }
}

export async function logoDevLogo(domain: string, logoDev: LogoDev, deadline: number): Promise<LogoDevLogo> {
  const left = () => Math.max(1, deadline - Date.now())
  const answer = await fetchBytes(`https://api.logo.dev/v2/brands?${new URLSearchParams({ domain })}`, logoDev.net, {
    wait: left(),
    cap: answerCap,
    headers: { authorization: `Bearer ${logoDev.key}`, accept: "application/json" },
  })
  const { download, color } = answer.ok ? brandOf(answer.bytes) : {}
  if (download === undefined) return { ok: false, miss: "none" }
  download.searchParams.set("size", "800")
  download.searchParams.set("format", "png")
  const fetched = await fetchImage(download.href, logoDev.image, { wait: left(), cap: iconCap })
  if (!fetched.ok) return { ok: false, miss: "none" }
  if (!sharpEnough(fetched)) return { ok: false, miss: "small" }
  return { ok: true, icon: fetched, ...(color === undefined ? {} : { color }) }
}
