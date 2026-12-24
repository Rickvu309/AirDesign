import { readFileSync, writeFileSync } from "node:fs"

const scripts = { burmesedict: "burmese", khmerdict: "khmer", laodict: "lao", thaidict: "thai" }
const dataSection = 11
const dataCountSection = 12
const passive = 1

const folder = new URL("./", import.meta.url)
const source = readFileSync(process.argv[2])

function readVarint(at) {
  let value = 0
  let shift = 0
  for (;;) {
    const byte = source[at++]
    value |= (byte & 127) << shift
    shift += 7
    if (byte < 128) return { value, at, signed: shift < 32 && (byte & 64) !== 0 ? value | (-1 << shift) : value }
  }
}

function varint(value) {
  const bytes = []
  do {
    bytes.push((value & 127) | (value > 127 ? 128 : 0))
    value >>>= 7
  } while (value > 0)
  return Buffer.from(bytes)
}

function signedVarint(value) {
  const bytes = []
  for (;;) {
    const byte = value & 127
    value >>= 7
    if ((value === 0 && (byte & 64) === 0) || (value === -1 && (byte & 64) !== 0)) return Buffer.from([...bytes, byte])
    bytes.push(byte | 128)
  }
}

const section = (id, body) => Buffer.concat([Buffer.from([id]), varint(body.length), body])
const dataBody = (segments) =>
  Buffer.concat([
    varint(segments.length),
    ...segments.flatMap(({ offset, bytes }) => [
      Buffer.from([0, 0x41]),
      signedVarint(offset),
      Buffer.from([0x0b]),
      varint(bytes.length),
      bytes,
    ]),
  ])

const sections = []
for (let at = 8; at < source.length;) {
  const size = readVarint(at + 1)
  sections.push({ id: source[at], start: size.at, body: source.subarray(size.at, size.at + size.value) })
  at = size.at + size.value
}

const data = sections.find(({ id }) => id === dataSection)
const segments = []
let cursor = readVarint(data.start)
for (let left = cursor.value; left > 0; left--) {
  if (source[cursor.at] === passive || source[cursor.at + 1] !== 0x41) throw new Error("Unexpected data segment")
  const offset = readVarint(cursor.at + 2)
  const size = readVarint(offset.at + 1)
  segments.push({ offset: offset.signed, bytes: source.subarray(size.at, size.at + size.value) })
  cursor = { at: size.at + size.value }
}

const memory = Buffer.alloc(Math.max(...segments.map(({ offset, bytes }) => offset + bytes.length)))
for (const { offset, bytes } of segments) bytes.copy(memory, offset)
const header = memory.indexOf("CmnD") - 12
const table = header + memory.readUInt16LE(header)
const entries = Array.from({ length: memory.readUInt32LE(table) }, (_, at) => {
  const name = table + memory.readUInt32LE(table + 4 + at * 8)
  return {
    name: memory.toString("latin1", name, memory.indexOf(0, name)),
    start: table + memory.readUInt32LE(table + 8 + at * 8),
  }
})

const dictionaries = entries.flatMap(({ name, start }, at) => {
  const script = scripts[/\/(\w+)\.dict$/.exec(name)?.[1]]
  return script === undefined ? [] : [{ script, start, end: entries[at + 1].start }]
})
if (dictionaries.length !== Object.keys(scripts).length) throw new Error("Unexpected ICU dictionaries")

const kept = segments.flatMap(({ offset, bytes }) => {
  const parts = []
  let start = offset
  for (const cut of dictionaries) {
    if (cut.end <= start || cut.start >= offset + bytes.length) continue
    if (cut.start > start) parts.push({ offset: start, bytes: memory.subarray(start, cut.start) })
    start = cut.end
  }
  if (start < offset + bytes.length) parts.push({ offset: start, bytes: memory.subarray(start, offset + bytes.length) })
  return parts
})

writeFileSync(
  new URL("icu-breaks.wasm", folder),
  Buffer.concat([
    source.subarray(0, 8),
    ...sections.map(({ id, body }) =>
      section(id, id === dataSection ? dataBody(kept) : id === dataCountSection ? varint(kept.length) : body),
    ),
  ]),
)

const memoryImport = Buffer.from("\x01\x03env\x06memory\x02\x00\x00", "latin1")
for (const { script, start, end } of dictionaries)
  writeFileSync(
    new URL(`icu-${script}.wasm`, folder),
    Buffer.concat([
      source.subarray(0, 8),
      section(2, memoryImport),
      section(dataSection, dataBody([{ offset: start, bytes: memory.subarray(start, end) }])),
    ]),
  )
