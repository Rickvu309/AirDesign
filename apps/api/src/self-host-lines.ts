import { productVersion } from "@airdesign/catalog"

type ReadySettings = {
  readonly publicOrigin: string
  readonly showSignInLink: boolean
  readonly aira: { readonly key: string | undefined }
}

export function readyLines({ publicOrigin, showSignInLink, aira }: ReadySettings): readonly string[] {
  return [
    `AirDesign ${productVersion}`,
    ...(aira.key === undefined ? ["Aira is off: set AIRA_ANTHROPIC_KEY to your Anthropic key to turn it on."] : []),
    showSignInLink
      ? `AirDesign is ready at ${publicOrigin}. Sign in with any email address: no mail is sent, so the first account's link opens on the sign-in page, and every later link and code is printed here.`
      : `AirDesign is ready at ${publicOrigin}.`,
  ]
}
