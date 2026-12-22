import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { connectAgent, down, forgetSessions, machineLock, mcpConfig, sessionFileOf, trialFolderOf } from "./stack.ts"

const made: string[] = []

const workspace = () => {
  const trial = mkdtempSync(path.join(tmpdir(), "three-slides-"))
  made.push(trial)
  const at = path.join(trial, "runs", "01-main", "1", "workspace")
  mkdirSync(at, { recursive: true })
  return at
}

afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("the three-slide stack", () => {
  it("takes the machine lock from a file that exists", () => {
    expect(existsSync(machineLock), machineLock).toBe(true)
  })

  it("loads in plain Node, as a trial's setup runs it", () => {
    const usage = spawnSync(process.execPath, [path.join(import.meta.dirname, "stack.ts")], { encoding: "utf8" })
    expect(usage.stderr).toContain("usage: node stack.ts up|down")
  })

  it("finds the trial folder four levels above a run's workspace", () => {
    const at = workspace()
    expect(trialFolderOf(at)).toBe(path.dirname(path.dirname(path.dirname(path.dirname(at)))))
  })

  it("leaves no session cookie or token behind and stops the stack it names", () => {
    const at = workspace()
    writeFileSync(path.join(at, ".mcp.json"), mcpConfig("http://127.0.0.1:1", "secret"))
    writeFileSync(
      sessionFileOf(at),
      JSON.stringify({ stack: "run-1", checkout: "/checkout", cookie: "airdesign.session=secret" }),
    )
    const stopped: string[] = []
    down(at, (stack, checkout) => stopped.push(`${stack} ${checkout}`))
    expect([existsSync(path.join(at, ".mcp.json")), existsSync(sessionFileOf(at))]).toEqual([false, false])
    expect(stopped).toEqual(["run-1 /checkout"])
  })

  it("removes the session cookies a killed trial left before a run starts its own", () => {
    const killed = workspace()
    writeFileSync(path.join(killed, ".mcp.json"), mcpConfig("http://127.0.0.1:1", "secret"))
    writeFileSync(sessionFileOf(killed), JSON.stringify({ cookie: "airdesign.session=secret" }))
    forgetSessions(trialFolderOf(killed))
    expect([existsSync(path.join(killed, ".mcp.json")), existsSync(sessionFileOf(killed))]).toEqual([false, false])
  })

  it("does nothing more when setup never started a stack", () => {
    const at = workspace()
    const stopped: string[] = []
    down(at, (stack) => stopped.push(stack))
    expect(stopped).toEqual([])
  })

  it("connects the agent as an outside agent: a token over OAuth, and no cookie in its settings", async () => {
    const seen: { path: string; cookie: string | undefined; body: string }[] = []
    const answers: Readonly<Record<string, unknown>> = {
      "/.well-known/oauth-protected-resource": { resource: "https://app.test/mcp" },
      "/oauth/register": { client_id: "client-1" },
      "/oauth/approve": { redirect: "http://localhost/callback?code=code-1" },
      "/oauth/token": { access_token: "token-1" },
    }
    const server = createServer((req, res) => {
      let body = ""
      req.on("data", (part) => (body += String(part)))
      req.on("end", () => {
        const at = req.url ?? ""
        seen.push({ path: at, cookie: req.headers.cookie, body })
        res.writeHead(answers[at] === undefined ? 404 : 200, { "content-type": "application/json" })
        res.end(JSON.stringify(answers[at] ?? {}))
      })
    })
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    try {
      const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
      const token = await connectAgent(origin, "airdesign.session=secret")
      expect(token).toBe("token-1")
      const approved = JSON.parse(seen.find((each) => each.path === "/oauth/approve")!.body) as Record<string, string>
      const asked = new URLSearchParams(seen.find((each) => each.path === "/oauth/token")!.body)
      const verifier = asked.get("code_verifier") ?? ""
      expect(createHash("sha256").update(verifier).digest("base64url")).toBe(approved["code_challenge"])
      expect([asked.get("code"), asked.get("resource")]).toEqual(["code-1", "https://app.test/mcp"])
      const config = mcpConfig(origin, token)
      expect(config).toContain('"authorization": "Bearer token-1"')
      expect(config).not.toContain("cookie")
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
})
