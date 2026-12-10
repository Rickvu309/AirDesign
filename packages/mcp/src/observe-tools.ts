import {
  isJSONRPCErrorResponse,
  isJSONRPCRequest,
  isJSONRPCResultResponse,
  McpServer,
  type Implementation,
  type JSONRPCErrorResponse,
  type JSONRPCResultResponse,
  type RequestId,
  type Transport,
} from "@modelcontextprotocol/server"

export type ToolCalled = (tool: string) => (ok: boolean, refusal: string | undefined) => void
type Finish = ReturnType<ToolCalled>

function refusalOf(message: JSONRPCResultResponse | JSONRPCErrorResponse): string | undefined {
  if (!("result" in message)) return "unknown"
  if (message.result.isError !== true) return undefined
  const code: unknown = Reflect.get(Object(message.result.structuredContent), "refusal")
  return typeof code === "string" ? code : "unknown"
}

export class ObservedTools extends McpServer {
  readonly #toolNames: ReadonlySet<string>
  readonly #called: ToolCalled

  constructor(info: Implementation, instructions: string, toolNames: ReadonlySet<string>, called: ToolCalled) {
    super(info, { instructions })
    this.#toolNames = toolNames
    this.#called = called
  }

  override async connect(transport: Transport): Promise<void> {
    const pending = new Map<RequestId, Finish>()
    const send = transport.send.bind(transport)
    transport.send = (message, options) => {
      if (isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message)) {
        const id = message.id
        const finish = id == null ? undefined : pending.get(id)
        if (id != null && finish !== undefined) {
          pending.delete(id)
          const refusal = refusalOf(message)
          finish(refusal === undefined, refusal)
        }
      }
      return send(message, options)
    }
    await super.connect(transport)
    const receive = transport.onmessage
    transport.onmessage = (message, extra) => {
      if (isJSONRPCRequest(message) && message.method === "tools/call") {
        const name = message.params?.name
        pending.set(message.id, this.#called(typeof name === "string" && this.#toolNames.has(name) ? name : "unknown"))
      }
      receive?.(message, extra)
    }
  }
}
