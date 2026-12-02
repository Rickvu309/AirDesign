import { bytesOf, limits } from "@airdesign/doom"

import { filled, type Property, text } from "./block-props.js"

export type Post = {
  readonly role: string
  readonly person?: string
  readonly vacant?: boolean
  readonly staff?: boolean
  readonly reports?: readonly Post[]
}

export function posts(fallback: readonly Post[]): Property<readonly Post[]> {
  const line = filled("")
  const words = text("")
  const keys: ReadonlySet<string> = new Set(["role", "person", "vacant", "staff", "reports"])
  const yesOrNo = (value: unknown) => value === undefined || typeof value === "boolean"
  const isPost = (value: unknown): value is Post => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    const { role, person, vacant, staff, reports } = value as Record<string, unknown>
    return (
      Object.keys(value).every((key) => keys.has(key)) &&
      line.accepts(role) &&
      (person === undefined || (words.accepts(person) && !person.includes("\n"))) &&
      yesOrNo(vacant) &&
      yesOrNo(staff) &&
      (reports === undefined || isList(reports))
    )
  }
  const isList = (value: unknown): value is readonly Post[] => Array.isArray(value) && value.every(isPost)
  return {
    type: "a list holding one head post, or two heads in current and proposed order for comparison. Each post is { role, person?, vacant?, staff?, reports? }: role names the role or unit, person the person in it, vacant true for an empty post, staff true for an adviser drawn beside its manager, reports the posts under it",
    default: fallback,
    accepts: (value): value is readonly Post[] =>
      isList(value) && value.length > 0 && bytesOf(JSON.stringify(value)) <= limits.valueBytes,
  }
}
