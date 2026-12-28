type Asked = { readonly name: string; readonly run: (lock: Lock | null) => unknown; readonly done: () => void }

const lines = new Set<Line>()
export const held = new Set<string>()
let asked: Asked[] = []

export class Line {
  onmessage: ((event: { data: unknown }) => void) | null = null
  readonly name: string
  constructor(name: string) {
    this.name = name
    lines.add(this)
  }
  postMessage(data: unknown) {
    const sent = structuredClone(data)
    for (const line of lines)
      if (line !== this && line.name === this.name) queueMicrotask(() => line.onmessage?.({ data: sent }))
  }
  close() {
    lines.delete(this)
  }
}

function next(name: string) {
  const first = held.has(name) ? undefined : asked.find((each) => each.name === name)
  if (first === undefined) return
  asked = asked.filter((each) => each !== first)
  held.add(name)
  void Promise.resolve(first.run({ name, mode: "exclusive" })).then(() => {
    held.delete(name)
    first.done()
    next(name)
  })
}

export const locks = {
  request: (name: string, options: LockOptions | Asked["run"], run?: Asked["run"]) =>
    new Promise<void>((done, fail) => {
      const { signal, ifAvailable } = typeof options === "function" ? ({} as LockOptions) : options
      const each: Asked = { name, run: (typeof options === "function" ? options : run)!, done }
      signal?.addEventListener("abort", () => {
        asked = asked.filter((other) => other !== each)
        fail(new DOMException("left", "AbortError"))
      })
      queueMicrotask(() => {
        if (ifAvailable === true && held.has(name)) {
          each.run(null)
          done()
          return
        }
        asked.push(each)
        next(name)
      })
    }),
  query: async () => ({ held: [...held].map((name) => ({ name })), pending: [] }),
}

export const waiting = () => asked.length

export const browserTabs = {
  clear() {
    asked = []
    held.clear()
    lines.clear()
  },
}
