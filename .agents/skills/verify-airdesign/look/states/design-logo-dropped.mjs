import { slidePoint } from "../doom-deck.mjs"
import { designing, element } from "../doom-design.mjs"
import { logoMarkup, selectPicture } from "./design-logo-pasted.mjs"

async function drive(kit) {
  const { page } = kit
  await designing(kit)
  const point = await slidePoint(page, 1300, 560)
  await page.evaluate(
    async ([markup, point]) => {
      const image = new Image()
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
      await image.decode()
      const canvas = new OffscreenCanvas(960, 400)
      canvas.getContext("2d").drawImage(image, 0, 0, 960, 400)
      const png = await canvas.convertToBlob({ type: "image/png" })
      const transfer = new DataTransfer()
      transfer.items.add(new File([png], "logo.png", { type: "image/png" }))
      document.querySelector("[data-editor-stage]").dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: transfer,
          clientX: point.x,
          clientY: point.y,
        }),
      )
    },
    [logoMarkup, point],
  )
  await selectPicture(page)
}

export default { name: "design-logo-dropped", design: element, drive }
