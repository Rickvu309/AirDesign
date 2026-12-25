const leaving = new WeakMap<object, readonly (() => void)[]>()

export function whenLeft(client: object, run: () => void): void {
  leaving.set(client, [...(leaving.get(client) ?? []), run])
}

export function leaveDeck(client: object): void {
  const runs = leaving.get(client) ?? []
  leaving.delete(client)
  for (const run of runs) run()
}
