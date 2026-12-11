const personMeta = "app.airdesign/person"

const conversationShape = /^[A-Za-z0-9_-]{1,64}$/
const hostShape = /^(?=.{1,253}$)[a-z0-9-]+(?:\.[a-z0-9-]+)+$/
const listCap = 32
const allowCap = 2_100
const personWordsCap = 8_000

const strings = (raw: unknown, keep: (text: string) => boolean): readonly string[] =>
  Array.isArray(raw)
    ? raw.filter((each): each is string => typeof each === "string" && keep(each)).slice(0, listCap)
    : []

function readPersonSaid(meta: unknown) {
  const said: unknown = typeof meta === "object" && meta !== null ? (meta as Record<string, unknown>)[personMeta] : null
  const { conversation, started, words, hosts, allowed } =
    typeof said === "object" && said !== null ? (said as Record<string, unknown>) : {}
  return {
    ...(typeof conversation === "string" && conversationShape.test(conversation) ? { conversation } : {}),
    ...(typeof started === "number" && Number.isFinite(started) ? { started } : {}),
    words: typeof words === "string" ? words.slice(-personWordsCap) : "",
    hosts: strings(hosts, (host) => hostShape.test(host)),
    allowed: strings(allowed, (item) => item.length <= allowCap),
  }
}

const count = (raw: unknown) => Number.isInteger(raw) && Number(raw) >= 0

function readPersonAsk(raw: unknown) {
  if (typeof raw !== "object" || raw === null) return undefined
  const ask = raw as Record<string, unknown>
  if (typeof ask.allow !== "string" || ask.allow === "") return undefined
  if (ask.kind === "fetch" && typeof ask.address === "string")
    return { kind: "fetch", address: ask.address, allow: ask.allow } as const
  const from = ask.from === null || typeof ask.from === "string"
  const readers = ask.readers === null || (count(ask.readers) && Number(ask.readers) >= 1)
  if (ask.kind !== "copy" || !from || typeof ask.to !== "string" || !readers || !count(ask.fromReaders))
    return undefined
  return {
    kind: "copy",
    from: ask.from as string | null,
    template: ask.template === true,
    fromReaders: ask.fromReaders as number,
    to: ask.to,
    readers: ask.readers as number | null,
    allow: ask.allow,
  } as const
}

export const person = { meta: personMeta, said: readPersonSaid, ask: readPersonAsk } as const
