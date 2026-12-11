const hostedDollars = 4
const capSetting = "Check that AIRA_WEEKLY_ALLOWANCE on Railway is unset or 4."
const countrySetting = "Check that AIRA_COUNTRY_CHECK on Railway is unset or on."

export function hostedAiraFaults(answer) {
  if (answer.status !== 200 || answer.json?.ok !== true) {
    return [
      `The usage answer was refused with status ${String(answer.status)}, so the weekly cap and the country check could not be read. Check that the smoke session is still signed in.`,
    ]
  }
  const faults = []
  const allowed = answer.json.usage?.allowed
  if (typeof allowed !== "number") {
    faults.push(
      `Hosted Aira has no weekly cap: the usage answer reports no allowance where ${String(hostedDollars)} dollars is expected. ${capSetting}`,
    )
  } else if (allowed !== hostedDollars) {
    faults.push(
      `Hosted Aira has the wrong weekly cap: the usage answer reports ${String(allowed)} dollars where ${String(hostedDollars)} is expected. ${capSetting}`,
    )
  }
  if (answer.json.countryCheck !== true) {
    faults.push(`Hosted Aira does not check the visitor's country. ${countrySetting}`)
  }
  return faults
}

const secretSetting = "Check that FORWARD_SECRET on Railway is set and equals the web worker's FORWARD_SECRET."

export function forwardedHeaderFaults(front, forged) {
  const faults = []
  if (front.status !== 200 || front.json?.frontVouched !== true) {
    faults.push(
      `The hosted API does not believe the visitor country its own front server passes on, so Aira serves no one. ${secretSetting}`,
    )
  }
  if (forged.status !== 200) {
    faults.push(
      `The forged usage answer was refused with status ${String(forged.status)}, so whether forged headers are believed could not be read.`,
    )
  } else if (forged.json?.frontVouched !== false || forged.json?.available !== false) {
    faults.push(
      "The hosted API believes a visitor country and address that a caller forged without the front server's secret.",
    )
  }
  return faults
}

const landingSetting = "Check that FORWARD_SECRET on the airdesign-landing worker is set and equals Railway's."

export function siteFrontFaults(answer) {
  if (answer.status !== 200) {
    return [
      `The site's front check answered status ${String(answer.status)}, so whether the hosted API believes the site's front server could not be read. Check that the site serves the deployed commit.`,
    ]
  }
  if (answer.json?.frontVouched === true) return []
  return [
    `The hosted API does not believe the site's front server, so sign-in mail started from the site is not capped per visitor. ${landingSetting}`,
  ]
}
