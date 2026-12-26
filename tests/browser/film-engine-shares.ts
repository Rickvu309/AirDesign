type Size = { readonly width: number; readonly height: number }

function pixelsOf(picture: CanvasImageSource, { width, height }: Size): Uint8ClampedArray {
  const read = new OffscreenCanvas(width, height).getContext("2d")!
  read.drawImage(picture, 0, 0)
  return read.getImageData(0, 0, width, height).data
}

export function apart(one: CanvasImageSource, other: CanvasImageSource, size: Size): number {
  const [first, second] = [pixelsOf(one, size), pixelsOf(other, size)]
  return first.reduce((most, value, at) => Math.max(most, Math.abs(value - second[at]!)), 0)
}

export function sharesOf(picture: CanvasImageSource, size: Size) {
  const { width, height } = size
  const data = pixelsOf(picture, size)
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

export async function frameAt(video: HTMLVideoElement, seconds: number, within: number) {
  const sought = new Promise<void>((resolve, reject) => {
    video.onerror = () => {
      reject(new Error(video.error?.message))
    }
    const look = () =>
      video.requestVideoFrameCallback((_now, { mediaTime }) => {
        if (Math.abs(seconds - mediaTime) < within) resolve()
        else look()
      })
    look()
  })
  video.currentTime = seconds
  await sought
}
