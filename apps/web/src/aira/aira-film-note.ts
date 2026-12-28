import { executeTool } from "@/aira/aira-early"
import { sendTool } from "@/aira/aira-wire"

export async function filmNow(
  send: typeof fetch,
  rpc: number,
  deck: string,
  signal: AbortSignal,
): Promise<string | undefined> {
  const outcome = await sendTool(send, rpc, executeTool, { deck, script: "get()" }, signal).catch(() => undefined)
  if (outcome?.ok !== true || outcome.fields?.result === undefined) return undefined
  return JSON.stringify(outcome.fields.result)
}
