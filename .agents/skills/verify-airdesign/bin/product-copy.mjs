import { existsSync } from "node:fs"
import { createRequire, registerHooks } from "node:module"

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@airdesign/") && context.parentURL?.includes("/apps/web/src/copy/")) {
      return next(specifier, { ...context, conditions: [...context.conditions, "import"] })
    }
    if (specifier.startsWith(".") && context.parentURL?.includes("/apps/web/src/")) {
      const typed = new URL(`${specifier}.ts`, context.parentURL)
      if (existsSync(typed)) return { url: typed.href, shortCircuit: true }
    }
    return next(specifier, context)
  },
})

export const { productCopy, starOf, unstarOf } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/product-copy.ts",
)

export const { fileWords, homeCopy, pageSizeWords, productWords } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/home-copy.ts",
)
export const { airaCopy, airaFileCopy, airaStarters, airaStepWords, silentStep } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/aira-copy.ts",
)
export const { templateCopy, templateFileCopy } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/template-copy.ts",
)
export const { undoCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/undo-copy.ts")

export const { fillCopy, fillWords } = createRequire(import.meta.url)("../../../../apps/web/src/copy/fill-copy.ts")
export const { colorCopy, colorFileCopy } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/color-copy.ts",
)
export const { formatCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/format-copy.ts")

export const { accountCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/account-copy.ts")
export const { boxCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/box-copy.ts")
export const { designCopy, designFileCopy } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/design-copy.ts",
)

export const { picturePanelCopy: pictureCopy, pictureWords } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/picture-panel-copy.ts",
)

export const { borderCopy, borderWords } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/border-copy.ts",
)
export const { appearanceCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/appearance-copy.ts")
export const { creditsCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/credits-copy.ts")

export function readReplaceImageCopy() {
  return createRequire(import.meta.url)("../../../../apps/web/src/copy/picture-copy.ts").pictureCopy.replace
}

export const { slideListCopy, slideMenuCopy, slideSkipCopy } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/slide-list-copy.ts",
)
export const { slideViewCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/slide-view-copy.ts")

export const { notesCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/notes-copy.ts")
export const { frameCopy, layoutWords } = createRequire(import.meta.url)("../../../../apps/web/src/copy/frame-copy.ts")
export const { shapeCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/shape-copy.ts")
export const { shortcutCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/shortcut-copy.ts")

export const { guideWords } = createRequire(import.meta.url)("../../../../apps/web/src/copy/guide-copy.ts")
export const { textCopy, textWords } = createRequire(import.meta.url)("../../../../apps/web/src/copy/text-copy.ts")
export const { editorCopy, editorFileCopy, blockCopy, refusalCopy, refusalFileCopy } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/editor-copy.ts",
)

export const { exportCopy, exportFileCopy } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/export-copy.ts",
)
export const { settingsCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/settings-copy.ts")

export const { deckViewCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/deck-view-copy.ts")
export const { presentCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/present-copy.ts")
export const { showtimeCopy, showtimeTopics } = createRequire(import.meta.url)(
  "../../../../apps/web/src/copy/showtime-copy.ts",
)
export const { placeholderRoles } = createRequire(import.meta.url)("../../../../apps/web/src/copy/placeholder-copy.ts")
