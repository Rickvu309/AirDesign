import type { AiraQuestion } from "@airdesign/catalog"
import type { AiraEvent, AskOptions } from "@/aira/aira-loop"

export async function askQuestion(
  id: string,
  question: AiraQuestion,
  receive: NonNullable<AskOptions["question"]>,
  signal: AbortSignal,
  update: (event: AiraEvent) => void,
  held?: { readonly detail: string | undefined },
): Promise<string | undefined> {
  const marks =
    held === undefined ? {} : { held: true as const, ...(held.detail === undefined ? {} : { detail: held.detail }) }
  update({ type: "question", id, question, ...marks })
  if (signal.aborted) return undefined
  const text = await new Promise<string | undefined>((resolve) => {
    function finish(answer: string | undefined) {
      signal.removeEventListener("abort", stop)
      resolve(answer)
    }
    function stop() {
      finish(undefined)
    }
    signal.addEventListener("abort", stop, { once: true })
    receive(id, finish)
  })
  if (text === undefined || signal.aborted) return undefined
  update({ type: "question-answered", id, text })
  return text
}
