import net from "node:net"

const loopbackNames = new Set(["", "localhost", "::1", "[::1]", "0.0.0.0", "::"])

export const loopback = (host) => {
  const name = String(host ?? "")
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
  return (
    loopbackNames.has(name) ||
    name.endsWith(".localhost") ||
    /^127\.\d+\.\d+\.\d+$/.test(name) ||
    /^::ffff:127\.\d+\.\d+\.\d+$/.test(name)
  )
}

export const outsideMessage = (host, port) =>
  `A test reached ${host}${port === undefined ? "" : `:${String(port)}`}. Tests make no outside request, which times out under load and fails when the host is down. Give the code a local copy or a stand-in on 127.0.0.1; for fonts, give the test server the local fonts as apps/api/src/doom-screenshots.test.ts does (fonts: new FontSource(fontShelf(shelfFolder))).`

export const connectTarget = (args) => {
  const [first, second] = Array.isArray(args[0]) ? args[0] : args
  if (first !== null && typeof first === "object") {
    if (typeof first.path === "string") return undefined
    return { host: first.host ?? "localhost", port: first.port }
  }
  if (typeof first === "string" && !/^\d+$/.test(first)) return undefined
  return { host: typeof second === "string" ? second : "localhost", port: first }
}

export const guardNetwork = ({ reached }) => {
  const connect = net.Socket.prototype.connect
  net.Socket.prototype.connect = function guardedConnect(...args) {
    const target = connectTarget(args)
    if (target !== undefined && !loopback(target.host)) {
      const message = outsideMessage(target.host, target.port)
      reached.push(message)
      throw new Error(message)
    }
    return connect.apply(this, args)
  }
}
