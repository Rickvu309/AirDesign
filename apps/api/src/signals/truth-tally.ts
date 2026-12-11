type Found = { readonly invariant: string; readonly kind: string; readonly block: string }
type Counted = Found & { readonly count: number }

export type Tally = {
  readonly broken: (found: readonly Found[]) => void
  readonly misnamed: (fault?: true) => void
  readonly flush: (send: (found: Counted) => void) => number
}

export function quietly(run: () => unknown, fault: () => unknown = () => undefined): void {
  const lost = () => quietly(fault)
  try {
    Promise.resolve(run()).catch(lost)
  } catch {
    lost()
  }
}

export function truthTally(store: "folder" | "r2", most = 8): Tally {
  let counted = new Map<string, Counted>()
  const add = (found: Found) => {
    const key = `${found.invariant}\n${found.kind}`
    const held = counted.get(key)
    if (held === undefined && counted.size >= most) return
    const { invariant, kind, block } = held ?? found
    counted.set(key, { invariant, kind, block, count: (held?.count ?? 0) + 1 })
  }
  return {
    broken: (found) => found.forEach(add),
    misnamed: (fault) => add({ invariant: "picture-named", kind: fault === true ? "fault" : store, block: "none" }),
    flush: (send) => {
      const drained = [...counted.values()]
      counted = new Map()
      for (const found of drained)
        quietly(
          () => send(found),
          () => add({ ...found, kind: "fault" }),
        )
      return drained.reduce((sum, { count }) => sum + count, 0)
    },
  }
}
