import type { Hex } from "@airdesign/doom"

import { fetchBytes, fetchImage } from "./image-fetch.js"
import { imageAddress } from "./web-address.js"
import type { PinnedNet } from "./pinned-net.js"
import { iconCap, sharpEnough, type SiteIcons } from "./site-icons.js"

const answerCap = 50_000
const downloadHost = "img.logo.dev"
const downloadPath = "/assets/"
const hex = /^#[0-9a-f]{6}$/i

export const shownLogoAddress = (url: URL): string =>
  url.hostname === downloadHost ? `${url.origin}${url.pathname}` : url.href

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

export async function logoDevLogo(
  domain: string,
  logoDev: LogoDev,
  deadline: number,
  lane: string,
): Promise<LogoDevLogo> {
  const left = () => Math.max(1, deadline - Date.now())
  const brands = imageAddress(`https://api.logo.dev/v2/brands?${new URLSearchParams({ domain })}`)
  const answer =
    brands === null
      ? undefined
      : await fetchBytes(brands, logoDev.net, {
          wait: left(),
          cap: answerCap,
          headers: { authorization: `Bearer ${logoDev.key}`, accept: "application/json" },
        })
  const { download, color } = answer?.ok === true ? brandOf(answer.bytes) : {}
  if (answer?.ok === false && answer.refusal === "timeout") return { ok: false, miss: "none", cut: true }
  if (download === undefined) return { ok: false, miss: "none" }
  download.searchParams.set("size", "800")
  download.searchParams.set("format", "png")
  const address = imageAddress(download.href)
  const fetched =
    address === null ? undefined : await fetchImage(address, logoDev.image, { wait: left(), cap: iconCap, lane })
  if (fetched === undefined) return { ok: false, miss: "none" }
  if (!fetched.ok)
    return {
      ok: false,
      miss: "none",
      ...(fetched.refusal === "busy" || fetched.refusal === "timeout" ? { cut: true } : {}),
    }
  if (!sharpEnough(fetched)) return { ok: false, miss: "small" }
  return { ok: true, icon: fetched, ...(color === undefined ? {} : { color }) }
}
