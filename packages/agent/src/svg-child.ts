import { converted, type SvgJob, type SvgPicture } from "./svg-convert.js"
import type { Refusal, Refuser } from "./svg-sheet.js"
import { endWithParent } from "./svg-watch.js"

export type SvgAsked = SvgJob & { readonly id: number }
export type SvgAnswer = { readonly made: SvgPicture } | { readonly refused: Refusal } | { readonly failed: true }
export type FromSvgChild =
  | { readonly ready: true }
  | { readonly id: number; readonly slowest: string }
  | { readonly id: number; readonly answer: SvgAnswer }

class Refused extends Error {
  readonly refusal: Refusal
  constructor(refusal: Refusal) {
    super(refusal.note)
    this.refusal = refusal
  }
}

const send = (message: FromSvgChild) => process.send?.(message)

function answerTo(job: SvgAsked): SvgAnswer {
  const at: Refuser = {
    refuse: (code, note, field) => {
      throw new Refused({ code, note, ...(field === undefined ? {} : { field }) })
    },
    slowest: (slowest) => send({ id: job.id, slowest }),
  }
  try {
    return { made: converted(at, job) }
  } catch (error) {
    if (error instanceof Refused) return { refused: error.refusal }
    if (error instanceof RangeError)
      return { refused: { code: "limit", note: "Its groups nest too deep. Draw it with fewer groups inside groups." } }
    return { failed: true }
  }
}

endWithParent()
process.on("message", (job: SvgAsked) => send({ id: job.id, answer: answerTo(job) }))
send({ ready: true })
