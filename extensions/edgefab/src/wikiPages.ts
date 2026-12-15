// Which page of the EDGE wiki covers which part of EDGEfab (no VS Code imports; EDGEfab #13, as REDcode's
// wikiPages.ts). Pages are relative to the wiki's root, https://edgemodders.ai/wiki/; anchors are the wiki's own
// heading ids, so keep those headings' names. `npm run check:wiki` fetches each from the live wiki.

/**
 * Each view's wiki page, by the end of its view id (`edgefab.<view>`); each has a command `edgefab.wiki.<view>` in
 * package.json, shown on that view's title bar. The Project view has no section yet (it isn't released): it opens
 * Add to Project's page until the wiki gains one. Game Assets has none yet either: it opens the Desk's page.
 */
export const WikiPages: Record<string, string> = {
  desk: "edgefab/desk.html",
  project: "edgefab/add-to-project.html",
  library: "edgefab/library.html#the-library-view",
  gameAssets: "edgefab/desk.html",
};

export const WikiHome = "edgefab/index.html";

/** Each editor tab's page, by its view type (a custom editor's or a panel's). */
const ByViewType: Record<string, string> = {
  "edgefab.pictures": "edgefab/pictures.html#the-pictures-tab",
};

/** The wiki page for an editor tab, by its view type (VS Code may prefix a panel's, as `mainThreadWebview-<type>`). */
export function wikiPageForTab(viewType: string | undefined): string {
  const type = viewType?.replace(/^.*?(edgefab\.)/, "$1") ?? "";
  return ByViewType[type] ?? WikiHome;
}
