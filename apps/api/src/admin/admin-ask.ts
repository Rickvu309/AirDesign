import type { AdminReason, AdminSource } from "@airdesign/catalog"
import { scrubbedText } from "@airdesign/catalog"

import type { AdminSettings } from "../platform/start-settings.js"

export type AdminFetch = (url: string, init: RequestInit) => Promise<Response>

export type SourceDesk = {
  readonly settings: AdminSettings
  readonly fetch: AdminFetch
  readonly now: () => number
  readonly origins: readonly string[]
  readonly wait: number
  readonly kept: Map<string, { readonly at: number; readonly answer: Promise<AdminSource<unknown>> }>
  readonly worked: Map<string, number>
}

const keptFor = 60_000

export type Json = Record<string, unknown>

class SourceFault extends Error {
  readonly reason: AdminReason
  constructor(reason: AdminReason) {
    super(reason)
    this.reason = reason
  }
}

export function record(value: unknown): Json {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : {}
}

export function rows(value: unknown): readonly unknown[] {
  if (!Array.isArray(value)) throw new SourceFault("unexpected")
  return value
}

export function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.replace(/<[^<>]*>/g, "").slice(0, 500) : fallback
}

const cut = "[Filtered]"
const secrets = [
  /\b(?:sk|pk|rk|phx|phc|phs|gh[opsu]|github_pat|glpat|lin_api|sntrys|sntryu|xox[abprs]|whsec)[_-][\w-]{6,}/gi,
  /\bre_\w{16,}/g,
  /\bA(?:KIA|SIA)[A-Z0-9]{16}\b/g,
  /\beyJ[\w-]+(?:\.[\w-]+)*/g,
  /(?<![\w-])(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{32,}/gi,
  /(?<![\w.])\d{1,3}(?:\.\d{1,3}){3}(?!\.?\w)(?::\d+)?/g,
  /(?<![\w:])(?:::1|f[cde][0-9a-f]{2}:[0-9a-f:]+)(?![\w:])/gi,
]
const secretName =
  /token|secret|passw|passphrase|pwd|^pass$|cookie|credential|authorization|session|signature|(?:api|private|access|encryption|signing)[_-]?key/i
const lostHost = /\b(ENOTFOUND|EAI_AGAIN|ECONN[A-Z]+|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH)\s+\S+/g
const innerNames = [".internal", ".local", ".lan", ".svc", ".cluster"]
const codeFile = /\.(?:[cm]?[jt]sx?|py)\b/i

function withoutNamedSecret(line: string): string {
  for (const { index } of line.matchAll(/[=:]/g)) {
    const words: string[] = line.slice(Math.max(0, index - 80), index).match(/[\w-]+/g) ?? []
    const last = words.at(-1) ?? ""
    const name = /^key$/i.test(last) ? words.slice(-2).join("_") : last
    if (secretName.test(name) && !/(?:error|exception|tokens)$/i.test(name)) return `${line.slice(0, index + 1)} ${cut}`
  }
  return line
}

function withoutOtherAddress(line: string): string {
  for (const { index } of line.matchAll(/:\/\//g)) {
    const scheme =
      line
        .slice(Math.max(0, index - 40), index)
        .match(/[a-z0-9+.-]+/gi)
        ?.at(-1) ?? ""
    if (!/^https?$/i.test(scheme)) return `${line.slice(0, index - scheme.length)}${cut}`
  }
  return line
}

function isInnerAddress(word: string): boolean {
  const start = word.indexOf("://")
  if (start === -1) return false
  const [host = ""] = word.slice(start + 3).split(/[/?#]/)
  return host.includes("@") || !host.includes(".")
}

function isInner(word: string): boolean {
  if (
    isInnerAddress(word) ||
    (codeFile.test(word) && /[/\\]|:\d/.test(word)) ||
    /^\(?[a-z][\w-]*:\d{4,5}\b/i.test(word)
  )
    return true
  if (word.includes("/") && /:\d/.test(word.slice(word.indexOf("/")))) return true
  if (word.includes(":") && word.indexOf(":") < word.lastIndexOf("@")) return true
  return word
    .toLowerCase()
    .split(/[^\w.-]/)
    .map((name) => (name.endsWith(".") ? name.slice(0, -1) : name))
    .some((name) => name === "localhost" || innerNames.some((inner) => name.endsWith(inner)))
}

function withoutStack(line: string): string {
  const parts = line.split(/\sat\s/i)
  const frame = parts.findIndex((part) =>
    part.split(/\s/).some((word) => /:\d+:\d/.test(word) && /[/(]|\.[a-z]/i.test(word)),
  )
  return frame < 1 ? line : parts.slice(0, frame).join(" at ")
}

export function shownWords(value: unknown, fallback = ""): string {
  const first = text(value)
    .split(/[\r\n]/)
    .find((line) => line.trim() !== "")
  const line = withoutOtherAddress(withoutNamedSecret(withoutStack(first ?? fallback).trim()))
  const outer = line
    .replace(lostHost, `$1 ${cut}`)
    .replace(/\S+/g, (word) => (isInnerAddress(word) ? cut : word))
    .replace(/[^\s"'<>,]+/g, (word) => (isInner(word) ? cut : word))
  return scrubbedText(secrets.reduce((left, secret) => left.replace(secret, cut), outer)) || fallback
}

export function whole(value: unknown): number {
  const number = typeof value === "string" && value !== "" ? Number(value) : value
  if (typeof number !== "number" || !Number.isFinite(number) || number < 0) throw new SourceFault("unexpected")
  return Math.floor(number)
}

export function iso(value: unknown): string {
  const at = typeof value === "number" ? new Date(value * 1000) : new Date(String(value))
  if (Number.isNaN(at.getTime())) throw new SourceFault("unexpected")
  return at.toISOString()
}

export function link(value: unknown): string {
  const url = new URL(String(value))
  if (url.protocol !== "https:") throw new SourceFault("unexpected")
  return url.href
}

function spent(headers: Headers): boolean {
  return (
    headers.has("retry-after") ||
    [...headers].some(([name, left]) => /^x-ratelimit-(?:.+-)?remaining$/.test(name) && left.trim() === "0")
  )
}

function reasonOf({ status, headers }: Response): AdminReason {
  if (status === 429 || ((status === 400 || status === 403) && spent(headers))) return "limited"
  if (status === 401 || status === 403) return "refused"
  return status >= 500 ? "down" : "unexpected"
}

function saidReason(said: string): AdminReason | undefined {
  if (said.includes("RATELIMITED")) return "limited"
  return said.includes("AUTHENTICATION_ERROR") ? "refused" : undefined
}

export async function asked(desk: SourceDesk, url: string, init: RequestInit = {}): Promise<{ json: unknown }> {
  const signal = AbortSignal.timeout(desk.wait)
  try {
    const response = await desk.fetch(url, { ...init, redirect: "manual", signal })
    if (!response.ok) {
      if (response.status === 400) throw new SourceFault(saidReason(await response.text()) ?? reasonOf(response))
      await response.body?.cancel()
      throw new SourceFault(reasonOf(response))
    }
    return { json: await response.json() }
  } catch (error) {
    if (error instanceof SourceFault) throw error
    if (signal.aborted) throw new SourceFault("slow")
    throw new SourceFault(error instanceof SyntaxError ? "unexpected" : "down")
  }
}

export function kept<Data>(
  desk: SourceDesk,
  key: string,
  settings: readonly string[] | undefined,
  read: () => Promise<{ readonly data: Data; readonly link?: string }>,
): Promise<AdminSource<Data>> {
  if (settings !== undefined) return Promise.resolve({ state: "off", settings: [...settings] })
  const now = desk.now()
  const found = desk.kept.get(key)
  if (found !== undefined && now - found.at < keptFor) return found.answer as Promise<AdminSource<Data>>
  const [service = key] = key.split(":")
  const answer: Promise<AdminSource<Data>> = read().then(
    (live) => {
      desk.worked.set(service, desk.now())
      return { state: "live", ...live }
    },
    (error: unknown) => {
      if (desk.kept.get(key)?.answer === answer) desk.kept.delete(key)
      const worked = desk.worked.get(service)
      return {
        state: "unreachable",
        reason: error instanceof SourceFault ? error.reason : "unexpected",
        worked: worked === undefined ? null : new Date(worked).toISOString(),
      }
    },
  )
  desk.kept.set(key, { at: now, answer })
  return answer
}
