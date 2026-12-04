export type Grant = {
  readonly principal: string
  readonly code: "open" | "used"
  readonly generation: number
  readonly revoked: boolean
  readonly rotates: boolean
  readonly rotated: number | null
}

export type Command =
  | { readonly command: "exchange"; readonly rotates: boolean }
  | { readonly command: "call"; readonly generation: number; readonly now: number }
  | { readonly command: "rotate"; readonly generation: number; readonly now: number }
  | { readonly command: "revoke" }

type OauthResult = {
  readonly grant: Grant
  readonly accepted: boolean
}

export const rotationGrace = 60_000

export function openGrant(principal: string): Grant {
  return { principal, code: "open", generation: 0, revoked: false, rotates: true, rotated: null }
}

function refused(grant: Grant): OauthResult {
  return { grant, accepted: false }
}

function accepted(grant: Grant): OauthResult {
  return { grant, accepted: true }
}

function inGrace(grant: Grant, generation: number, now: number): boolean {
  return (
    generation >= 1 &&
    generation === grant.generation - 1 &&
    grant.rotated !== null &&
    now - grant.rotated < rotationGrace
  )
}

export function oauth(grant: Grant, command: Command): OauthResult {
  if (typeof command !== "object" || command === null) return refused(grant)
  if (command.command === "exchange") {
    if (grant.code === "used" || grant.revoked || typeof command.rotates !== "boolean") return refused(grant)
    return accepted({ ...grant, code: "used", generation: 1, rotates: command.rotates })
  }
  if (command.command === "call") {
    if (grant.revoked || grant.generation < 1 || !Number.isFinite(command.now)) return refused(grant)
    if (command.generation === grant.generation || inGrace(grant, command.generation, command.now)) {
      return accepted(grant)
    }
    return refused(grant)
  }
  if (command.command === "rotate") {
    if (grant.revoked || !Number.isInteger(command.generation) || !Number.isFinite(command.now)) return refused(grant)
    if (command.generation >= 1 && command.generation === grant.generation) {
      return accepted(grant.rotates ? { ...grant, generation: grant.generation + 1, rotated: command.now } : grant)
    }
    if (inGrace(grant, command.generation, command.now)) return accepted(grant)
    if (command.generation >= 1 && command.generation < grant.generation) {
      return { grant: { ...grant, revoked: true }, accepted: false }
    }
    return refused(grant)
  }
  if (command.command === "revoke") {
    if (grant.revoked) return refused(grant)
    return accepted({ ...grant, revoked: true })
  }
  return refused(grant)
}
