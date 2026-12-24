import * as doom from "@airdesign/doom"

import type { SvgLayer } from "./svg-convert.js"

export class Parts {
  private readonly held = new Map<string, string>()
  private readonly copies = new Map<string, number>()

  add(wanted: string, id: string): void {
    let key = wanted
    let copy = this.copies.get(wanted) ?? 2
    for (; this.held.has(key); copy += 1) key = `${wanted} ${String(copy)}`
    this.copies.set(wanted, copy)
    this.held.set(key, id)
  }

  name(view: doom.Doom, id: string, layer: SvgLayer): void {
    if (layer.id !== undefined) this.add(layer.id, id)
    const kids = layer.children === undefined ? [] : doom.childrenOf(view, id as doom.NodeId)
    layer.children?.forEach((child, i) => this.name(view, kids[i]!.id, child))
  }

  all(): Readonly<Record<string, string>> {
    return Object.fromEntries(this.held)
  }
}
