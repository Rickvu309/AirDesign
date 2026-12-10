import { accountRoutes, oauthRoutes, signOutRoutes } from "@airdesign/catalog"
import { useEffect, useRef, useState } from "react"
import type { ConsentAgent } from "@/connect/agent-pair"
import { ConnectError } from "@/connect/connect-error"
import { ApproveAgent } from "@/connect/approve-agent"
import { ClaudeConnected } from "@/connect/screens/claude-connected"
import {
  claudeCodeConnect,
  claudeConnect,
  codexConnect,
  connectAbility,
  geminiConnect,
  otherConnect,
} from "@/copy/connect-copy"
import { authorizationError, navigableAddress, oauthErrorRedirect } from "@/connect/oauth-request"
import { buildSettings } from "@/lib/build-settings"

type Agent = ConsentAgent | null

const screens = ["claude", "claude-code", "codex", "gemini", "other"] as const
type Screen = (typeof screens)[number]

function isScreen(value: unknown): value is Screen {
  return screens.some((screen) => screen === value)
}

type Consent = {
  agent: Agent
  name: string
  title: string
  subtitle: string
  ability: string
  footer: string
  screenTitle: string
  clientId: string
  redirectUri: string
  codeChallenge: string
  state: string | null
  resource: string | undefined
  account: { initials: string; email: string; name: string }
}

type View =
  | { kind: "loading"; client?: ReturnType<typeof presentation> }
  | { kind: "refused" }
  | { kind: "unavailable" }
  | { kind: "consent"; consent: Consent }
  | { kind: "connected"; consent: Consent }

type Reply = { response: Response; body: unknown }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function refusal(body: unknown): "session" | "client" | "redirect" | "resource" | "field" | "challenge" | null {
  if (!isRecord(body) || body.ok !== false) return null
  if (
    body.refusal === "session" ||
    body.refusal === "client" ||
    body.refusal === "redirect" ||
    body.refusal === "resource" ||
    body.refusal === "field" ||
    body.refusal === "challenge"
  )
    return body.refusal
  return null
}

async function post(path: string, body: unknown): Promise<Reply | null> {
  try {
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
    const payload: unknown = await response.json().catch(() => null)
    return { response, body: payload }
  } catch {
    return null
  }
}

function signInAddress(): string {
  const signIn = new URL(buildSettings.signIn, window.location.origin)
  signIn.searchParams.set("next", window.location.pathname + window.location.search)
  return signIn.href
}

function presentation(screen: Screen, host: string) {
  if (screen === "claude")
    return {
      agent: "claude" as const,
      name: "Claude",
      ...claudeConnect,
      screenTitle: claudeConnect.approveTitle,
    }
  if (screen === "claude-code")
    return {
      agent: "claude" as const,
      name: "Claude Code",
      ...claudeCodeConnect,
      screenTitle: claudeConnect.approveTitle,
    }
  if (screen === "codex")
    return {
      agent: "codex" as const,
      name: "Codex",
      ...codexConnect,
      screenTitle: codexConnect.approveTitle,
    }
  if (screen === "gemini")
    return {
      agent: "gemini" as const,
      name: "Gemini",
      ...geminiConnect,
      screenTitle: claudeConnect.approveTitle,
    }
  const copy = otherConnect(host)
  return {
    agent: null,
    name: host,
    title: copy.title,
    subtitle: claudeConnect.subtitle,
    ability: copy.ability,
    footer: copy.footer,
    screenTitle: claudeConnect.approveTitle,
  }
}

function clientScreen(body: unknown): { screen: Screen; host: string } | null {
  if (!isRecord(body) || body.ok !== true || typeof body.redirect_host !== "string") return null
  if (!isScreen(body.screen)) return null
  return { screen: body.screen, host: body.redirect_host }
}

function consentSpace() {
  if (typeof window === "undefined") return undefined
  const redirect = new URLSearchParams(window.location.search).get("redirect_uri")
  if (redirect === null || !URL.canParse(redirect)) return undefined
  const host = new URL(redirect).host
  return host === "" ? undefined : otherConnect(host)
}

async function consentRequest(
  onClient: (content: ReturnType<typeof presentation>) => void,
): Promise<{ kind: "redirect"; address: string } | Exclude<View, { kind: "loading" | "connected" }>> {
  const current = new URL(window.location.href)
  const query = current.searchParams
  const resource = query.has("resource") ? (query.get("resource") ?? "") : undefined
  const clientBody: Record<string, string> = {
    client_id: query.get("client_id") ?? "",
    redirect_uri: query.get("redirect_uri") ?? "",
  }
  if (resource !== undefined) clientBody.resource = resource
  const clientReply = await post(oauthRoutes.client.path, clientBody)
  if (clientReply === null || clientReply.response.status >= 500 || clientReply.response.status === 429)
    return { kind: "unavailable" }
  const clientRefusal = refusal(clientReply.body)
  if (clientReply.response.status === 401) {
    if (clientRefusal === "session") return { kind: "redirect", address: signInAddress() }
    return { kind: "refused" }
  }
  if (clientReply.response.status === 400 && clientRefusal !== null) return { kind: "refused" }
  if (!clientReply.response.ok) return { kind: "refused" }
  const client = clientScreen(clientReply.body)
  if (client === null) return { kind: "refused" }

  onClient(presentation(client.screen, client.host))

  const redirectUri = query.get("redirect_uri") ?? ""
  const requestError = authorizationError(query)
  if (requestError !== null) {
    try {
      return {
        kind: "redirect",
        address: oauthErrorRedirect(redirectUri, requestError, query.get("state")),
      }
    } catch {
      return { kind: "refused" }
    }
  }

  const profile = await post(accountRoutes.profile.path, {})
  if (profile === null || profile.response.status >= 500 || profile.response.status === 429)
    return { kind: "unavailable" }
  if (profile.response.status === 401) return { kind: "redirect", address: signInAddress() }
  if (!profile.response.ok || !isRecord(profile.body) || profile.body.ok !== true) return { kind: "refused" }
  const account = profile.body.account
  if (!isRecord(account) || typeof account.email !== "string" || account.email.length === 0) return { kind: "refused" }

  const name = typeof account.name === "string" ? account.name.trim() : ""
  const initials = name
    ? name
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => Array.from(word)[0])
        .join("")
        .toUpperCase()
    : account.email.slice(0, 1).toUpperCase()
  const content = presentation(client.screen, client.host)
  return {
    kind: "consent",
    consent: {
      ...content,
      clientId: query.get("client_id") ?? "",
      redirectUri,
      codeChallenge: query.get("code_challenge") ?? "",
      state: query.has("state") ? (query.get("state") ?? "") : null,
      resource,
      account: {
        initials,
        name,
        email: account.email,
      },
    },
  }
}

function leave(address: string, setView: (view: View) => void, connected?: Consent) {
  const destination = navigableAddress(address)
  if (destination === null) {
    setView({ kind: "refused" })
    return
  }
  const go = () => window.location.assign(destination)
  if (connected === undefined) {
    go()
    return
  }
  setView({ kind: "connected", consent: connected })
  window.setTimeout(go, 700)
}

export function OAuthAuthorize() {
  const started = useRef(false)
  const approving = useRef(false)
  const [view, setView] = useState<View>({ kind: "loading" })
  const [isApproving, setIsApproving] = useState(false)
  const space = consentSpace()

  useEffect(() => {
    if (started.current) return
    started.current = true
    void consentRequest((client) => setView({ kind: "loading", client })).then((answer) => {
      if (answer.kind === "redirect") {
        leave(answer.address, setView)
        return
      }
      setView(answer)
    })
  }, [])

  function deny(consent: Consent) {
    try {
      leave(oauthErrorRedirect(consent.redirectUri, "access_denied", consent.state), setView)
    } catch {
      setView({ kind: "refused" })
    }
  }

  async function switchAccount() {
    const reply = await post(signOutRoutes.session.path, {})
    if (reply?.response.ok) window.location.assign(signInAddress())
    else setView({ kind: "unavailable" })
  }

  async function allow(consent: Consent) {
    if (approving.current) return
    approving.current = true
    setIsApproving(true)
    const body: Record<string, string> = {
      client_id: consent.clientId,
      redirect_uri: consent.redirectUri,
      code_challenge: consent.codeChallenge,
      code_challenge_method: "S256",
    }
    if (consent.state !== null) body.state = consent.state
    if (consent.resource !== undefined) body.resource = consent.resource

    const answer = await post(oauthRoutes.approve.path, body)
    if (answer === null || answer.response.status >= 500 || answer.response.status === 429) {
      setView({ kind: "unavailable" })
      return
    }
    const approveRefusal = refusal(answer.body)
    if (answer.response.status === 400 && approveRefusal !== null) {
      setView({ kind: "refused" })
      return
    }
    if (
      !answer.response.ok ||
      !isRecord(answer.body) ||
      answer.body.ok !== true ||
      typeof answer.body.redirect !== "string"
    ) {
      setView({ kind: "refused" })
      return
    }

    leave(answer.body.redirect, setView, consent)
  }

  if (view.kind === "loading") {
    return (
      <ApproveAgent
        agent={view.client?.agent}
        title={view.client?.title ?? "Connect an agent"}
        subtitle={view.client?.subtitle ?? claudeConnect.subtitle}
        ability={view.client?.ability ?? connectAbility}
        footer={view.client?.footer ?? ""}
        screenTitle={view.client?.screenTitle ?? "Connect an agent"}
        account={null}
        space={space}
      />
    )
  }
  if (view.kind === "refused" || view.kind === "unavailable") {
    return <ConnectError kind={view.kind} />
  }

  if (view.kind === "connected") {
    return (
      <ClaudeConnected
        agent={view.consent.agent}
        name={view.consent.name}
        screenTitle={claudeConnect.connectedScreenTitle}
      />
    )
  }
  return (
    <ApproveAgent
      agent={view.consent.agent}
      title={view.consent.title}
      subtitle={view.consent.subtitle}
      ability={view.consent.ability}
      footer={view.consent.footer}
      screenTitle={view.consent.screenTitle}
      account={view.consent.account}
      space={space}
      onDeny={() => deny(view.consent)}
      onAllow={() => void allow(view.consent)}
      onSwitch={() => void switchAccount()}
      approving={isApproving}
    />
  )
}
