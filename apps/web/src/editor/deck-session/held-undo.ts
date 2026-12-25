const holding = new WeakMap<object, readonly (() => void)[]>()

export function holdUndo(client: object, cancel: () => void): () => void {
  holding.set(client, [...(holding.get(client) ?? []), cancel])
  return () => {
    holding.set(
      client,
      (holding.get(client) ?? []).filter((each) => each !== cancel),
    )
  }
}

export function cancelHeld(client: object): boolean {
  const held = holding.get(client) ?? []
  const last = held.at(-1)
  holding.set(client, held.slice(0, -1))
  last?.()
  return last !== undefined
}

export const releaseHeld = (client: object): boolean => holding.delete(client)
