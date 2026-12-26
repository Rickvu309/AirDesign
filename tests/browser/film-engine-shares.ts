type Size = { readonly width: number; readonly height: number }

export function sharesOf(picture: CanvasImageSource, { width, height }: Size) {
  const read = new OffscreenCanvas(width, height).getContext("2d")!
  read.drawImage(picture, 0, 0)
  const { data } = read.getImageData(0, 0, width, height)
  const share = (is: (red: number, green: number, blue: number) => boolean) => {
    let count = 0
    for (let at = 0; at < data.length; at += 4) if (is(data[at]!, data[at + 1]!, data[at + 2]!)) count++
    return count / width / height
  }
  return {
    thing: share((red, green, blue) => red > 110 && green < 100 && blue < 100),
    photo: share((red, green, blue) => blue > red + 60 && green > red + 60),
    bare: share((_red, green, blue) => blue < 90 && green > 140),
    paper: share((red, green, blue) => Math.min(red, green, blue) > 215),
  }
}
