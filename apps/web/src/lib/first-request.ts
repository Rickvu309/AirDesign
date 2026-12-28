const requestKey = "airdesign.first-request"
const openingKey = "airdesign.opening-deck"

let waiting: string | undefined
let opening: readonly string[] | undefined

function stored(key: string): string | undefined {
  try {
    const value = sessionStorage.getItem(key)
    return value === null || value === "" ? undefined : value
  } catch {
    return undefined
  }
}

function store(key: string, value: string | undefined): void {
  try {
    if (value === undefined) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {
    return
  }
}

export function handFirstRequest(text: string): void {
  waiting = text
  store(requestKey, text)
}

export function peekFirstRequest(): string | undefined {
  return waiting ?? stored(requestKey)
}

export function clearFirstRequest(): void {
  waiting = undefined
  store(requestKey, undefined)
}

const rememberedOpenings = 4

function keepOpening(decks: readonly string[]): void {
  opening = decks
  store(openingKey, decks.length === 0 ? undefined : decks.join(" "))
}

export function openingDecks(): readonly string[] {
  return opening ?? stored(openingKey)?.split(" ") ?? []
}

export function noteOpeningDeck(deck: string): void {
  keepOpening([...openingDecks().filter((noted) => noted !== deck), deck].slice(-rememberedOpenings))
}

export function forgetOpeningDeck(deck: string): void {
  keepOpening(openingDecks().filter((noted) => noted !== deck))
}

export function forgetOnceEdited(file: {
  readonly deck: string
  readonly view: () => unknown
  readonly subscribe: (listener: () => void) => () => void
}): void {
  if (!openingDecks().includes(file.deck)) return
  const blank = file.view()
  const done = file.subscribe(() => {
    if (file.view() === blank) return
    done()
    forgetOpeningDeck(file.deck)
  })
}
