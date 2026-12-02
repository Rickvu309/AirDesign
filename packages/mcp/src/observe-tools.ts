import {
  isJSONRPCErrorResponse,
  isJSONRPCRequest,
  isJSONRPCResultResponse,
  McpServer,
  type Implementation,
  type RequestId,
  type Transport,
} from "@modelcontextprotocol/server"

export type ToolCalled = (tool: string, ok: boolean) => void

export class ObservedTools extends McpServer {
  readonly #toolNames: ReadonlySet<string>
  readonly #called: ToolCalled

  constructor(info: Implementation, instructions: string, toolNames: ReadonlySet<string>, called: ToolCalled) {
    super(info, { instructions })
    this.#toolNames = toolNames
    this.#called = called
  }

  override async connect(transport: Transport): Promise<void> {
    const pending = new Map<RequestId, string>()
    const send = transport.send.bind(transport)
    transport.send = (message, options) => {
      if (isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message)) {
        const id = message.id
        const tool = id == null ? undefined : pending.get(id)
        if (id != null && tool !== undefined) {
          pending.delete(id)
          this.#called(tool, "result" in message && message.result.isError !== true)
        }
      }
      return send(message, options)
    }
    await super.connect(transport)
    const receive = transport.onmessage
    transport.onmessage = (message, extra) => {
      if (isJSONRPCRequest(message) && message.method === "tools/call") {
        const name = message.params?.name
        pending.set(message.id, typeof name === "string" && this.#toolNames.has(name) ? name : "unknown")
      }
      receive?.(message, extra)
    }
  }
}
