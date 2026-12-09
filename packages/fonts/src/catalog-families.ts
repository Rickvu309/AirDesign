export type FontFamily = {
  readonly family: string
  readonly category: string
  readonly folder: string
  readonly license: string
  readonly notice: string
}

export type CatalogFile = { readonly revision: string; readonly families: readonly FontFamily[] }

export type FontCatalog = {
  readonly revision: string
  readonly byName: ReadonlyMap<string, FontFamily>
}

const geist: FontFamily = {
  family: "Geist",
  category: "Sans Serif",
  folder: "local",
  license: "OFL",
  notice: "Geist-OFL.txt",
}

const liberationSansNarrow: FontFamily = {
  family: "Liberation Sans Narrow",
  category: "Sans Serif",
  folder: "local",
  license: "GPL-2.0-with-font-exception",
  notice: "LiberationSansNarrow-LICENSE.txt",
}

export function readCatalog(file: CatalogFile): FontCatalog {
  const families = [...file.families.map((font) => (font.family === geist.family ? geist : font)), liberationSansNarrow]
  return { revision: file.revision, byName: new Map(families.map((font) => [font.family.toLowerCase(), font])) }
}
