export const signInCopy = {
  sendingEmail: "Sending email…",
  emailRefused: "Use an email like me@example.com.",
  emailFailed: "Email not sent. Try again.",
  emailBusy: "Email not sent. Try again in a few minutes.",
  codeRefused: "Code didn't work. Use the newest.",
  sendAgain: "Send it again",
  sentAgain: "Sent again. Use the newest code.",
  logTitle: "Check the server log",
  linkInLog: "Sign-in link made for",
  mailInLog: "This server sends no mail. To see your link and code, run",
  logCommand: "docker compose logs app",
} as const

export function emailBusyFor(minutes: number | undefined): string {
  if (minutes === undefined) return signInCopy.emailBusy
  return `Email not sent. Try again in ${String(minutes)} ${minutes === 1 ? "minute" : "minutes"}.`
}
