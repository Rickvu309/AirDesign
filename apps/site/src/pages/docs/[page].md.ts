import type { APIRoute, GetStaticPaths } from "astro"
import { docsPages, readableMarkdown } from "../../docs/docs-pages"
import { siteOrigin } from "../../site/site-metadata"

export const getStaticPaths = (() =>
  docsPages.map((page) => ({
    params: { page: page.slug },
    props: { markdown: readableMarkdown(page, siteOrigin) },
  }))) satisfies GetStaticPaths

export const GET: APIRoute = ({ props }) =>
  new Response(String(props.markdown), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  })
