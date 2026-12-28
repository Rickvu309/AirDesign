type Place = { readonly url: string; readonly headers: Readonly<Record<string, string>> }

export const sending = ({ url, headers }: Place, file: string) =>
  [
    "curl -sS -f -X PUT",
    ...Object.entries(headers)
      .filter(([name]) => name !== "content-length")
      .map(([name, value]) => `-H '${name}: ${value}'`),
    `--data-binary @${file} '${url}'`,
  ].join(" ")
