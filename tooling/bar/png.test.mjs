import { crc32 } from "node:zlib"
import { pngFault } from "./png.mjs"
import { picture } from "./test-picture.mjs"
import { same } from "../shared/same.mjs"

for (const filterType of [0, 1, 2, 3, 4]) {
  same(
    `a real picture passes with filter ${filterType}`,
    pngFault(picture(800, 400, undefined, { filterType })),
    undefined,
  )
  same(
    `a flat picture fails with filter ${filterType}`,
    pngFault(picture(800, 400, () => 255, { filterType })),
    "is one flat colour, so it shows nothing",
  )
  same(
    `one changed pixel in the last corner is seen with filter ${filterType}`,
    pngFault(picture(800, 400, (x, y) => (x === 799 && y === 399 ? 0 : 255), { filterType })),
    undefined,
  )
}
for (const colorType of [0, 2, 4, 6])
  same(`colour type ${colorType} is read`, pngFault(picture(800, 400, undefined, { colorType })), undefined)

const whole = picture()
same("an empty file fails", pngFault(Buffer.alloc(0)), "is an empty file")
same("a web page named .png fails", pngFault(Buffer.from("<html>404</html>")), "is not a PNG")
same("a picture cut short fails", pngFault(whole.subarray(0, whole.length - 40)), "is a broken PNG")
same("a bare signature fails", pngFault(whole.subarray(0, 8)), "is a broken PNG")
const damaged = Buffer.from(whole)
damaged.fill(0, 60, 90)
same("a damaged picture fails", pngFault(damaged), "is a broken PNG")
same("an icon fails", pngFault(picture(32, 32))?.startsWith("is 32 by 32 pixels, too small"), true)
const resized = (width, height) => {
  const bytes = Buffer.from(whole)
  bytes.writeUInt32BE(width, 16)
  bytes.writeUInt32BE(height, 20)
  bytes.writeUInt32BE(crc32(bytes.subarray(12, 29)), 29)
  return bytes
}
const vast = resized(100_000, 100_000)
same("a claimed size no picture has is refused before it is read", pngFault(vast)?.includes("too large to read"), true)
const taller = resized(800, 401)
same("a picture with fewer rows than it claims fails", pngFault(taller), "is a broken PNG")

const checksum = Buffer.from(whole)
checksum[checksum.length - 20] ^= 1
same("a wrong checksum fails", pngFault(checksum), "is a broken PNG")
same("16 bits per channel is read", pngFault(picture(800, 400, undefined, { bitDepth: 16 })), undefined)
const narrow = Buffer.from(whole)
narrow[24] = 1
narrow.writeUInt32BE(crc32(narrow.subarray(12, 29)), 29)
same("1 bit per channel is refused", pngFault(narrow)?.includes("8 or 16 bits"), true)

console.log("png tests passed")
