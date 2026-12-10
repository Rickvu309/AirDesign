import { createServer, type Server } from "node:net"
import { afterEach, expect, it } from "vitest"

import { smtpSender } from "./mail.js"

const servers: Server[] = []

afterEach(() => {
  for (const each of servers.splice(0)) each.close()
})

type Received = { readonly from: string; readonly to: string; readonly data: string; readonly user: string }

async function smtpServer(): Promise<{ readonly port: number; readonly received: Received[] }> {
  const received: Received[] = []
  const server = createServer((socket) => {
    let buffer = ""
    let from = ""
    let to = ""
    let user = ""
    let reading = false
    socket.write("220 mail.test ready\r\n")
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8")
      for (;;) {
        if (reading) {
          const end = buffer.indexOf("\r\n.\r\n")
          if (end < 0) return
          received.push({ from, to, user, data: buffer.slice(0, end) })
          buffer = buffer.slice(end + 5)
          reading = false
          socket.write("250 queued\r\n")
          continue
        }
        const end = buffer.indexOf("\r\n")
        if (end < 0) return
        const line = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        if (/^EHLO /i.test(line)) socket.write("250-mail.test\r\n250 AUTH PLAIN\r\n")
        else if (/^AUTH PLAIN /i.test(line)) {
          user = Buffer.from(line.slice(11), "base64").toString("utf8").split("\0")[1] ?? ""
          socket.write("235 ok\r\n")
        } else if (/^MAIL FROM:/i.test(line)) {
          from = line.slice(10)
          socket.write("250 ok\r\n")
        } else if (/^RCPT TO:/i.test(line)) {
          to = line.slice(8)
          socket.write("250 ok\r\n")
        } else if (/^DATA/i.test(line)) {
          reading = true
          socket.write("354 go on\r\n")
        } else if (/^QUIT/i.test(line)) socket.end("221 bye\r\n")
        else socket.write("250 ok\r\n")
      }
    })
  })
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (address === null || typeof address === "string") throw new Error("address")
  return { port: address.port, received }
}

it("sends a mail through the SMTP server named in SMTP_URL, signed in as its user", async () => {
  const { port, received } = await smtpServer()
  const send = smtpSender({ url: `smtp://sender:secret@127.0.0.1:${String(port)}`, from: "sign-in@example.com" })
  await send({
    to: "person@example.com",
    subject: "Sign in to AirDesign",
    text: "Your code: 123456",
    html: "<p>hi</p>",
  })
  expect(received).toHaveLength(1)
  expect(received[0]?.from).toContain("sign-in@example.com")
  expect(received[0]?.to).toContain("person@example.com")
  expect(received[0]?.user).toBe("sender")
  expect(received[0]?.data).toContain("Subject: Sign in to AirDesign")
  expect(received[0]?.data).toContain("Your code: 123456")
})

it("fails the send when the SMTP server cannot be reached", async () => {
  const { port } = await smtpServer()
  servers.splice(0).forEach((each) => each.close())
  const send = smtpSender({ url: `smtp://127.0.0.1:${String(port)}`, from: "sign-in@example.com" })
  await expect(send({ to: "person@example.com", subject: "s", text: "t", html: "h" })).rejects.toThrow()
})
