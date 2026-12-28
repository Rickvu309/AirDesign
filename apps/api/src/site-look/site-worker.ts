import { parentPort, workerData } from "node:worker_threads"

import type { SiteLook } from "@airdesign/agent"

import { sitePage } from "./site-look.js"

export type SiteAsked = { readonly html: string; readonly base: string }
export type SiteSaid = { readonly sheets: readonly string[] } | { readonly look: SiteLook }

const { html, base } = workerData as SiteAsked
const page = sitePage(html, new URL(base))
const say = (said: SiteSaid) => parentPort?.postMessage(said)
parentPort?.once("message", (styles: readonly string[]) => say({ look: page.look(styles) }))
say({ sheets: page.sheets })
