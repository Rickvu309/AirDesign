import { executeTool } from "@/aira/aira-early"
import { sendTool } from "@/aira/aira-wire"

export type FilmFields = Readonly<Record<string, unknown>>

export async function filmNow(
  send: typeof fetch,
  rpc: number,
  deck: string,
  signal: AbortSignal,
): Promise<FilmFields | undefined> {
  const outcome = await sendTool(send, rpc, executeTool, { deck, script: "get()" }, signal).catch(() => undefined)
  const result = outcome?.ok === true ? outcome.fields?.result : undefined
  return typeof result === "object" && result !== null ? (result as FilmFields) : undefined
}

export const holdsNoShot = ({ shots }: FilmFields): boolean =>
  Array.isArray(shots) && shots.every((shot: { readonly beats?: unknown } | null) => shot?.beats === 0)
