type Found = { readonly invariant: string; readonly kind: string; readonly block: string }
type Counted = Found & { readonly count: number }

export type Tally = {
  readonly broken: (found: readonly Found[]) => void
  readonly misnamed: () => void
  readonly drain: () => readonly Counted[]
}

export function truthTally(store: "folder" | "r2", most = 64): Tally {
  let counted = new Map<string, Counted>()
  const add = ({ invariant, kind, block }: Found) => {
    const key = `${invariant}\n${kind}\n${block}`
    const held = counted.get(key)
    if (held === undefined && counted.size >= most) return
    counted.set(key, { invariant, kind, block, count: (held?.count ?? 0) + 1 })
  }
  return {
    broken: (found) => found.forEach(add),
    misnamed: () => add({ invariant: "picture-named", kind: store, block: "none" }),
    drain: () => {
      const drained = [...counted.values()]
      counted = new Map()
      return drained
    },
  }
}
