import { airaRoutes, type ToolAnswer, type ToolCall } from "@airdesign/catalog"
import { toolAnswer } from "@/aira/aira-answers"
import { fieldsOf } from "@/lib/fields-of"

export const pageLeft = "page-left"

export function stoppedAnswer(call: ToolCall): ToolAnswer {
  return toolAnswer(call.id, "The person stopped the run before this call. Nothing landed.", false)
}

export async function stopAsk(send: typeof fetch, ask: string, call?: { deck: string; once: string }) {
  try {
    const response = await send(airaRoutes.stop.path, {
      method: airaRoutes.stop.method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(call === undefined ? { ask } : { ask, call }),
    })
    const runId = fieldsOf(await response.json())?.runId
    return typeof runId === "string" ? runId : undefined
  } catch {
    return undefined
  }
}
