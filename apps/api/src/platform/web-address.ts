const longestAddress = 2048

export class WebAddress {
  readonly #url: URL

  private constructor(url: URL) {
    this.#url = url
  }

  static read(raw: string): WebAddress | null {
    if (raw.length > longestAddress || !URL.canParse(raw)) return null
    const url = new URL(raw)
    if (url.protocol !== "https:" || url.username !== "" || url.password !== "" || url.port !== "") return null
    return url.hostname === "" ? null : new WebAddress(url)
  }

  get url(): URL {
    return new URL(this.#url.href)
  }

  get href(): string {
    return this.#url.href
  }
}

export const imageAddress = (raw: string): WebAddress | null => WebAddress.read(raw)
