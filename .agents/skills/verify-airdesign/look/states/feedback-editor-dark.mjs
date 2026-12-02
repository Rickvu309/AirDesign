import { openFeedbackMenu } from "../open-feedback.mjs"

const { feedbackCopy: copy } = await import("../../../../../apps/web/src/copy/feedback-copy.ts")

async function drive(kit) {
  await kit.page.emulateMedia({ colorScheme: "dark" })
  await kit.signIn()
  await openFeedbackMenu(kit, "editor")
  await kit.page.getByRole("option", { name: copy.title, exact: true }).click()
  await kit.page.getByRole("dialog", { name: copy.title, exact: true }).waitFor()
}

export default {
  name: "feedback-editor-dark",
  design: "/screens/s81-04-account-feedback-empty",
  drive,
}
