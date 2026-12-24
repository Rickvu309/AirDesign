import { PNG } from "pngjs"

export const picture = (width = 800, height = 400, paint = (x) => (x < width / 2 ? 40 : 200), options = {}) => {
  const image = new PNG({ width, height })
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) image.data.fill(paint(x, y), (y * width + x) * 4, (y * width + x) * 4 + 3)
  for (let at = 3; at < image.data.length; at += 4) image.data[at] = 255
  return PNG.sync.write(image, options)
}
