import { flowbiteBlue, transhumansRed } from "./colors-art.js"

const designKinds = ["3d", "illustration", "shape", "pattern", "texture"] as const
export type DesignKind = (typeof designKinds)[number]

export type DesignSet = {
  readonly kinds: readonly DesignKind[]
  readonly credit: string
  readonly licence: string
  readonly page: string
  readonly files: readonly string[]
  readonly accent?: { readonly from: number; readonly to: number; readonly base: string }
  readonly ink?: "white"
}

const free = "CC0, no credit line needed on the design"
const mit = "MIT licence, no credit line needed on the design"
const cdn = "https://cdn.jsdelivr.net/gh"
const raw = "https://raw.githubusercontent.com"
const pinned = (repository: string, commit: string, folder: string) => [
  `${cdn}/${repository}@${commit}/${folder}/`,
  `${raw}/${repository}/${commit}/${folder}/`,
]

export const sets = {
  "3dicons": {
    kinds: ["3d"],
    credit: "3D object from 3dicons",
    licence: free,
    page: "https://3dicons.co",
    files: ["https://3dicons.sgp1.cdn.digitaloceanspaces.com/v1/dynamic/"],
  },
  fluent: {
    kinds: ["3d"],
    credit: "3D object from Microsoft Fluent Emoji",
    licence: mit,
    page: "https://github.com/microsoft/fluentui-emoji",
    files: pinned("microsoft/fluentui-emoji", "1ffb34c752ecf5d402f04cfb4b392c77f57c54bc", "assets"),
  },
  flowbite: {
    kinds: ["illustration"],
    credit: "Illustration from Flowbite",
    licence: mit,
    page: "https://github.com/themesberg/flowbite-illustrations",
    files: pinned("themesberg/flowbite-illustrations", "8e5c17ff01b9f1a31bc3ad1c18d0d8a439eb4b81", "src/3d/light"),
    accent: { from: 200, to: 235, base: flowbiteBlue },
  },
  "open-doodles": {
    kinds: ["illustration"],
    credit: "Illustration from Open Doodles by Pablo Stanley",
    licence: free,
    page: "https://www.opendoodles.com",
    files: ["https://opendoodles.s3-us-west-1.amazonaws.com/"],
    accent: { from: 330, to: 355, base: transhumansRed },
  },
  transhumans: {
    kinds: ["illustration"],
    credit: "Illustration from Transhumans by Pablo Stanley",
    licence: free,
    page: "https://www.transhumans.xyz",
    files: ["https://cdn.prod.website-files.com/64c73d04a946980a4476537e/"],
  },
  coolshapes: {
    kinds: ["shape"],
    credit: "Shape from Coolshapes",
    licence: mit,
    page: "https://coolshap.es",
    files: pinned("realvjy/coolshap.es", "de6c8f97ff8dac8e56cb9560c119f443645c7a3f", "public/shapes/svg"),
    ink: "white",
  },
  dddoodle: {
    kinds: ["shape"],
    credit: "Hand drawing from dddoodle by fffuel, CC BY 4.0",
    licence: "CC BY 4.0, print the credit",
    page: "https://fffuel.co/dddoodle/",
    files: ["https://fffuel.co/images/dddoodle/"],
  },
  vintageart: {
    kinds: ["shape", "illustration"],
    credit: "Vintage engraving from the vintageart collection by WelshPixie",
    licence: free,
    page: "https://github.com/WelshPixie/vintageart",
    files: [`${cdn}/WelshPixie/vintageart@5c8214b04a6adba795ab96067c1f7fda6d7c7cb8/`],
  },
  patterns: {
    kinds: ["pattern"],
    credit: "Pattern from pattern.monster",
    licence: mit,
    page: "https://pattern.monster",
    files: [],
  },
  drawn: {
    kinds: ["pattern"],
    credit: "Pattern drawn by AirDesign",
    licence: "free to use, no credit line needed on the design",
    page: "https://airdesign.app",
    files: [],
  },
  ambientcg: {
    kinds: ["texture"],
    credit: "Texture from ambientCG",
    licence: free,
    page: "https://ambientcg.com",
    files: ["https://acg-media.struffelproductions.com/file/ambientCG-Web/media/surface-preview/"],
  },
} as const satisfies Readonly<Record<string, DesignSet>>

export type SetName = keyof typeof sets
export const isSet = (name: string): name is SetName => Object.hasOwn(sets, name)
