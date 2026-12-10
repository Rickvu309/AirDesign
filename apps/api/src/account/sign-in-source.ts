import type { IncomingMessage } from "node:http"
import { BlockList, isIP } from "node:net"

import { visitorAddressHeader } from "@airdesign/catalog"

const dotless = new Set(["gmail.com", "googlemail.com"])

export function mailboxOf(email: string): string {
  const at = email.lastIndexOf("@")
  const domain = email.slice(at + 1).toLowerCase()
  const local = (email.slice(0, at).split("+")[0] ?? "").toLowerCase()
  return `${dotless.has(domain) ? local.replaceAll(".", "") : local}@${domain}`
}

function networkOf(address: string): string | undefined {
  const plain = address.trim().replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, "")
  const kind = isIP(plain)
  if (kind === 4) return plain
  if (kind !== 6) return undefined
  const [head = "", tail = ""] = plain.toLowerCase().split("::")
  const front = head === "" ? [] : head.split(":")
  const back = tail === "" ? [] : tail.split(":")
  const groups = plain.includes("::")
    ? [...front, ...Array<string>(8 - front.length - back.length).fill("0"), ...back]
    : front
  return `${groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":")}::/64`
}

const loopback = new BlockList()
loopback.addSubnet("127.0.0.0", 8, "ipv4")
loopback.addAddress("::1", "ipv6")

function outsidePeer(address: string): string | undefined {
  const network = networkOf(address)
  const plain = address.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, "")
  const kind = isIP(plain) === 6 ? "ipv6" : "ipv4"
  return network === undefined || loopback.check(plain, kind) ? undefined : network
}

export function sourceOf(req: IncomingMessage, forwardSecret: string | undefined): string | undefined {
  if (forwardSecret === undefined) return outsidePeer(req.socket.remoteAddress ?? "")
  const vouched = req.headers[visitorAddressHeader]
  return typeof vouched === "string" ? networkOf(vouched) : undefined
}
