type ReadySettings = {
  readonly publicOrigin: string
  readonly showSignInLink: boolean
  readonly aira: { readonly key: string | undefined }
}

export function readyLines({ publicOrigin, showSignInLink, aira }: ReadySettings): readonly string[] {
  return [
    ...(aira.key === undefined ? ["Aira is off: set AIRA_ANTHROPIC_KEY to your Anthropic key to turn it on."] : []),
    showSignInLink
      ? `AirDesign is ready at ${publicOrigin}. Sign in with any email address: no mail is sent, the sign-in page opens your link.`
      : `AirDesign is ready at ${publicOrigin}.`,
  ]
}
