import { type Schema, type Swap } from "../tree/index.js"
import { definitionNamed } from "./block-names.js"

type NamedPicture = { readonly name: string; readonly field: string }

export function picturesOf(name: unknown, raw: unknown, assets: ReadonlyMap<string, string> = new Map()) {
  const schema: Schema | undefined = typeof name === "string" ? definitionNamed(name)?.props : undefined
  const named: NamedPicture[] = []
  const swap: Swap = (picture, field) => {
    named.push({ name: picture, field })
    return assets.get(picture) ?? picture
  }
  if (schema === undefined || typeof raw !== "object" || raw === null || Array.isArray(raw))
    return { named, props: raw }
  const props = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, schema[key]?.pictures?.(value, key, swap) ?? value]),
  )
  return { named, props }
}
