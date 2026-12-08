import type { InstanceExpect, InstanceFault } from "./definition.js"

class Refused {
  readonly fault: InstanceFault
  constructor(fault: InstanceFault) {
    this.fault = fault
  }
}

export function refuse(refused: InstanceFault["refused"], field: string, expect: InstanceExpect): never {
  throw new Refused({ refused, field, expect })
}

export const oneOf = (options: readonly (string | number | boolean)[]): InstanceExpect => ({ code: "one-of", options })

export function caught<T>(run: () => T): T | InstanceFault {
  try {
    return run()
  } catch (thrown) {
    if (thrown instanceof Refused) return thrown.fault
    throw thrown
  }
}

export const isInstanceFault = (value: unknown): value is InstanceFault =>
  typeof value === "object" && value !== null && "refused" in value && "expect" in value

export const recordOf = (raw: unknown): Readonly<Record<string, unknown>> | undefined =>
  typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : undefined

export const at = (field: string, key: string | number): string =>
  typeof key === "number" ? `${field}[${String(key)}]` : field === "" ? key : `${field}.${key}`

const control =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/

export const unsafe = (raw: string): boolean => control.test(raw)
