import { type Said, bare, joined, quote, say } from "../../../packages/taste/src/tree/deck-words.js"

declare const nodeIdBrand: unique symbol
declare const layer: { readonly name: string; readonly id: string & { readonly [nodeIdBrand]: true } }
declare const count: number
declare function note(words: Said): void
const field = "fills"

note(say`${quote(layer.name)} (${layer.id}) is off`)
note(say`${count} layers in ${field}`)
note(say`set ${bare(layer.name) ?? quote(layer.name)} and ${joined([quote(layer.name), say`x`], ", ")}`)
note(say`${layer.name} is off`)
note(say`${layer.name.trim()} is off`)
note(say`${String(layer.name)} is off`)
note(say`${`${layer.name}`} is off`)
note(say`${[layer.name].join(", ")} is off`)
note(`${quote(layer.name)} is off`)
note("plain words")
note(joined([layer.name], ", "))
note(joined([quote(layer.name)], layer.name))
note(say`${JSON.parse(layer.name) as string} is off`)
note({ ...say`x` })
