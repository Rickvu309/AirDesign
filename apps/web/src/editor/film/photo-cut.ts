import { readStoredPicture } from "@airdesign/catalog"
import type { photoAsk } from "../photo-edit/index"

type Ask = Pick<ReturnType<typeof photoAsk>, "bake">
export type Cut = { readonly asset: string } | "whole" | "failed"

const again = 3_000
const patience = 300_000

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
  })

export async function cutOf(
  ask: Ask,
  photo: string,
  signal: AbortSignal,
  time: Pick<Performance, "now"> = performance,
  wait = pause,
): Promise<Cut> {
  const asset = readStoredPicture(photo)
  if (asset === undefined) return "failed"
  const started = time.now()
  while (!signal.aborted) {
    const answer = await ask.bake(asset, { cutOut: {} }, signal)
    if (answer.ok) return answer.asset === asset ? "whole" : { asset: answer.asset }
    if (answer.refusal === "subject" || answer.refusal === "picture") return "whole"
    if (answer.refusal !== "waiting" || time.now() - started >= patience) return "failed"
    await wait(again, signal)
  }
  return "failed"
}
