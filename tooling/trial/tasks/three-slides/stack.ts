import { execFileSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { oauthRoutes } from "../../../../packages/catalog/src/oauth-routes.ts"

const verify = ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs"

type MachineLock = { readonly takeMachineLock: (options: { readonly job: string }) => Promise<() => Promise<unknown>> }

export const machineLock = path.join(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "..",
  "tooling",
  "check",
  "machine-lock.mjs",
)

const takeMachineLock = async (options: { readonly job: string }) =>
  ((await import(machineLock)) as MachineLock).takeMachineLock(options)

const need = (name: string): string => {
  const value = process.env[name]
  if (value === undefined || value === "") throw new Error(`${name} is not set; run this task through pnpm trial`)
  return value
}

const run = (file: string, args: readonly string[], cwd: string): string =>
  execFileSync(file, [...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] })

const lastJson = (text: string): Record<string, string> =>
  JSON.parse(text.trim().split("\n").at(-1) ?? "{}") as Record<string, string>

export const trialFolderOf = (workspace: string): string => path.resolve(workspace, "..", "..", "..", "..")

export const checkoutOf = (trialFolder: string, arm: string): string => path.join(trialFolder, "checkouts", arm)

export const sessionFileOf = (workspace: string): string => path.join(workspace, "..", "session.json")

export const mcpConfig = (origin: string, token: string): string =>
  `${JSON.stringify({ mcpServers: { airdesign: { type: "http", url: `${origin}/mcp`, headers: { authorization: `Bearer ${token}` } } } }, null, 2)}\n`

const answerOf = async (response: Response, step: string): Promise<Record<string, unknown>> => {
  if (!response.ok) throw new Error(`the stack answered ${response.status} when the agent tried to ${step}`)
  return (await response.json()) as Record<string, unknown>
}

export const connectAgent = async (origin: string, cookie: string): Promise<string> => {
  const post = (at: string, body: unknown, step: string) =>
    fetch(`${origin}${at}`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(body),
    }).then((response) => answerOf(response, step))
  const redirect_uri = "http://localhost/callback"
  const verifier = randomBytes(32).toString("base64url")
  const { resource } = await answerOf(await fetch(`${origin}/.well-known/oauth-protected-resource`), "read its address")
  const { client_id } = await post(
    oauthRoutes.register.path,
    { client_name: "Claude Code", redirect_uris: [redirect_uri] },
    "register",
  )
  const { redirect } = await post(
    oauthRoutes.approve.path,
    {
      client_id,
      redirect_uri,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      resource,
    },
    "get approval",
  )
  const code = new URL(String(redirect)).searchParams.get("code") ?? ""
  const pairs = {
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    client_id: String(client_id),
    redirect_uri,
    resource: String(resource),
  }
  const response = await fetch(`${origin}${oauthRoutes.token.path}`, {
    method: "POST",
    body: new URLSearchParams(pairs),
  })
  const { access_token: token } = await answerOf(response, "get a token")
  if (typeof token !== "string" || token === "") throw new Error("the stack gave the agent no token")
  return token
}

export const projectSettings = `${JSON.stringify({ enableAllProjectMcpServers: true, enabledMcpjsonServers: ["airdesign"] }, null, 2)}\n`

export const forgetSessions = (trialFolder: string): void => {
  const runs = path.join(trialFolder, "runs")
  if (!existsSync(runs)) return
  for (const slot of readdirSync(runs))
    for (const attempt of readdirSync(path.join(runs, slot))) {
      const at = path.join(runs, slot, attempt)
      for (const file of [path.join(at, "session.json"), path.join(at, "workspace", ".mcp.json")])
        rmSync(file, { force: true })
    }
}

const makeCheckout = async (repo: string, checkout: string, ref: string): Promise<void> => {
  const commit = run("git", ["rev-parse", "--verify", `${ref}^{commit}`], repo).trim()
  mkdirSync(path.dirname(checkout), { recursive: true })
  run("git", ["worktree", "add", "--detach", "--quiet", checkout, commit], repo)
  const release = await takeMachineLock({ job: "trial checkout" })
  try {
    run("pnpm", ["install", "--frozen-lockfile", "--prefer-offline", "--silent"], checkout)
  } finally {
    await release()
  }
  console.log(`checked out ${ref} at ${commit} into ${checkout}`)
}

const up = async (): Promise<void> => {
  const workspace = need("TRIAL_WORKSPACE")
  const arm = need("TRIAL_ARM")
  const ref = process.env["TRIAL_COMMIT"] ?? process.env["AIRDESIGN_REF"] ?? ""
  if (ref === "")
    throw new Error(
      "the change arm measures the commit AIRDESIGN_REF names; run it as AIRDESIGN_REF=<branch or commit> pnpm trial run ...",
    )
  const repo = run("git", ["rev-parse", "--show-toplevel"], need("TRIAL_TASK_DIR")).trim()
  const trialFolder = trialFolderOf(workspace)
  if (!existsSync(path.join(trialFolder, "plan.json"))) throw new Error(`${trialFolder} is not a trial folder`)
  forgetSessions(trialFolder)
  const checkout = checkoutOf(trialFolder, arm)
  if (!existsSync(checkout)) await makeCheckout(repo, checkout, ref)
  const built = existsSync(path.join(checkout, "apps", "web", "dist"))
  const release = built ? undefined : await takeMachineLock({ job: "trial build" })
  let launched: Record<string, string>
  try {
    launched = lastJson(run(process.execPath, [verify, "launch", ...(built ? ["--no-build"] : [])], checkout))
  } finally {
    await release?.()
  }
  const stack = launched["run"] ?? ""
  const origin = launched["origin"] ?? ""
  const session = sessionFileOf(workspace)
  writeFileSync(session, `${JSON.stringify({ stack, origin, checkout })}\n`, { mode: 0o600 })
  const { cookie = "" } = lastJson(run(process.execPath, [verify, "sign-in", stack], checkout))
  writeFileSync(session, `${JSON.stringify({ stack, origin, checkout, cookie })}\n`, { mode: 0o600 })
  writeFileSync(path.join(workspace, ".mcp.json"), mcpConfig(origin, await connectAgent(origin, cookie)), {
    mode: 0o600,
  })
  mkdirSync(path.join(workspace, ".claude"), { recursive: true })
  writeFileSync(path.join(workspace, ".claude", "settings.local.json"), projectSettings)
  const head = run("git", ["rev-parse", "HEAD"], checkout).trim()
  writeFileSync(need("TRIAL_HEAD_FILE"), `${head}\n`)
  console.log(`stack ${stack} at ${origin} for arm ${arm}, head ${head}`)
}

export const down = (workspace: string, stop: (stack: string, checkout: string) => void): void => {
  const session = sessionFileOf(workspace)
  rmSync(path.join(workspace, ".mcp.json"), { force: true })
  if (!existsSync(session)) return
  const { stack, checkout } = JSON.parse(readFileSync(session, "utf8")) as { stack?: string; checkout?: string }
  rmSync(session, { force: true })
  if (stack !== undefined && stack !== "" && checkout !== undefined) stop(stack, checkout)
}

if (import.meta.main) {
  const [command] = process.argv.slice(2)
  if (command === "up") await up()
  else if (command === "down")
    down(need("TRIAL_WORKSPACE"), (stack, checkout) => run(process.execPath, [verify, "stop", stack], checkout))
  else {
    console.error("usage: node stack.ts up|down")
    process.exitCode = 2
  }
}
