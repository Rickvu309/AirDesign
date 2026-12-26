import type { Shot } from "../model/index.js"

export function reworded(shot: Shot, word: (chars: string) => string): Shot {
  const cut = (chars: string, letters: number) => [...word(chars)].slice(0, letters).join("").trim()
  const take = <Take extends Pick<Shot, "actors" | "word" | "set">>(each: Take): Take => ({
    ...each,
    word: {
      ...each.word,
      text: cut(each.word.text, 40),
      ...(each.word.line === undefined ? {} : { line: cut(each.word.line, 60) }),
    },
    actors: each.actors.map((actor) => ({
      ...actor,
      clone: { ...actor.clone, word: cut(actor.clone.word, 14) },
    })),
    ...(each.set === undefined
      ? {}
      : {
          set: {
            ...each.set,
            props: Object.fromEntries(
              Object.entries(each.set.props).map(([name, value]) => [
                name,
                typeof value === "string" ? cut(value, 200) : value,
              ]),
            ),
          },
        }),
  })
  return { ...take(shot), ...(shot.takes === undefined ? {} : { takes: shot.takes.map(take) }) }
}
