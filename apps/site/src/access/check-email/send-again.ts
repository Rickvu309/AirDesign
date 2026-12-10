import { readPendingEmail } from "../pending-sign-in-email"
import { askForSignInEmail } from "../sign-in-requests"
import { emailBusyFor, signInCopy } from "../sign-in-copy"

export function connectSendAgain(button: HTMLButtonElement, status: HTMLElement, apiBase = ""): void {
  button.addEventListener("click", async () => {
    const email = readPendingEmail()
    if (email === null || button.disabled) {
      return
    }
    button.disabled = true
    status.textContent = ""
    const asked = await askForSignInEmail(apiBase, email)
    button.disabled = false
    const sent = "path" in asked
    status.textContent = sent
      ? signInCopy.sentAgain
      : asked.failure === "busy"
        ? emailBusyFor(asked.minutes)
        : signInCopy.emailFailed
    status.toggleAttribute("data-failed", !sent)
  })
}
