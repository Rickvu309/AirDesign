import { expect, type Page } from "@playwright/test"
import { test } from "./deck-test"
import { connectAgentCopy, connectChoices, connectedOf, waitingOf } from "../../apps/web/src/copy/connect-agent-copy"
import { productCopy } from "../../apps/web/src/copy/product-copy"
import { settingsCopy } from "../../apps/web/src/copy/settings-copy"

test.use({ reducedMotion: "reduce" })

type AgentRow = {
  id: string
  name: string | null
  agent: "claude" | "claude-code" | "codex" | "other" | typeof gemini.mark
  host: string
  connected: string
}

const mcpAddress = "https://mcp.airdesign.test/mcp"

async function mockHome(page: Page, email = "person@example.com") {
  await page.route("**/decks/list", (route) =>
    route.fulfill({
      json: { ok: true, account: { email }, decks: [], trash: [] },
    }),
  )
}

const [claude, chatgpt, gemini, other] = connectChoices
const claudeApp = claude.ways[0].open
const geminiApp = gemini.ways[0].open
const codeKind = claude.ways[1].id

function listAgents(page: Page, agents: () => AgentRow[]) {
  return page.route("**/account/agents", (route) =>
    route.fulfill({
      json: { ok: true, account: { email: "person@example.com" }, mcp: mcpAddress, agents: agents() },
    }),
  )
}

const connectDialog = (page: Page) => page.getByRole("dialog", { name: connectAgentCopy.title })

test("reaches Agents from the Home account menu, lists each agent by name alone, and disconnects one after confirming", async ({
  page,
}) => {
  await mockHome(page)

  let agents: AgentRow[] = [
    {
      id: "grant-claude",
      name: "Claude",
      agent: "claude",
      host: "claude.ai",
      connected: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    },
    {
      id: "grant-other",
      name: null,
      agent: "other",
      host: "127.0.0.1:8124",
      connected: new Date().toISOString(),
    },
  ]
  const revoked: unknown[] = []

  await listAgents(page, () => agents)
  await page.route("**/account/agents/revoke", async (route) => {
    const body = route.request().postDataJSON() as { id: string }
    revoked.push(body)
    agents = agents.filter((item) => item.id !== body.id)
    await route.fulfill({ json: { ok: true } })
  })

  await page.goto("/")
  await page.getByRole("button", { name: "person@example.com" }).click()
  await page.getByRole("menuitem", { name: "Agents" }).click()

  await expect(page).toHaveURL(/\/settings\/agents$/)
  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Agents", exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: settingsCopy.usage, exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "Account", exact: true })).toBeVisible()

  await expect(page.getByText("Claude", { exact: true })).toBeVisible()
  await expect(page.getByText("127.0.0.1:8124", { exact: true })).toBeVisible()
  await expect(page.getByText(/^Connected /)).toHaveCount(0)
  await expect(page.getByText(mcpAddress, { exact: true })).toHaveCount(0)

  const disconnectButtons = page.getByRole("button", { name: "Disconnect", exact: true })
  await expect(disconnectButtons).toHaveCount(2)
  await disconnectButtons.first().click()

  const dialog = page.getByRole("dialog", { name: "Disconnect Claude?" })
  await expect(
    dialog.getByText("Claude can no longer read or edit your decks. You can connect it again at any time."),
  ).toBeVisible()
  await dialog.getByRole("button", { name: "Cancel" }).click()
  await expect(dialog).toBeHidden()
  expect(revoked).toEqual([])

  await disconnectButtons.first().click()
  await dialog.getByRole("button", { name: "Disconnect", exact: true }).click()
  await expect(dialog).toBeHidden()
  expect(revoked).toEqual([{ id: "grant-claude" }])
  await expect(page.getByText("Claude", { exact: true })).toHaveCount(0)
  await expect(page.getByText("127.0.0.1:8124", { exact: true })).toBeVisible()

  await page.getByRole("button", { name: "Disconnect", exact: true }).click()
  const secondDialog = page.getByRole("dialog", { name: "Disconnect 127.0.0.1:8124?" })
  await secondDialog.getByRole("button", { name: "Disconnect", exact: true }).click()
  expect(revoked).toEqual([{ id: "grant-claude" }, { id: "grant-other" }])
  await expect(page.getByRole("heading", { name: settingsCopy.noAgents, exact: true })).toBeVisible()
})

test("lists a Gemini grant as Gemini with its mark, not the Google name its client registered", async ({ page }) => {
  await mockHome(page)
  await listAgents(page, () => [
    {
      id: "grant-gemini",
      name: "Google",
      agent: gemini.mark,
      host: "oauth-redirect.googleusercontent.com",
      connected: new Date().toISOString(),
    },
  ])

  await page.goto("/settings/agents")
  await expect(page.getByText(settingsCopy.gemini, { exact: true })).toBeVisible()
  await expect(page.getByText("Google", { exact: true })).toHaveCount(0)
  const disconnect = page.getByRole("button", { name: productCopy.disconnect, exact: true })
  await expect(disconnect.locator("xpath=..").locator("img")).toHaveCount(1)
  await disconnect.click()
  await expect(page.getByRole("dialog", { name: "Disconnect Gemini?" })).toBeVisible()
})

test("the connect dialog gives an app the address, Claude Code and Codex a terminal command and Antigravity a prompt, then says which agent connected without a reload", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await mockHome(page)
  let agents: AgentRow[] = []
  await listAgents(page, () => agents)

  const { claudeLinkOf, commandOf, setupPromptOf } = await import("../../apps/web/src/copy/connect-agent-lines")
  await page.goto("/settings/agents")
  await page.getByRole("button", { name: connectAgentCopy.title }).click()
  const dialog = connectDialog(page)

  await expect(dialog.getByRole("button", { name: claude.name, exact: true })).toHaveAttribute("aria-pressed", "true")
  await expect(dialog.getByText(connectAgentCopy.linkStep, { exact: true })).toBeVisible()
  await expect(dialog.getByRole("link", { name: claudeApp, exact: true })).toHaveAttribute(
    "href",
    claudeLinkOf(mcpAddress),
  )
  await expect(dialog.getByRole("link", { name: claudeApp, exact: true })).toHaveAttribute("target", "_blank")
  await expect(dialog.getByText(mcpAddress, { exact: true })).toHaveCount(0)
  await expect(dialog.getByRole("button", { name: connectAgentCopy.copy, exact: true })).toHaveCount(0)

  await dialog.getByRole("button", { name: settingsCopy.claudeCode, exact: true }).click()
  await expect(dialog.getByText(waitingOf(settingsCopy.claudeCode), { exact: true })).toBeVisible()
  await expect(dialog.getByText(connectAgentCopy.commandStep, { exact: true })).toBeVisible()
  await expect(dialog.getByText(claude.ways[1].web.text, { exact: true })).toBeVisible()
  await expect(dialog.getByRole("link", { name: claude.ways[1].web.link, exact: true })).toHaveAttribute(
    "href",
    claudeLinkOf(mcpAddress),
  )
  await expect(dialog.getByRole("button", { name: connectAgentCopy.copy, exact: true })).toHaveText("")
  await dialog.getByRole("button", { name: connectAgentCopy.copy, exact: true }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(commandOf(claude.ways[1].id, mcpAddress))
  await expect(dialog.getByRole("button", { name: productCopy.done, exact: true })).toBeVisible()
  await expect(dialog.getByRole("button", { name: productCopy.done, exact: true })).toHaveText("")

  await dialog.getByRole("button", { name: chatgpt.name, exact: true }).click()
  await dialog.getByRole("button", { name: chatgpt.ways[1].tab, exact: true }).click()
  await expect(dialog.getByText(waitingOf(chatgpt.ways[1].name), { exact: true })).toBeVisible()
  await dialog.getByRole("button", { name: connectAgentCopy.copy, exact: true }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(commandOf(chatgpt.ways[1].id, mcpAddress))
  await expect(dialog.getByRole("link", { name: claude.ways[1].web.link, exact: true })).toHaveCount(0)

  await dialog.getByRole("button", { name: gemini.name, exact: true }).click()
  await expect(dialog.getByRole("button", { name: gemini.ways[0].tab, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await expect(dialog.getByText(mcpAddress, { exact: true })).toBeVisible()
  await expect(dialog.getByRole("link", { name: geminiApp.label })).toHaveAttribute("href", geminiApp.href)
  await dialog.getByRole("button", { name: gemini.ways[1].tab, exact: true }).click()
  await expect(dialog.getByText(waitingOf(gemini.ways[1].name), { exact: true })).toBeVisible()
  await dialog.getByRole("button", { name: connectAgentCopy.copyPrompt, exact: true }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(setupPromptOf(mcpAddress))

  await dialog.getByRole("button", { name: other.name, exact: true }).click()
  await expect(dialog.getByText(mcpAddress, { exact: true })).toBeVisible()
  await expect(dialog.getByRole("link")).toHaveCount(0)
  await dialog.getByRole("button", { name: connectAgentCopy.copy, exact: true }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(mcpAddress)

  agents = [
    {
      id: "grant-code",
      name: settingsCopy.claudeCode,
      agent: codeKind,
      host: "127.0.0.1",
      connected: new Date().toISOString(),
    },
  ]
  const connected = page.getByRole("dialog", { name: connectedOf(settingsCopy.claudeCode) })
  await expect(connected).toBeVisible()
  await expect(connected.getByText(connectAgentCopy.connectedBody, { exact: true })).toBeVisible()
  await expect(connected.getByRole("button")).toHaveCount(1)
  await connected.getByRole("button", { name: productCopy.done, exact: true }).click()
  await expect(connected).toBeHidden()
  await expect(page.getByText(settingsCopy.claudeCode, { exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: productCopy.disconnect, exact: true })).toHaveCount(1)
})

test("Connect an agent stays in place as the list loads", async ({ page }) => {
  await mockHome(page)
  let release = () => {}
  const listing = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/account/agents", async (route) => {
    await listing
    await route.fulfill({
      json: { ok: true, account: { email: "person@example.com" }, mcp: mcpAddress, agents: [] },
    })
  })
  await page.goto("/settings/agents")
  const connect = page.getByRole("button", { name: connectAgentCopy.title, exact: true })
  await expect(connect).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const pending = await connect.boundingBox()
  release()
  await expect(page.getByRole("heading", { name: settingsCopy.noAgents, exact: true })).toBeVisible()
  expect(await connect.boundingBox()).toEqual(pending)
})

test("a list answer that arrives late never replaces a newer one, so a connected agent stays listed", async ({
  page,
}) => {
  await mockHome(page)
  let agents: AgentRow[] = []
  let hold = false
  let held!: () => void
  const heldArrived = new Promise<void>((resolve) => {
    held = resolve
  })
  let release!: () => void
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/account/agents", async (route) => {
    const answer = { ok: true, account: { email: "person@example.com" }, mcp: mcpAddress, agents }
    if (hold) {
      hold = false
      held()
      await released
    }
    await route.fulfill({ json: answer })
  })

  await page.goto("/settings/agents")
  await expect(page.getByRole("heading", { name: settingsCopy.noAgents, exact: true })).toBeVisible()

  hold = true
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await heldArrived
  await page.getByRole("button", { name: connectAgentCopy.title }).click()
  await expect(connectDialog(page).getByRole("link", { name: claudeApp, exact: true })).toHaveAttribute("href", /mcp$/)
  agents = [
    {
      id: "grant-code",
      name: settingsCopy.claudeCode,
      agent: codeKind,
      host: "127.0.0.1",
      connected: "2026-11-26T00:00:00Z",
    },
  ]
  const connected = page.getByRole("dialog", { name: connectedOf(settingsCopy.claudeCode) })
  await connected.getByRole("button", { name: productCopy.done, exact: true }).click()
  await expect(page.getByRole("button", { name: productCopy.disconnect, exact: true })).toHaveCount(1)

  const late = page.waitForResponse("**/account/agents")
  release()
  await late
  await expect(page.getByRole("button", { name: productCopy.disconnect, exact: true })).toHaveCount(1)
  await expect(page.getByText(settingsCopy.noAgents, { exact: true })).toHaveCount(0)
})

test("the connect dialog asks for the list one request at a time and closes from its Close button", async ({
  page,
}) => {
  await mockHome(page)
  let inFlight = 0
  let most = 0
  let seen = 0
  let secondArrived!: () => void
  const second = new Promise<void>((resolve) => {
    secondArrived = resolve
  })
  let release!: () => void
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.goto("/")
  await page.route("**/account/agents", async (route) => {
    seen += 1
    inFlight += 1
    most = Math.max(most, inFlight)
    if (seen === 1) {
      inFlight -= 1
      return route.fulfill({ status: 500, body: "failed" })
    }
    if (seen === 2) {
      secondArrived()
      await released
    }
    inFlight -= 1
    await route.fulfill({
      json: { ok: true, account: { email: "person@example.com" }, mcp: mcpAddress, agents: [] },
    })
  })

  await page.locator("[data-decks-sidebar]").getByRole("button", { name: connectAgentCopy.title }).click()
  const dialog = connectDialog(page)
  const retry = dialog.getByRole("button", { name: productCopy.payTryAgain, exact: true })
  await expect(retry).toBeVisible()
  await second
  await retry.click()
  release()
  await expect(dialog.getByRole("link", { name: claudeApp, exact: true })).toHaveAttribute("href", /mcp$/)
  expect(most).toBe(1)

  await dialog.getByRole("button", { name: productCopy.close, exact: true }).click()
  await expect(dialog).toBeHidden()
})

test("renders empty, loading, failed, and signed-out states without a blank page", async ({ page }) => {
  let unblockLoad!: () => void
  let blockFirstLoad: Promise<void> | null = new Promise<void>((resolve) => {
    unblockLoad = resolve
  })
  let shouldFail = true

  await page.route("**/account/agents", async (route) => {
    if (blockFirstLoad !== null) {
      const wait = blockFirstLoad
      blockFirstLoad = null
      await wait
    }
    if (shouldFail) {
      await route.fulfill({ status: 500, body: "failed" })
      return
    }
    await route.fulfill({
      json: {
        ok: true,
        account: { email: "person@example.com" },
        mcp: mcpAddress,
        agents: [],
      },
    })
  })

  await page.goto("/settings/agents")
  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible()
  await expect(page.getByRole("heading", { name: settingsCopy.agents, exact: true })).toBeVisible()
  await expect(page.getByText(settingsCopy.noAgents, { exact: true })).toHaveCount(0)

  unblockLoad()
  const retry = page.getByRole("button", { name: productCopy.payTryAgain, exact: true })
  await expect(retry).toBeVisible()
  await expect(page.getByText(settingsCopy.noAgents, { exact: true })).toHaveCount(0)

  await page.getByRole("button", { name: connectAgentCopy.title }).click()
  const dialog = connectDialog(page)
  await expect(dialog.getByRole("alert")).toHaveText(new RegExp(`^${connectAgentCopy.loadFailed}`))
  shouldFail = false
  await dialog.getByRole("button", { name: productCopy.payTryAgain, exact: true }).click()
  await expect(dialog.getByRole("link", { name: claudeApp, exact: true })).toHaveAttribute("href", /mcp$/)
  await page.keyboard.press("Escape")

  await expect(page.getByRole("heading", { name: settingsCopy.noAgents, exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: connectAgentCopy.title })).toBeVisible()
})

test("a phone wraps the address only after a slash, never inside a word", async ({ page }) => {
  const address = "https://studio.airdesign.app/mcp"
  await mockHome(page)
  await page.route("**/account/agents", (route) =>
    route.fulfill({ json: { ok: true, account: { email: "person@example.com" }, mcp: address, agents: [] } }),
  )
  await page.goto("/settings/agents")
  await page.getByRole("button", { name: connectAgentCopy.title }).click()
  await connectDialog(page).getByRole("button", { name: other.name, exact: true }).click()
  const shown = connectDialog(page).getByText(address, { exact: true })
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    const lines = await shown.evaluate((element) => {
      const range = document.createRange()
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      const found: { top: number; text: string }[] = []
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const text = node.textContent ?? ""
        for (let index = 0; index < text.length; index++) {
          range.setStart(node, index)
          range.setEnd(node, index + 1)
          const top = range.getBoundingClientRect().top
          const last = found.at(-1)
          if (last !== undefined && top < last.top + 2) last.text += text.charAt(index)
          else found.push({ top, text: text.charAt(index) })
        }
      }
      return found.map((line) => line.text)
    })
    expect(lines.join("")).toBe(address)
    for (const line of lines.slice(0, -1)) expect(line, `${width}px: ${lines.join(" | ")}`).toMatch(/\/$/)
    for (const line of lines.slice(1)) expect(line, `${width}px: ${lines.join(" | ")}`).not.toMatch(/^\//)
  }
})

test("signed out on /settings/agents goes to sign-in with the path and query", async ({ page }) => {
  await page.route("**/account/agents", (route) =>
    route.fulfill({ status: 401, json: { ok: false, refusal: "session" } }),
  )
  await page.route("**/sign-in?*", (route) => route.fulfill({ body: "Sign in" }))
  await page.goto("/settings/agents?source=menu")
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fsettings%2Fagents%3Fsource%3Dmenu$/)
})

test("selects the address and says how to copy it when clipboard access fails", async ({ page }) => {
  await mockHome(page)
  await listAgents(page, () => [])
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: () => Promise.reject(new DOMException("Denied", "NotAllowedError")),
      },
    })
  })
  await page.goto("/settings/agents")
  await expect(page.getByRole("heading", { name: settingsCopy.noAgents, exact: true })).toBeVisible()
  const sidebar = page.locator("[data-decks-sidebar]")
  await expect(sidebar.getByRole("button", { name: connectAgentCopy.title })).toHaveCount(0)

  await page.getByRole("button", { name: connectAgentCopy.title }).click()
  const dialog = connectDialog(page)
  await dialog.getByRole("button", { name: other.name, exact: true }).click()
  await expect(dialog.getByRole("status")).toHaveText("")
  await dialog.getByRole("button", { name: connectAgentCopy.copy, exact: true }).click()
  await expect(dialog.getByRole("button", { name: connectAgentCopy.copyFailed, exact: true })).toBeVisible()
  await expect(dialog.getByRole("status")).toHaveText(connectAgentCopy.copyManually)
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(mcpAddress)
  await page.keyboard.press("Escape")

  await page.getByRole("link", { name: settingsCopy.usage, exact: true }).click()
  await expect(sidebar.getByRole("button", { name: connectAgentCopy.title })).toBeVisible()
})
