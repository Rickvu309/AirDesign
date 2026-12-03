export const accountFuzzGood = {
  "POST /feedback": [{ shape: "json", answers: 200, says: '"ok":true', fields: { text: "Feedback" } }],
  "POST /crash": [{ shape: "json", answers: 204, fields: { type: "TypeError", stack: "", handled: false } }],
  "POST /account/profile": [{ shape: "json", answers: 200, fields: {} }],
  "POST /account/name": [{ shape: "json", answers: 200, fields: { name: "Ada Lovelace" } }],
  "POST /account/format": [{ shape: "json", answers: 200, fields: { format: "standard" } }],
  "POST /account/agents": [{ shape: "json", answers: 200, says: '"ok":true', fields: {} }],
  "POST /account/agents/revoke": [
    { shape: "json", answers: 403, says: '"refusal":"owner"', fields: { id: "missing" } },
  ],
  "POST /account/delete": [{ shape: "json", answers: 400, fields: { email: "wrong@example.com" } }],
  "GET /intercom/token": [{ shape: "none", answers: 404 }],
} satisfies Record<
  string,
  readonly {
    shape: "json" | "none"
    answers: number
    fields?: object
    says?: string
  }[]
>
