# A person who may only view a file reads only the pictures the file shows now

`pictureReader` in `apps/api/src/doom/picture-reader.ts` decides which stored pictures an account may read. An owner or editor reads every picture the file holds, so undo, redo and history keep working. A viewer reads a picture only while a layer under the deck paints it: a layer that is not hidden, in no hidden parent, with the paint turned on. A skipped slide counts, because a viewer sees it in the editor. A film's viewer also reads each picture, sound and video that a value of the film names, such as a material or a track. A refused picture answers `missing`, the same as one the file never held. History still names old pictures by hash; the name opens nothing.

`apps/api/src/viewer-pictures.test.ts` holds it for every door that answers picture bytes or sizes: the download address, the media view, the chat view's picture tool, and an agent's trace, named picture and stored model. A new door joins its `doors` list. It also holds that the shown pictures are read once for each change to the file, however many pictures load at once.

A tab a moment behind an edit can ask for a picture the file just dropped. `useAssetUrls` asks again as soon as that picture is painted again, and `tests/browser/viewer-pictures.spec.ts` drives it.
