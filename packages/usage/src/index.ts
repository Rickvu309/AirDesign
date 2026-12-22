export const allowance = 4_000_000_000
const searchFee = 10_000_000

type Tokens = {
  readonly input: number
  readonly output: number
  readonly write5m: number
  readonly write1h: number
  readonly read: number
}

const listPrice: Tokens = {
  input: 4_000,
  output: 20_000,
  write5m: 5_000,
  write1h: 8_000,
  read: 200,
}

const haikuPrice: Tokens = { input: 100, output: 500, write5m: 125, write1h: 200, read: 10 }
const haikuLongPrice: Tokens = { input: 500, output: 2_500, write5m: 625, write1h: 1_000, read: 50 }
const haikuLongPrompt = 100_000
const sonnetPrice: Tokens = { input: 2_000, output: 10_000, write5m: 2_500, write1h: 4_000, read: 100 }

const promptPriceOf = (price: Tokens) => Math.max(price.input, price.write5m, price.read)

function priceOf(model: string, prompt: number): Tokens {
  if (model === "claude-sonnet-5-6") return sonnetPrice
  if (model !== "claude-haiku-5-5") return listPrice
  return prompt > haikuLongPrompt ? haikuLongPrice : haikuPrice
}

const costOf = (tokens: Tokens, price: Tokens): number =>
  tokens.input * price.input +
  tokens.output * price.output +
  tokens.write5m * price.write5m +
  tokens.write1h * price.write1h +
  tokens.read * price.read

export type Asked = Tokens

export function askCeiling(model: string, prompt: number, maxTokens: number): number {
  const price = priceOf(model, prompt)
  return prompt * promptPriceOf(price) + maxTokens * price.output
}

export function askCost(model: string, asked: Asked): number {
  return costOf(asked, priceOf(model, asked.input + asked.write5m + asked.write1h + asked.read))
}

type OpenTurn = {
  readonly turn: string
  readonly hold: number
}

export type Ledger = {
  readonly spent: number
  readonly open: OpenTurn | null
  readonly week: number
  readonly outside: number
}

type Counted = Tokens & {
  readonly id: string
  readonly model: string
  readonly search: number
  readonly searchOn: boolean
  readonly usOnly: boolean
}

type Charge = Omit<Counted, "id">

export type Command =
  | {
      readonly command: "reserve"
      readonly id: string
      readonly model: string
      readonly input: number
      readonly maxTokens: number
      readonly coldPrefix: number
      readonly search: number
      readonly searchOn: boolean
      readonly usOnly: boolean
    }
  | ({ readonly command: "settle" } & Counted)
  | ({ readonly command: "stop" } & Counted)
  | { readonly command: "charge"; readonly cost: number }
  | { readonly command: "release"; readonly id: string }
  | { readonly command: "monday" }
  | { readonly command: "outside" }

type UsageResult = {
  readonly ledger: Ledger
  readonly accepted: boolean
}

export function openLedger(): Ledger {
  return { spent: 0, open: null, week: 0, outside: 0 }
}

function inference(tokens: number, usOnly: boolean): number {
  if (!usOnly) return tokens
  return Number((BigInt(tokens) * 11n) / 10n)
}

function searchCharge(search: number, searchOn: boolean): number {
  if (!searchOn) return 0
  return search * searchFee
}

function reserveCeiling(command: Extract<Command, { command: "reserve" }>): number {
  const price = priceOf(command.model, command.input + command.coldPrefix)
  const tokens =
    command.input * promptPriceOf(price) + command.maxTokens * price.output + command.coldPrefix * price.write1h
  return inference(tokens, command.usOnly) + searchCharge(command.search, command.searchOn)
}

export function chargeOf(command: Charge): number {
  return inference(askCost(command.model, command), command.usOnly) + searchCharge(command.search, command.searchOn)
}

function refused(ledger: Ledger): UsageResult {
  return { ledger, accepted: false }
}

function accepted(ledger: Ledger): UsageResult {
  return { ledger, accepted: true }
}

export function usage(ledger: Ledger, command: Command, cap: number = allowance): UsageResult {
  if (command.command === "reserve") {
    if (ledger.open !== null) return refused(ledger)
    const ceiling = reserveCeiling(command)
    if (ceiling === 0 || ledger.spent + ceiling > cap) return refused(ledger)
    return accepted({ ...ledger, open: { turn: command.id, hold: ceiling } })
  }
  if (command.command === "settle" || command.command === "stop") {
    if (ledger.open?.turn !== command.id) return refused(ledger)
    const most = command.command === "stop" ? ledger.open.hold : cap - ledger.spent
    return accepted({ ...ledger, spent: ledger.spent + Math.min(chargeOf(command), most), open: null })
  }
  if (command.command === "charge") {
    const room = Math.max(0, cap - ledger.spent - (ledger.open?.hold ?? 0))
    return accepted({ ...ledger, spent: ledger.spent + Math.min(command.cost, room) })
  }
  if (command.command === "release") {
    if (ledger.open?.turn !== command.id) return refused(ledger)
    return accepted({ ...ledger, open: null })
  }
  if (command.command === "monday") {
    if (ledger.open !== null) return refused(ledger)
    return accepted({ ...ledger, spent: 0, week: ledger.week + 1 })
  }
  return accepted({ ...ledger, outside: ledger.outside + 1 })
}
