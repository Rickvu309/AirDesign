import * as doom from "@airdesign/doom"
import { morphPairs } from "@airdesign/render/morph-pairs"

export type MorphName = (id: string, part: string) => string | undefined

export function morphNames(view: doom.Doom, slides: readonly doom.NodeId[]): MorphName {
  const shown = slides.filter((id) => doom.propOf(view.nodes.get(id), "skipped") !== true)
  const heads = new Map<string, string>()
  shown.forEach((to, at) => {
    if (doom.propOf(view.nodes.get(to), "transition")?.kind !== "smartMove") return
    for (const [from, next] of morphPairs(view, shown[at - 1], to)) {
      const head = heads.get(from) ?? from
      heads.set(from, head).set(next, head)
    }
  })
  if (heads.size === 0) return () => undefined
  const layerName = (id: string) => doom.propOf(view.nodes.get(id as doom.NodeId), "name") ?? ""
  const used = new Map([...view.nodes.keys()].filter((id) => !heads.has(id)).map((id) => [layerName(id), 1]))
  const given = new Map<string, string>()
  const fresh = (wanted: string) => {
    let name = wanted
    let count = used.get(wanted) ?? 1
    while (used.has(name)) name = `${wanted} ${(count += 1)}`
    used.set(wanted, count).set(name, used.get(name) ?? 1)
    return name
  }
  return (id, part) => {
    const head = heads.get(id)
    if (head === undefined) return undefined
    const key = `${head}${part}`
    const name = given.get(key) ?? fresh(`!!${layerName(head).replace(/^!!/, "")}${part}`)
    given.set(key, name)
    return name
  }
}
