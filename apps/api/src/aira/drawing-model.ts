import { airaContinueRequest, type ModelMessage } from "@airdesign/catalog"

export const drawingRest = 300_000

const drawingGuide = /^(?:(?:deck|page)\/)?illustrate(?:-[a-z]+)*(?:\.md)?$/

export type DrawingModel = {
  readonly model: string
  readonly rests: (account: string, now: number) => boolean
  readonly rest: (account: string, now: number) => void
}

export function drawingModel(model: string): DrawingModel {
  const resting = new Map<string, number>()
  return {
    model,
    rests: (account, now) => (resting.get(account) ?? 0) > now,
    rest: (account, now) => {
      for (const [other, until] of resting) if (until <= now) resting.delete(other)
      resting.set(account, now + drawingRest)
    },
  }
}

function startsRequest(message: ModelMessage): boolean {
  if (message.role !== "user") return false
  if (typeof message.content === "string") return message.content !== airaContinueRequest
  return !message.content.some(
    (block) => block.type === "tool_result" || (block.type === "text" && block.text === airaContinueRequest),
  )
}

function requestStart(messages: readonly ModelMessage[], sent: unknown): number {
  const at = typeof sent === "string" && /^\d{1,3}$/.test(sent) ? Number(sent) : -1
  return messages[at]?.role === "user" ? at : messages.findLastIndex(startsRequest)
}

export function drawsNow(messages: readonly ModelMessage[], requestAt?: unknown): boolean {
  return messages
    .slice(requestStart(messages, requestAt) + 1)
    .some(
      ({ role, content }) =>
        role === "assistant" &&
        content.some(
          (block) =>
            block.type === "tool_use" &&
            block.name === "airdesign_read_skill" &&
            typeof block.input.name === "string" &&
            drawingGuide.test(block.input.name.trim()),
        ),
    )
}
