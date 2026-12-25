import { formatHeaders } from "@airdesign/catalog"

import { signInAddress } from "@/account/sign-in-address"

async function sent(path: string, body: object) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...formatHeaders },
    body: JSON.stringify(body),
  })
  return { status: response.status, answer: await response.json() }
}

export async function post(path: string, body: object) {
  const { status, answer } = await sent(path, body)
  if (status === 401 && answer.refusal === "session") window.location.assign(signInAddress(window.location))
  return answer
}

export async function postSignedOutQuiet(path: string, body: object) {
  return (await sent(path, body)).answer
}

export async function answered(path: string, body: object): Promise<boolean> {
  try {
    return (await post(path, body)).ok === true
  } catch {
    return false
  }
}
