import type { refused } from "@airdesign/agent"

type Toolwide = "busy" | "many" | "other" | "rate" | "script" | "server" | "setup" | "unknown"

const words = {
  busy: "Too many scripts from one account ran at once",
  dead: "Named a layer, slide or page that is not in the file",
  deck: "Named a file this account can't reach",
  field: "Sent a field that is missing, unknown or in the wrong form",
  fonts: "Words could not be measured in their font",
  full: "The account has no room left",
  kind: "Moved a layer into itself or into one that can't hold it",
  "last-slide": "Tried to remove a file's only slide or page",
  limit: "Passed a limit on a layer, a slide, a page, a file or an allowance",
  many: "Searched for photos too often in a short time",
  other: "Refused for a reason with no name",
  owner: "Tried something this account may not do with the file",
  payload: "The file was too large for one call",
  person: "Needed something only the person can do or allow",
  "person-protected": "Tried to change a layer a person had just edited",
  rate: "Called too often in a short time",
  "run-fenced": "Kept working in a run that had stopped",
  script: "Its script failed or ran too long",
  server: "An outside service did not answer",
  setup: "Used a service that is not set up on this server",
  stale: "The file changed while the call ran",
  store: "The file could not be read or saved",
  unknown: "Failed with no reason recorded",
} as const satisfies Record<Parameters<typeof refused>[0] | Toolwide, string>

export function refusalWords(code: string): string {
  return Object.hasOwn(words, code) ? words[code as keyof typeof words] : "No description for this reason yet"
}
