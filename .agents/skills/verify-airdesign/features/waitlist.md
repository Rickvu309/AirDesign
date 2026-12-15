# Join the Pro waitlist

After: landing-page

`tests/browser/site-waitlist.spec.ts` holds the form on the site.

## How to get to it (user POV)

On the site, Pricing, then Pro. The field is Email for the Pro waitlist. A bad address shows "Use an email like me@example.com." A good one shows "You're on the waitlist" and keeps it across a reload. Leave the waitlist brings the field back and says "You left the waitlist."

## Driving it with verify-airdesign

`$V drive` opens the app origin. The form is on `kit.siteOrigin`. A scratch journey opens `${siteOrigin}/pricing`, clicks Pro in the Plans navigation, fills the field inside `section[aria-label=Pro]`, and presses Enter. `ada` showed the alert. `Ada@Example.com` joined, stayed after a reload, and left.

## Gotchas

- The joined state is a paragraph, "You're on the waitlist". After leaving, the field is back and the status is "You left the waitlist."
