import { openFeedbackMenu } from "../open-feedback.mjs"

async function drive(kit) {
  await kit.signIn()
  await openFeedbackMenu(kit, "editor")
}

export default { name: "feedback-editor-menu", design: null, drive }
