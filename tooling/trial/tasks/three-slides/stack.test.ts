import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { down, forgetSessions, machineLock, mcpConfig, sessionFileOf, trialFolderOf } from "./stack.ts"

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

  it("finds the trial folder four levels above a run's workspace", () => {
    const at = workspace()
    expect(trialFolderOf(at)).toBe(path.dirname(path.dirname(path.dirname(path.dirname(at)))))
  })

  it("leaves no session cookie behind and stops the stack it names", () => {
    const at = workspace()
    writeFileSync(path.join(at, ".mcp.json"), mcpConfig("http://127.0.0.1:1", "airdesign.session=secret"))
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
    writeFileSync(path.join(killed, ".mcp.json"), mcpConfig("http://127.0.0.1:1", "airdesign.session=secret"))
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
})
