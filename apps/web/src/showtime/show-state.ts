type Line = { readonly id: number; readonly text: string; readonly more?: string; readonly gone: boolean }
type Question = "name" | "topic"
export type ShowState = {
  readonly asking: Question | undefined
  readonly lines: readonly Line[]
  readonly clock: { readonly text: string; readonly late: boolean } | undefined
  readonly cough: { readonly x: number; readonly y: number } | undefined
  readonly scene: "night" | "morning" | "leaving"
  readonly asleep: boolean
}

export const opening: ShowState = {
  asking: undefined,
  lines: [],
  clock: undefined,
  cough: undefined,
  scene: "night",
  asleep: false,
}

export type ShowBoard = ReturnType<typeof createBoard>

export function createBoard() {
  let state = opening
  let next = 0
  let answered: ((words: string) => void) | undefined
  const listeners = new Set<() => void>()
  const set = (change: Partial<ShowState>) => {
    state = { ...state, ...change }
    for (const listener of listeners) listener()
  }
  return {
    read: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    set,
    say(text?: string, more?: string) {
      const old = state.lines.map((line) => ({ ...line, gone: true }))
      next += 1
      const line = { id: next, gone: false, ...(more === undefined ? {} : { more }) }
      set({ lines: text === undefined ? old : [...old, { ...line, text }] })
    },
    forget: (id: number) => set({ lines: state.lines.filter((line) => line.id !== id) }),
    ask(asking: Question): Promise<string> {
      set({ asking })
      return new Promise((done) => {
        answered = done
      })
    },
    answer(words: string) {
      answered?.(words)
      answered = undefined
    },
    typed: undefined as ((words: string) => void) | undefined,
  }
}

export type Parts = {
  ask: HTMLDivElement | null
  field: HTMLTextAreaElement | null
  under: HTMLDivElement | null
  lids: SVGPathElement | null
  card: HTMLCanvasElement | null
}

export const emptyParts = (): Parts => ({ ask: null, field: null, under: null, lids: null, card: null })
