import { productVersion } from "./product-version.js"

export type BuildStamp = { readonly version: string; readonly commit: string; readonly release: string }

const fullCommit = /^[0-9a-f]{40}$/

export function buildStamp(commit: string | undefined): BuildStamp {
  const known = commit !== undefined && fullCommit.test(commit) ? commit : "unknown"
  return { version: productVersion, commit: known, release: `airdesign@${productVersion}+${known}` }
}
