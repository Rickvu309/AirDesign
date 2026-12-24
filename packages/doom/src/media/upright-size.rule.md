# A camera photo's size is the size a person sees, and every surface turns it once

A JPEG can store its pixels lying down and carry a camera tag that says how to turn them. `mediaSize` answers the turned width and height, and `jpegOrientation` is the one reader of the tag: the first Exif segment counts, and a broken one reads as not turned. A browser turns the photo itself. The PDF passes the stored bytes and turns them with its own matrix. A PowerPoint file gets the photo already upright with no tag, from the server and from a browser.

`media-bytes.test.ts` holds the size and the reader. `apps/api/src/picture/turned-photo.test.ts` paints and exports a photo in all eight orientations and fails when one is turned twice or not at all. `tests/browser/export-pptx.spec.ts` holds the browser's PowerPoint export.
