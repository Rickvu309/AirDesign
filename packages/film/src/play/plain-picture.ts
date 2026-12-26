const longest = 2048

export async function plainPicture(file: Blob): Promise<Blob> {
  if (file.type !== "image/svg+xml") return file
  const address = URL.createObjectURL(file)
  try {
    const drawing = new Image()
    drawing.src = address
    await drawing.decode()
    const { naturalWidth: wide, naturalHeight: high } = drawing
    const scale = longest / Math.max(1, wide, high)
    const sheet = new OffscreenCanvas(Math.max(1, Math.round(wide * scale)), Math.max(1, Math.round(high * scale)))
    sheet.getContext("2d")?.drawImage(drawing, 0, 0, sheet.width, sheet.height)
    return await sheet.convertToBlob({ type: "image/png" })
  } finally {
    URL.revokeObjectURL(address)
  }
}
