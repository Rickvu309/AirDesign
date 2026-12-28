import type { SiteLook } from "@airdesign/agent"

import { sitePage } from "./site-look.js"

export type SiteAsked =
  | { readonly html: string; readonly base: string }
  | { readonly styles: readonly (readonly [address: string, css: string])[] }
export type SiteSaid = { readonly sheets: readonly string[] } | { readonly look: SiteLook }

const say = (said: SiteSaid) => process.send?.(said)
const styles = new Map<string, string>()
let page: ReturnType<typeof sitePage> | undefined
let rounds = 0

process.on("disconnect", () => process.exit())
process.on("message", (asked: SiteAsked) => {
  if ("html" in asked) {
    page = sitePage(asked.html, new URL(asked.base))
    say({ sheets: page.sheets })
    return
  }
  for (const [address, css] of asked.styles) styles.set(address, css)
  rounds += 1
  const more = rounds === 1 ? (page?.imports(styles) ?? []) : []
  if (more.length > 0) say({ sheets: more })
  else if (page !== undefined) say({ look: page.look(styles) })
})
