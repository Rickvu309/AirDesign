export const allowance = 4_000_000_000
const searchFee = 10_000_000

const listPrice = {
  input: 4_000,
  output: 20_000,
  write5m: 5_000,
  write1h: 8_000,
  read: 200,
} as const

const promptPrice = Math.max(listPrice.input, listPrice.write5m, listPrice.read)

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

type Counted = {
  readonly id: string
  readonly input: number
  readonly output: number
  readonly write5m: number
  readonly write1h: number
  readonly read: number
  readonly search: number
  readonly searchOn: boolean
  readonly usOnly: boolean
}

export type Charge = Omit<Counted, "id">

export type Command =
  | {
      readonly command: "reserve"
      readonly id: string
      readonly input: number
      readonly maxTokens: number
      readonly coldPrefix: number
      readonly search: number
      readonly searchOn: boolean
      readonly usOnly: boolean
    }
  | ({ readonly command: "settle" } & Counted)
  | ({ readonly command: "stop" } & Counted)
  | ({ readonly command: "charge" } & Charge)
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
  const tokens =
    command.input * promptPrice + command.maxTokens * listPrice.output + command.coldPrefix * listPrice.write1h
  return inference(tokens, command.usOnly) + searchCharge(command.search, command.searchOn)
}

export function chargeOf(command: Charge): number {
  const tokens =
    command.input * listPrice.input +
    command.output * listPrice.output +
    command.write5m * listPrice.write5m +
    command.write1h * listPrice.write1h +
    command.read * listPrice.read
  return inference(tokens, command.usOnly) + searchCharge(command.search, command.searchOn)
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
    return accepted({ ...ledger, spent: ledger.spent + Math.min(chargeOf(command), room) })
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
