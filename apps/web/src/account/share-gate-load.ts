import { shareGatePath, shareGateRoute, type ShareGate } from "@airdesign/catalog"

export async function loadShareGate(deck: string, send: typeof fetch = fetch): Promise<ShareGate | undefined> {
  try {
    const response = await send(shareGatePath(deck), { headers: { accept: "application/json" } })
    if (response.status !== 200) return undefined
    return shareGateRoute.result(await response.json())
  } catch {
    return undefined
  }
}
