# Export a PowerPoint file

After: export-pdf

`tests/browser/export-pptx.spec.ts` drives Export as PowerPoint and opens the downloaded file; `apps/web/src/export/pptx-package.test.ts` checks the package parts.

## Gotchas

- The download waits for every picture: serve originals with `serveOriginals` before the export, or it fails after the paint wait.
- Register a `page.route` for the export report after `openEditor`, whose forwarding route would otherwise answer first.
- Judge the file with Microsoft's Open XML validator (`DocumentFormat.OpenXml`) and a LibreOffice render; nobody hand-checks desktop PowerPoint.
