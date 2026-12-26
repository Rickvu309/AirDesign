process.on("message", (message: { readonly export: { readonly id: number } }) => {
  const { id } = message.export
  for (const [part, byte] of [
    [id, 1],
    [id - 1, 9],
    [id, 2],
  ] as const)
    process.send?.({ part, bytes: new Uint8Array([byte]) })
  process.send?.({ done: id, made: { file: "Deck.zip", bytes: new Uint8Array([3]) } })
})
process.send?.({ ready: true })
