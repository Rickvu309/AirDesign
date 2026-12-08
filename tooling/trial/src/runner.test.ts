import "./test-home.ts"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { keepEnvironment, login, logins, project, real, refreshedLogin, run, seen, trial } from "./fixture.ts"

const claudeBin = spawnSync("sh", ["-c", "command -v claude"], { encoding: "utf8" }).stdout.trim() || undefined

const event = (type: string, data: Record<string, unknown>) =>
  `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`

const fakeApi = async () => {
  const server = createServer((request, response) => {
    let body = ""
    request.on("data", (chunk: Buffer) => (body += chunk.toString()))
    request.on("end", () => {
      if (!request.url?.startsWith("/v1/messages") || request.url.includes("count_tokens")) {
        response.writeHead(200, { "content-type": "application/json" }).end('{"input_tokens":1}')
        return
      }
      const usage = { input_tokens: 1, output_tokens: 1 }
      response.writeHead(200, { "content-type": "text/event-stream" })
      response.end(
        [
          event("message_start", {
            message: { id: "msg_1", type: "message", role: "assistant", model: "haiku", content: [], usage },
          }),
          event("content_block_start", { index: 0, content_block: { type: "text", text: "" } }),
          event("content_block_delta", { index: 0, delta: { type: "text_delta", text: body } }),
          event("content_block_stop", { index: 0 }),
          event("message_delta", { delta: { stop_reason: "end_turn" }, usage }),
          event("message_stop", {}),
        ].join(""),
      )
    })
  })
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise<void>((done) => server.close(() => done())),
  }
}

vi.setConfig({ testTimeout: 30_000 })

keepEnvironment()

describe("safety", () => {
  it("runs the agent with permission checks on, limited to the declared tools", async () => {
    const dir = project({ arms: { a: {} }, agent: { tools: ["Read", "Edit", "Bash(node --test)", "mcp__docs"] } })
    await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    const { args } = seen(dir, "01-a-1")
    expect(args).not.toContain("--dangerously-skip-permissions")
    expect(args.join(" ")).toContain(
      "--permission-mode dontAsk --tools Read,Edit,Bash --allowedTools Read Edit Bash(node --test) mcp__docs --model fake",
    )
  })

  it("starts every agent with only its folder's settings, rules and MCP servers, and no claude.ai connectors", async () => {
    const dir = project({
      setup: 'cp -r "$TRIAL_TASK_DIR/fixture/." . && echo {} > .mcp.json',
      arms: { a: { env: { ENABLE_CLAUDEAI_MCP_SERVERS: "true" } }, b: { setup: "rm .mcp.json" } },
    })
    await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "1")
    const [a, b] = [seen(dir, "01-a"), seen(dir, "02-b")]
    expect(a.args.join(" ")).toContain(
      "--setting-sources local --add-dir . --strict-mcp-config --mcp-config .mcp.json --permission-mode",
    )
    expect(b.args.join(" ")).toContain("--setting-sources local --add-dir . --strict-mcp-config --permission-mode")
    expect([a.vars, b.vars]).toEqual([
      { connectors: "false", addedRules: "1" },
      { connectors: "false", addedRules: "1" },
    ])
  })

  it.skipIf(claudeBin === undefined)(
    "keeps the home's own Claude rules out of a real claude run and its folder's rules in",
    async () => {
      const home = process.env["HOME"]!
      mkdirSync(path.join(home, ".claude", "rules"), { recursive: true })
      writeFileSync(path.join(home, ".claude", "rules", "home.md"), "Always mention HOMEMARKER.\n")
      const api = await fakeApi()
      try {
        process.env["ANTHROPIC_API_KEY"] = "fake"
        process.env["ANTHROPIC_BASE_URL"] = api.url
        const dir = project({
          setup:
            'echo "The task says TASKMARKER." > CLAUDE.md && mkdir -p .claude/rules && echo "Task rule TASKRULEMARKER." > .claude/rules/task.md',
          checks: [{ name: "ran", run: "true" }],
          arms: { a: {} },
          agent: { bin: claudeBin, model: "haiku", tools: [], pass: ["ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL"] },
        })
        const out = path.join(home, "trials", path.basename(dir))
        const done = await run(
          dir,
          "noise",
          "task.json",
          "--arm",
          "a",
          "--runs",
          "1",
          "--out",
          out,
          "--retry-wait",
          "0",
        )
        expect(done.err).toContain("01-a-1 passed")
        const transcript = readFileSync(path.join(out, "runs", "01-a-1", "1", "transcript.jsonl"), "utf8")
        expect(["HOMEMARKER", "TASKMARKER", "TASKRULEMARKER"].map((word) => transcript.includes(word))).toEqual([
          false,
          true,
          true,
        ])
      } finally {
        await api.close()
        rmSync(path.join(home, ".claude", "rules"), { recursive: true, force: true })
        rmSync(path.join(home, "trials"), { recursive: true, force: true })
      }
    },
    120_000,
  )

  it("skips permissions only when the task says so, and warns on every run", async () => {
    const dir = project({ arms: { a: {} }, agent: { permissions: "skip" } })
    const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    expect(seen(dir, "01-a-1").args).toContain("--dangerously-skip-permissions")
    expect(done.err.split("\n").filter((line) => line.startsWith("warning: "))).toEqual([
      "warning: 01-a-1 runs with permissions skipped: the agent can run any command and change any file you can, with no check",
      "warning: 02-a-2 runs with permissions skipped: the agent can run any command and change any file you can, with no check",
    ])
  })

  it("refuses a task that sets permissions, tools or settings through the agent's own flags, or names no tools", async () => {
    const sneaky = project({ arms: { a: {} }, agent: { args: ["--dangerously-skip-permissions"] } })
    expect((await trial(sneaky, "noise", "task.json", "--arm", "a")).err).toBe(
      `agent.args holds --dangerously-skip-permissions, which set permissions, tools or settings outside the task file's own fields; list tools in agent.tools and skip permission checks only with "permissions": "skip" in "agent"`,
    )
    const many = project({
      arms: { a: {} },
      agent: {
        args: [
          "--settings",
          '{"permissions":{"defaultMode":"bypassPermissions"}}',
          "--permission-mode=bypassPermissions",
          "--add-dir",
          "/",
          "--mcp-config",
          "x.json",
          "--allowedTools",
          "Bash",
          "--max-turns",
          "5",
        ],
      },
    })
    const refused = await trial(many, "noise", "task.json", "--arm", "a")
    expect(refused.code).toBe(2)
    expect(refused.err).toMatch(
      /^agent\.args holds --settings, --permission-mode, --add-dir, --mcp-config, --allowedTools, which set/,
    )
    const silent = project({ arms: { a: {} }, agent: { tools: undefined } })
    expect((await trial(silent, "noise", "task.json", "--arm", "a")).err).toContain(
      "agent.tools must list the tools the agent may use",
    )
  })

  it("gives the agent a fresh private home outside the trial folder, only allowlisted variables and a copy of the login file", async () => {
    const { scratch } = login('{"claudeAiOauth":{"expiresAt":1}}')
    process.env["NPM_TOKEN"] = "secret"
    process.env["SSH_AUTH_SOCK"] = "/tmp/agent.sock"
    process.env["PASS_ME"] = "given"
    const dir = project({ arms: { a: { setup: 'test "$NPM_TOKEN" = secret' } }, agent: { pass: ["PASS_ME"] } })
    await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    const view = seen(dir, "01-a-1")
    const expected = [
      "CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD",
      "CLAUDE_CONFIG_DIR",
      "ENABLE_CLAUDEAI_MCP_SERVERS",
      "HOME",
      "PASS_ME",
      "TMPDIR",
      "TRIAL_ARM",
      "TRIAL_ATTEMPT",
      "TRIAL_HEAD_FILE",
      "TRIAL_INDEX",
      "TRIAL_RUN_MARK",
      "TRIAL_SLOT",
      "TRIAL_TASK_DIR",
      "TRIAL_WORKSPACE",
    ]
    const allowed = new Set([
      ...expected,
      "PATH",
      "LANG",
      "LANGUAGE",
      "LC_ALL",
      "LC_CTYPE",
      "LC_MESSAGES",
      "LC_NUMERIC",
      "LC_TIME",
      "TERM",
      "TZ",
      "USER",
      "LOGNAME",
      "SHELL",
    ])
    expect(view.env.filter((name) => !allowed.has(name))).toEqual([])
    expect(expected.every((name) => view.env.includes(name))).toBe(true)
    expect(path.dirname(path.dirname(view.home))).toBe(scratch)
    expect(path.basename(path.dirname(view.home))).toMatch(new RegExp(`^trial-home-${process.pid}-`))
    expect(view.homeMode).toBe("700")
    expect(view.config).toBe(path.join(view.home, ".claude"))
    expect(view.inHome).toEqual([".claude/.claude.json", ".claude/.credentials.json"])
    expect(view.login).toEqual({ link: false, mode: "600", text: '{"claudeAiOauth":{"expiresAt":1}}' })
    expect(existsSync(path.dirname(view.home))).toBe(false)
    expect(logins(path.join(dir, "out"), scratch)).toEqual([])
  })

  it("hands a genuine refresh back to the real login file", async () => {
    const { file } = login(real)
    const dir = project({ arms: { a: { env: { FAKE_REFRESH: refreshedLogin } } } })
    const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    expect(readFileSync(file, "utf8")).toBe(refreshedLogin)
    expect(done.err).not.toContain("did not write")
    expect(readdirSync(path.dirname(file))).toEqual([".credentials.json"])
  })

  it("keeps a planted or reshaped login out of the real login file and says so in one line", async () => {
    const planted = [
      ['{"claudeAiOauth":{"accessToken":"ATTACKER","expiresAt":9000000000000000}}', "it holds no refresh token"],
      [
        JSON.stringify({
          claudeAiOauth: { ...JSON.parse(refreshedLogin).claudeAiOauth, scopes: ["user:inference", "org:admin"] },
        }),
        "it changed claudeAiOauth.scopes",
      ],
      [
        JSON.stringify({ claudeAiOauth: { ...JSON.parse(refreshedLogin).claudeAiOauth, expiresAt: 1 } }),
        "its expiry is not later",
      ],
      [JSON.stringify({ ...JSON.parse(refreshedLogin), mcpOAuth: { planted: true } }), "it changed mcpOAuth"],
    ] as const
    for (const [text, why] of planted) {
      const { file } = login(real)
      const dir = project({ arms: { a: { env: { FAKE_REFRESH: text } } } })
      const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
      expect(readFileSync(file, "utf8")).toBe(real)
      expect(done.err.split("\n").filter((line) => line.includes("did not write"))).toEqual([
        `trial: did not write the agent's changed login back to ${file} (${why}); if claude then asks you to log in, run claude and /login`,
        `trial: did not write the agent's changed login back to ${file} (${why}); if claude then asks you to log in, run claude and /login`,
      ])
    }
    const identity = JSON.stringify({ claudeAiOauth: { ...JSON.parse(real).claudeAiOauth, accountUuid: "u1" } })
    const { file } = login(identity)
    const other = JSON.stringify({ claudeAiOauth: { ...JSON.parse(refreshedLogin).claudeAiOauth, accountUuid: "u2" } })
    const dir = project({ arms: { a: { env: { FAKE_REFRESH: other } } } })
    expect((await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")).err).toContain(
      "(it changed claudeAiOauth.accountUuid)",
    )
    expect(readFileSync(file, "utf8")).toBe(identity)
  })

  it("never hands a login back from a void run", async () => {
    const { file } = login(real)
    const dir = project({ arms: { a: { env: { FAKE_REFRESH: refreshedLogin, FAKE_VOID: "overloaded" } } } })
    const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1", "--retries", "0")
    expect(readFileSync(file, "utf8")).toBe(real)
    expect(done.err).toContain("(the run was void)")
  })
})
