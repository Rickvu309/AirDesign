import {
  autoLightMost,
  type PhotoMark,
  type PhotoRecipe,
  readPhotoRecipe,
  type StoredPicture,
} from "@airdesign/catalog"

export type PhotoPart = keyof PhotoRecipe
export type PhotoChange = (recipe: PhotoRecipe) => PhotoRecipe

export const partOrder = ["cutOut", "erase", "light", "look", "straighten"] as const satisfies readonly PhotoPart[]
export const marksMost = 40
export const lightMost = autoLightMost
export const turnMost = 15

const settledRecipe = (recipe: PhotoRecipe): PhotoRecipe => {
  const read = readPhotoRecipe(recipe)
  return read.ok ? read.recipe : recipe
}

const handOf = (light: PhotoRecipe["light"]) => {
  if (typeof light !== "object") return {}
  const { auto: _auto, ...hand } = light
  return hand
}

export const lightShare = ({ light }: PhotoRecipe): number =>
  light === "auto" ? 100 : typeof light === "object" ? (light.auto ?? 0) : 0

export const lightByHand = ({ light }: PhotoRecipe): boolean => Object.keys(handOf(light)).length > 0

export const without =
  (...parts: readonly PhotoPart[]): PhotoChange =>
  (recipe) =>
    settledRecipe(Object.fromEntries(Object.entries(recipe).filter(([part]) => !parts.some((each) => each === part))))

export const withLight =
  (share: number): PhotoChange =>
  (recipe) => {
    const { look: _look, ...rest } = recipe
    return settledRecipe({ ...rest, light: { ...handOf(recipe.light), auto: share } })
  }

export const withLook =
  (like: StoredPicture): PhotoChange =>
  (recipe) =>
    settledRecipe({ ...recipe, light: handOf(recipe.light), look: { like } })

export const withTurn =
  (straighten: number): PhotoChange =>
  (recipe) =>
    settledRecipe({ ...recipe, straighten })

export const withCut: PhotoChange = (recipe) => settledRecipe({ ...recipe, cutOut: recipe.cutOut ?? {} })

export const withErased =
  (marks: readonly PhotoMark[]): PhotoChange =>
  (recipe) =>
    settledRecipe({ ...recipe, erase: [...(recipe.erase ?? []), ...marks] })

export const untouched: PhotoChange = () => ({})
