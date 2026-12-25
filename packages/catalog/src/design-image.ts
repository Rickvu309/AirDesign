const designName = /^design:([a-z0-9-]{1,30})\/([a-z0-9-]{1,80})(?:\?([0-9a-f]{6}(?:-[0-9a-f]{6}){0,4}))?$/

export type DesignImage = {
  readonly set: string
  readonly slug: string
  readonly colors: readonly string[]
}

export function designImage(name: string): DesignImage | undefined {
  const read = designName.exec(name)
  if (read === null) return undefined
  const [, set, slug, colors] = read
  return { set: set!, slug: slug!, colors: colors === undefined ? [] : colors.split("-").map((each) => `#${each}`) }
}

export const designAddress = ({ set, slug, colors }: DesignImage): string =>
  `design:${set}/${slug}${colors.length === 0 ? "" : `?${colors.map((each) => each.slice(1).toLowerCase()).join("-")}`}`
