import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { expect } from "@playwright/test"
import { test } from "./api-stack"
import { signedOut } from "./site-server.ts"

test.use({ storageState: signedOut })

let other: Server | undefined

test.afterEach(async () => {
  await new Promise<void>((resolve) => (other ? other.close(() => resolve()) : resolve()))
  other = undefined
})

function attacking(target: string, email: string): Promise<string> {
  const field = (text: string) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;")
  other = createServer((request, response) => {
    const link = new URL(request.url ?? "/", "http://localhost").searchParams.get("link")
    const page =
      link === null
        ? `<form method="POST" enctype="text/plain" action="${field(target)}"><input name="${field('{"email":"x')}" value="${field(`","email":"${email}"}`)}"></form><script>document.forms[0].submit()</script>`
        : `<script>location.href = ${JSON.stringify(link)}</script>`
    response.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html>${page}`)
  })
  return new Promise((resolve) => {
    other?.listen(0, "127.0.0.1", () => resolve(`http://localhost:${String((other?.address() as AddressInfo).port)}`))
  })
}

test("a page on another site cannot start a sign-in in a visitor's browser and sign them in to its own account", async ({
  page,
  stack,
}) => {
  const { accountRoutes, formatHeaders, signInRoutes } = await import("../../packages/catalog/src/index.ts")
  const attacker = `attacker${String(Date.now())}@example.com`
  const elsewhere = await attacking(`${stack.origin}${signInRoutes.email.path}`, attacker)
  const asked = page.waitForResponse((response) => response.url() === `${stack.origin}${signInRoutes.email.path}`)
  await page.goto(`${elsewhere}/`)
  const started = (await asked).status()
  const mail = stack.signInMail(attacker)
  if (mail !== undefined) {
    const link = new URL(mail.link)
    await page.goto(`${elsewhere}/?link=${encodeURIComponent(`${stack.origin}${link.pathname}${link.search}`)}`)
    await page.waitForURL((url) => url.origin === stack.origin && !url.pathname.startsWith("/sign-in/link"))
  }
  const profile = await page.request.post(`${stack.origin}${accountRoutes.profile.path}`, {
    headers: formatHeaders,
    data: {},
  })
  expect(await profile.text()).not.toContain(attacker)
  expect(profile.status()).toBe(401)
  expect(started).toBe(403)
})
