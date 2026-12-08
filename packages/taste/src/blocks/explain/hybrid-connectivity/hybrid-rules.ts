import { BlockPropertyError } from "../../../block-props.js"

export const onPremises = /\b(?:on[-\s‐‑–]prem(?:ises)?|data[-\s‐‑–]cent(?:er|re))\b/i
export const cloud = /\b(?:cloud|AWS|Azure|GCP|VPC|VNet)\b/i
export const gateway = /\b(?:gateway|router|VPN device)\b/i
export const bandwidth = /\b[1-9]\d*(?:\.\d+)?\s*[MG]bps\b|\b0\.\d*[1-9]\d*\s*[MG]bps\b/i
export const alternative = "Use hub-and-spoke-network for peered spokes or architecture for several clouds."

export function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `hybrid-connectivity: ${note}`)
}
