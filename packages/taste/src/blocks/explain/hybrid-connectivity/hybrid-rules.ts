import { BlockPropertyError, advise, quote } from "../../../tree/index.js"

export const onPremises = /\b(?:on[-\s‐‑–]prem(?:ises)?|data[-\s‐‑–]cent(?:er|re))\b/i
export const cloud = /\b(?:cloud|AWS|Azure|GCP|VPC|VNet)\b/i
export const gateway = /\b(?:gateway|router|VPN device)\b/i
const bandwidth = /\b[1-9]\d*(?:\.\d+)?\s*[MG]bps\b|\b0\.0*[1-9]\d*\s*[MG]bps\b/i
export const alternative = "Use hub-and-spoke-network for peered spokes or architecture for several clouds."

export function transportRead({ from, to, over }: { from: string; to: string; over: string }): void {
  const link = `${quote(from)} to ${quote(to)}`
  if (!bandwidth.test(over))
    advise("links", "block-form", `${link} names no bandwidth. Give it in over, in Mbps or Gbps.`)
  if (!/\p{L}/u.test(over.replace(bandwidth, "")))
    advise("links", "block-form", `${link} names no circuit or tunnel. Give it in over, such as Direct Connect.`)
}

export function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `hybrid-connectivity: ${note}`)
}
