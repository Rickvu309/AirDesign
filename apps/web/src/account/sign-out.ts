import { signOutRoutes } from "@airdesign/catalog"
import { signInAddress } from "@/account/sign-in-address"
import { stopMessenger } from "@/account/messenger"

export async function signOut(): Promise<void> {
  const response = await fetch(signOutRoutes.session.path, { method: signOutRoutes.session.method })
  if (!response.ok) return
  stopMessenger()
  window.location.assign(signInAddress(window.location))
}
