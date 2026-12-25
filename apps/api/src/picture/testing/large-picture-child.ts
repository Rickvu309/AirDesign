process.on("message", (message: { readonly job: { readonly id: number } }) =>
  process.send?.({ done: message.job.id, made: { failure: "bytes" } }),
)
process.send?.({ ready: true })
