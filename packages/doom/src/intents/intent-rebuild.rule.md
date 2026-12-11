# A redraw takes a saved layer at a place its template names in an older drawing only when no other pairing found one, and only a layer of the same kind

A template node may carry `was`: a list of places, each a list of layer names from the block root, where the same layer sat in older drawings of its block. Doom reads the names as opaque strings and never stores them: they live in the template a redraw draws, so a layer keeps no trace of them. A block that changes its drawing twice lists every older place it still wants to reach, newest first; nothing walks a chain.

`compileRebuild` in `packages/doom/src/intents/intent-rebuild.ts` tries the places only after every ordinary pairing (key, path, a tree-wide unique name, a label rename) has run, takes the first place that holds a saved layer no pairing kept, follows a label rename inside the place as the ordinary pairing does, and takes it only when it and today's drawing of the place are the same kind as the new layer: the same node type, both text or both without, and the same geometry. A wrong place pairs nothing, and the hand edit on the saved layer is named in `rebuildDrop`, never written onto another kind of layer.

`packages/doom/src/tests/intent-rebuild-was.test.ts` and `packages/taste/src/saved-decks/old-rows-keep-marks.test.ts` fail on each case.
