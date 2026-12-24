import * as doom from "@airdesign/doom"

const drawnByFigure = (fold: doom.Doom, id: doom.NodeId): boolean => {
  if (doom.propOf(fold.nodes.get(id), "name") !== "Model") return false
  for (let at = doom.parentOf(fold.nodes.get(id))?.id; at !== undefined; at = doom.parentOf(fold.nodes.get(at))?.id)
    if (doom.propOf(fold.nodes.get(at), "origin")?.block === "figure") return true
  return false
}

export const placedPictures = (fold: doom.Doom): ReturnType<typeof doom.deckPictures> =>
  doom.deckPictures(fold, (id) => drawnByFigure(fold, id))
