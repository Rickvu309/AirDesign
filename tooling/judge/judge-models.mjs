const judgeModels = new Map([
  ["claude-opus-5-5", { vendor: "anthropic" }],
  ["claude-sonnet-5-5", { vendor: "anthropic" }],
  ["claude-opus-5-6", { vendor: "anthropic" }],
  ["claude-sonnet-5-6", { vendor: "anthropic" }],
  ["gemini-4-hydrogen-high", { vendor: "google" }],
  ["gemini-4-neon-xhigh", { vendor: "google" }],
  ["gpt-6.2-sol", { vendor: "openai" }],
  ["gpt-6.3-astra", { vendor: "openai" }],
  ["grok-4.7", { vendor: "xai" }],
  ["hy4-flash-free", { vendor: "tencent" }],
  ["claude-sonnet", { vendor: "anthropic", legacy: "Version unknown." }],
  ["gemini-4-hydrogen", { vendor: "google", legacy: "Variant unknown." }],
])

export function assertJudgeVendor({ model, vendor }, { recording = false } = {}) {
  const known = judgeModels.get(model)
  if (known === undefined) throw new Error(`Unknown judge model "${model}".`)
  if (vendor !== known.vendor) throw new Error(`"${model}" requires "${known.vendor}", got "${vendor}".`)
  if (recording && known.legacy !== undefined)
    throw new Error(`Legacy judge "${model}". ${known.legacy} Use the exact model id.`)
}
