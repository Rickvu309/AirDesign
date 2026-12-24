import { catalog, projectTools, type AgentOp, type person } from "@airdesign/catalog"

import { type Answer, refused, told, unadmitted } from "./answer.js"
import { appStateTool } from "./app-state-tool.js"
import { budgeted } from "./call-budget.js"
import type { DeckHost } from "./deck-host.js"
import { executeTool } from "./execute-tool.js"
import { getStyleTool, readSkillBeside, readSkillTool } from "./skill-tools.js"
import { stopRunTool } from "./stop-tool.js"
import { undoRunTool } from "./undo-tool.js"

export type Session = {
  readonly agent: string
  readonly name?: string
  readonly guided?: boolean
  readonly mint: () => string
  once?: string | undefined
  onceFor?: (raw: unknown) => Promise<string>
  said?: ReturnType<typeof person.said>
}

const tools = projectTools(catalog)

const opOf = (name: string): AgentOp | undefined => tools.find((tool) => tool.name === name)?.op

export const callTool = (
  name: string,
  raw: unknown,
  session: Session,
  host: DeckHost,
  pendingFonts: ReadonlySet<string> = new Set(),
): Promise<Answer> => budgeted(() => toolCall(name, raw, session, host, pendingFonts))

async function toolCall(
  name: string,
  raw: unknown,
  session: Session,
  host: DeckHost,
  pendingFonts: ReadonlySet<string> = new Set(),
): Promise<Answer> {
  const op = opOf(name)
  if (op === undefined) return refused("field")
  const refusal = await unadmitted(host, "tool")
  if (refusal !== undefined) return refusal
  const once = session.once ?? session.mint()
  switch (op) {
    case "get_app_state":
      return appStateTool(raw, host)
    case "send_feedback": {
      const parsed = catalog.send_feedback.read(raw)
      if (!parsed.ok) return refused("field")
      const result = await host.sendFeedback(parsed.text, JSON.stringify([session.agent, once]))
      return told(result.ok, result)
    }
    case "read_skill":
      return session.guided === true ? readSkillTool(raw, true, host.admin !== undefined) : readSkillBeside(raw, host)
    case "get_style":
      return getStyleTool(raw)
    case "execute": {
      const known = session.once ?? (await session.onceFor?.(raw).catch(() => null))
      if (known === null) return refused("store")
      return executeTool(raw, { id: session.agent, name: session.name }, known ?? once, host, pendingFonts)
    }
    case "stop_run":
      return stopRunTool(raw, session.agent, once, host)
    case "undo_run":
      return undoRunTool(raw, session.agent, once, host)
  }
}
