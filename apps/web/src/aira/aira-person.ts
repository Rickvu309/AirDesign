import type { AiraQuestion, person } from "@airdesign/catalog"
import type { AiraChat } from "@/aira/aira-chat"
import { personAskCopy, personAskFileCopy } from "@/copy/aira-copy"
import type { Product } from "@airdesign/doom"

const addresses = /https?:\/\/[^\s<>"'`()[\]{}]+/giu
const hostCap = 32
const wordsCap = 8_000

export type Conversation = { readonly id: string; readonly started: number }

function hostsIn(text: string): readonly string[] {
  return [...text.matchAll(addresses)].flatMap(([address]) =>
    URL.canParse(address) ? [new URL(address).hostname.toLowerCase()] : [],
  )
}

const personWords = (chat: AiraChat) =>
  chat.exchanges.flatMap((exchange) => [
    exchange.asked,
    ...exchange.steps.flatMap((step) => (step.kind === "added" ? [step.text] : [])),
  ])

export function personHosts(chat: AiraChat): readonly string[] {
  return [...new Set(personWords(chat).flatMap(hostsIn))].filter((host) => host.includes(".")).slice(0, hostCap)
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
