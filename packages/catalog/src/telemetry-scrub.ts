const scrubbedValue = "[Filtered]"

const secretKey = /token|secret|password|passwd|cookie|authorization|credential|signature|session|^deck$|^template$/i
const secretName =
  /token|secret|password|passwd|cookie|authorization|credential|signature|session|code|state|key|^sig$|^deck$|^template$/i
const presentPath = /(\/p\/)[A-Za-z0-9_-]{8,64}/g
const linkPath = /(\/[st]\/)[A-Za-z0-9_-]{1,64}(?![A-Za-z0-9_-])/g
const storedMedia = /(\/media\/)[0-9a-f]{64}\/[A-Za-z0-9_-]{1,64}(?=\/[0-9a-f]{64})/g
const secretParam = /((?:^|[?&#;])([A-Za-z0-9_.-]+)=)([^&#\s"'<>]*)/g
const scheme = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi
const deepest = 24

export function scrubbedText(text: string): string {
  return text
    .replace(presentPath, `$1${scrubbedValue}`)
    .replace(linkPath, `$1${scrubbedValue}`)
    .replace(storedMedia, `$1${scrubbedValue}`)
    .replace(secretParam, (whole, head: string, name: string) =>
      secretName.test(name) ? `${head}${scrubbedValue}` : whole,
    )
    .replace(scheme, `$1 ${scrubbedValue}`)
}

function scrubbedAt(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (typeof value === "string") return scrubbedText(value)
  if (typeof value !== "object" || value === null || seen.has(value) || depth > deepest) return value
  seen.add(value)
  if (Array.isArray(value)) return value.map((each) => scrubbedAt(each, depth + 1, seen))
  const kind = Object.getPrototypeOf(value) as unknown
  if (kind !== Object.prototype && kind !== null) return value
  return Object.fromEntries(
    Object.entries(value).map(([name, each]) => [
      name,
      secretKey.test(name) && typeof each === "string" ? scrubbedValue : scrubbedAt(each, depth + 1, seen),
    ]),
  )
}

export function scrubbed<Value>(value: Value): Value {
  return scrubbedAt(value, 0, new WeakSet()) as Value
}
