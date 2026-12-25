import { limits } from "@airdesign/doom"
import * as z from "zod/v4"

export const nextEditsLimit = 49

type Edit = Readonly<Record<string, unknown>>
export type NextEdit<Sent = Edit> = { readonly edit: Sent; readonly after: readonly (string | null)[] }

export const nextInput = <Input extends z.ZodType>(edit: Input) =>
  z
    .array(z.strictObject({ edit, after: z.array(z.string().max(limits.clientName).nullable()).readonly() }))
    .max(nextEditsLimit)
    .readonly()

const onLanded = ({ edit, after }: NextEdit, revs: ReadonlyMap<unknown, number>): Edit | undefined => {
  if (after.some((once) => once !== null && !revs.has(once))) return undefined
  if (!Array.isArray(edit.writes)) return edit
  const writes = (edit.writes as readonly object[]).map((write, index) => {
    const once = after[index] ?? null
    return once === null ? write : { ...write, base: revs.get(once) }
  })
  return { ...edit, writes }
}

export async function landInTurn<Answer extends { readonly ok: boolean; readonly rev?: number }>(
  first: Edit,
  next: readonly NextEdit[],
  land: (edit: Edit) => Promise<Answer>,
): Promise<Answer | (Answer & { readonly next: true })> {
  let last = await land(first)
  if (!last.ok) return last
  const revs = new Map([[first.once, last.rev!]])
  for (const each of next) {
    const edit = onLanded(each, revs)
    const answer = edit === undefined ? undefined : await land(edit)
    if (edit === undefined || answer?.ok !== true) break
    revs.set(edit.once, answer.rev!)
    last = answer
  }
  return { ...last, next: true }
}
