import { openFeedbackMenu } from "../open-feedback.mjs"

async function drive(kit) {
  await kit.signIn()
  await openFeedbackMenu(kit, "home")
}

export default { name: "feedback-home-menu", design: null, drive }
