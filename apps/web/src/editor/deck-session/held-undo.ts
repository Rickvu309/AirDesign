type Hold = { readonly cancel: () => void; steps: number; landing: boolean }
export type HeldUndo = { readonly release: () => void; readonly landing: () => void }

const holding = new WeakMap<object, readonly Hold[]>()
const heldOn = (client: object) => holding.get(client) ?? []

export function holdUndo(client: object, cancel: () => void): HeldUndo {
  const hold: Hold = { cancel, steps: 0, landing: false }
  holding.set(client, [...heldOn(client), hold])
  return {
    release: () => {
      holding.set(
        client,
        heldOn(client).filter((each) => each !== hold),
      )
    },
    landing: () => {
      hold.landing = true
    },
  }
}

export function cancelHeld(client: object): boolean {
  const last = heldOn(client).at(-1)
  if (last === undefined || last.steps > 0) return false
  holding.set(client, heldOn(client).slice(0, -1))
  last.cancel()
  return true
}

export function stepOverHeld(client: object): void {
  const held = heldOn(client)
  const lands = held.findIndex(({ landing }) => landing)
  for (const [at, hold] of held.entries()) if (lands < 0 || at < lands || hold.steps > 0) hold.steps += 1
}

export function stepBackToHeld(client: object, nothing: boolean): void {
  for (const hold of heldOn(client)) hold.steps = nothing ? 0 : Math.max(0, hold.steps - 1)
}
