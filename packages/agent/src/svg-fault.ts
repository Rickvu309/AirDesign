import type { MarkupFault } from "@airdesign/doom"
import { quote } from "@airdesign/taste/words"

const named = (tag: MarkupFault["tag"]) =>
  tag === undefined ? "The svg" : tag.id === undefined ? `<${tag.name}>` : `<${tag.name} id=${quote(tag.id)}>`

function wrong({ why, tag, attribute, closing, near }: MarkupFault): string {
  const [part, at] = [named(tag), `at ${quote(near)}`]
  switch (why) {
    case "repeated":
      return `${part} has ${attribute!} twice, ${at}. Keep one.`
    case "entity":
      return attribute === undefined
        ? `${part} holds a bare & ${at}. Write it as &amp;.`
        : `${part} has a bare & in ${attribute}, ${at}. Write it as &amp;.`
    case "attribute":
      return attribute === undefined
        ? `${part} has something that is not an attribute, ${at}.`
        : `${part} has a broken attribute at or after ${attribute}, ${at}. Quote each value once, with a space between attributes.`
    case "mismatched":
      return `</${closing!}> closes a tag that is not open there: ${part} is still open. Close it first.`
    case "extra":
      return `</${closing!}> closes a tag that is not open there: everything is closed already. Take it out.`
    case "unclosed":
      return `${part} is never closed.`
    case "other":
      return `The markup breaks ${at}.`
  }
}

export const faultWords = (fault: MarkupFault | undefined): string => (fault === undefined ? "" : `${wrong(fault)} `)
