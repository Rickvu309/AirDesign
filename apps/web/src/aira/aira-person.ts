import type { AiraQuestion, person } from "@airdesign/catalog"
import type { AiraChat, AiraExchange } from "@/aira/aira-chat"
import { personAskCopy, personAskFileCopy } from "@/copy/aira-copy"
import type { Product } from "@airdesign/doom"

const webAddresses = /https?:\/\/([\p{L}\p{N}.-]+)[^\s<>"'`()[\]{}]*/giu
const namesInQuotes = /“[^”]*”/gu
const bareHosts =
  /(?<![^\s"'`“‘«()[\]{}<>*:;,|])((?:[A-Za-z0-9-]+\.)+([a-z]{2,24}))(?![\p{L}\p{N}@_-]|\.[\p{Ll}\p{N}])/gu
const fileEndings: ReadonlySet<string> = new Set(
  "png jpg jpeg webp gif svg avif heic pdf mov mp4 mkv webm mp3 wav aep ttf otf pages md txt csv json html css js jsx ts tsx xml py rb go zip psd fig sketch key doc docx ppt pptx xls xlsx".split(
    " ",
  ),
)
const hostCap = 32
const wordsCap = 8_000

export type Conversation = { readonly id: string; readonly started: number }

function hostOf(typed: string): readonly string[] {
  const address = `https://${typed.replace(/[.-]+$/u, "")}`
  return URL.canParse(address) ? [new URL(address).hostname] : []
}

const linkedHosts = (text: string) => [...text.matchAll(webAddresses)].flatMap(([, host = ""]) => hostOf(host))

const bareHostsIn = (text: string) =>
  [...text.replace(webAddresses, " ").replace(namesInQuotes, " ").matchAll(bareHosts)].flatMap(
    ([, host = "", ending = ""]) => (fileEndings.has(ending) || /^www\.[^.]+$/iu.test(host) ? [] : hostOf(host)),
  )

const siteCap = 2_000
const linkStart = /^[/?][^\s<>"'`()[\]{}*“”‘’«»…\u2014，。、！？]*/u

function siteAt(host: string, after: string): readonly string[] {
  const [path = ""] = linkStart.exec(after) ?? []
  return hostOf(host).flatMap((named) => {
    const address = `https://${named}${path.replace(/[.,;:!?]+$/u, "")}`
    return named.includes(".") && URL.canParse(address) ? [new URL(address).href] : []
  })
}

function siteIn(said: string): string | undefined {
  const text = said.slice(0, siteCap)
  if (!text.includes(".")) return undefined
  const [linked] = [...text.matchAll(webAddresses)].flatMap(([whole, host = ""]) =>
    siteAt(host, whole.replace(/^https?:\/\//iu, "").slice(host.length)),
  )
  if (linked !== undefined) return linked
  const [bare] = [...text.matchAll(bareHosts)].flatMap(({ index, 1: host = "", 2: ending = "" }) =>
    fileEndings.has(ending) ? [] : siteAt(host, text.slice(index + host.length)),
  )
  return bare
}

export const siteAsked = (exchanges: readonly AiraExchange[]): string | undefined =>
  exchanges
    .flatMap(({ asked, steps }) => [
      asked,
      ...steps.map((step) => (step.kind === "added" ? step.text : step.kind === "question" ? (step.answer ?? "") : "")),
    ])
    .map(siteIn)
    .findLast((site) => site !== undefined)

const personWords = (chat: AiraChat) =>
  chat.exchanges.flatMap((exchange) => [
    exchange.asked,
    ...exchange.steps.flatMap((step) => (step.kind === "added" ? [step.text] : [])),
  ])

const sameSite = (host: string) => (host.startsWith("www.") ? host.slice(4) : `www.${host}`)

export function personHosts(chat: AiraChat): readonly string[] {
  const words = personWords(chat)
  const typed = [...words.flatMap(linkedHosts), ...words.flatMap(bareHostsIn)].filter((host) => host.includes("."))
  return [...new Set([...typed, ...typed.map(sameSite)])].slice(0, hostCap)
}

export function personSaid(chat: AiraChat, conversation: Conversation | undefined, allowed: ReadonlySet<string>) {
  return {
    ...(conversation === undefined ? {} : { conversation: conversation.id, started: conversation.started }),
    words: personWords(chat).join("\n").slice(-wordsCap),
    hosts: personHosts(chat),
    allowed: [...allowed],
  }
}

export function personQuestion(
  product: Product,
  ask: NonNullable<ReturnType<typeof person.ask>>,
): {
  readonly question: AiraQuestion
  readonly yes: string
  readonly refused: string
  readonly allow: string
  readonly detail: string | undefined
} {
  if (ask.kind === "fetch")
    return {
      question: {
        question: personAskCopy.fetch(ask.address),
        options: [personAskCopy.fetchYes, personAskCopy.fetchNo],
      },
      yes: personAskCopy.fetchYes,
      refused: personAskFileCopy[product].fetchRefused(ask.address),
      allow: ask.allow,
      detail: undefined,
    }
  return {
    question: {
      question: personAskCopy.copy(ask),
      options: [personAskCopy.copyYes, personAskCopy.copyNo],
    },
    yes: personAskCopy.copyYes,
    refused: personAskFileCopy[product].copyRefused,
    allow: ask.allowAll,
    detail: personAskCopy.copyFrom(ask),
  }
}
