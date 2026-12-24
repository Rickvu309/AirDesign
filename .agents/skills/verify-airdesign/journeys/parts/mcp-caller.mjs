export function mcpCaller(origin, token) {
  return async (method, params, signal) => {
    const response = await fetch(`${origin}/mcp`, {
      method: "POST",
      signal,
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    })
    const text = await response.text()
    const line = text.startsWith("{")
      ? text
      : text
          .split("\n")
          .find((each) => each.startsWith("data: "))
          ?.slice(6)
    if (line === undefined) throw new Error(`/mcp answered ${String(response.status)} to ${method}: ${text}`)
    return JSON.parse(line)
  }
}
