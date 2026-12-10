import type * as doom from "@airdesign/doom"

type TemplateRedaction = {
  readonly doom: doom.Doom
  readonly name: string
  readonly tags: readonly string[]
  readonly slideOutline: readonly string[]
}

export type RedactTemplate = (
  source: doom.Doom,
  keepImages: boolean,
  email: string,
) => Promise<TemplateRedaction | "limit" | { readonly refusal: "allowance"; readonly resets: string }>
