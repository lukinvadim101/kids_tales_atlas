// The public web client's application identifier (BloomLibrary2, ParseConnectionConfig.ts).
// No user session or server credentials are needed to check a published edition.
const applicationId = "R6qNTeumQXjJCMutAJYAwPtip1qBulkFyLefkCE5";
const fields = "baseUrl,license,show,internetLimits,inCirculation,draft,rebrand,harvestState,features";
const playerOrigin = "https://bloomlibrary.org";

export async function bloomMetadata(id, signal, request = fetch) {
  if (typeof id !== "string" || !/^[a-zA-Z0-9]{10}$/.test(id)) throw Error("Invalid Bloom ID");
  const response = await request("https://server.bloomlibrary.org/parse/classes/books/" + id + "?keys=" + fields, {
    headers: { "X-Parse-Application-Id": applicationId },
    credentials:"omit", redirect:"error", referrerPolicy:"no-referrer", signal,
  });
  if (!response.ok) throw Error("Bloom unavailable");
  return bloomEdition(id, await response.json());
}

export function bloomEdition(id, row) {
  const visibility = row.show?.readOnline;
  if (!/^[a-zA-Z0-9]{10}$/.test(id) || row.objectId !== id || !row.inCirculation || row.draft !== false || row.rebrand !== false ||
      row.harvestState !== "Done" || row.internetLimits?.viewContentsInAnyWay ||
      !visibility || visibility.exists === false || visibility.user === false ||
      visibility.librarian === false || visibility.harvester !== true) return null;

  // Match Bloom's BookUrlUtils. Keep the upload folder private to this request.
  const prefix = "https://s3.amazonaws.com/BloomLibraryBooks/";
  if (!row.baseUrl?.startsWith(prefix)) throw Error("Invalid Bloom origin");
  const [owner, key, title] = row.baseUrl.slice(prefix.length).split(/%2f/i);
  // Older uploads use a UUID. Newer ones use a millisecond timestamp.
  if (!title || !/^[\w.%+@~-]{1,512}$/.test(owner) || /[\\/%?#:\x00-\x1f]/.test(decodeURIComponent(owner)) ||
      /^\.{1,2}$/.test(decodeURIComponent(owner)) || !/^(?:[\da-f-]{36}|\d{13})$/i.test(key))
    throw Error("Invalid Bloom folder");
  const folder = "https://s3.amazonaws.com/bloomharvest/" + owner + "%2f" + key + "/bloomdigital%2f";
  const interactive = row.features?.some(feature => ["video","activity","quiz","signLanguage","widget","comic","motion"].includes(feature));
  return { folder, license:row.license, interactive };
}

export function supportsAtlas(metadata) {
  return !!metadata && !metadata.interactive && /^(cc0|cc-by(?:-nc)?(?:-sa)?)$/.test(metadata.license);
}

export function playerUrl(folder, page) {
  const url = new URL("/bloom-player/bloomplayer.htm", playerOrigin);
  url.search = new URLSearchParams({
    url:folder + "index.htm", "start-page":page - 1, useOriginalPageSize:true,
    autoplay:"no", paused:true, independent:false, hideFullScreenButton:true, showBackButton:false,
    hideNavButtons:true,
  });
  return url.href;
}

export async function loadBloom(id, signal) {
  // Static hosting has no HTML parser. Load the same verified chapter data
  // from the build, resolving its image filenames only after checking access.
  if (!document.documentElement.hasAttribute("data-bloom-pages")) {
    const metadata = await bloomMetadata(id, signal);
    if (!supportsAtlas(metadata)) return null;
    const response = await fetch("./bloom/" + id + ".json", {signal, redirect:"error"});
    if (!response.ok) throw Error("Missing Bloom pages");
    const data = await response.json();
    if (!data.license.startsWith(metadata.license + "-")) return null;
    for (const page of data.pages) for (const image of page.images) image.src = metadata.folder + image.src;
    return {...data, folder:metadata.folder};
  }
  const response = await fetch("./bloom/" + id + ".json", { signal, redirect:"error" });
  if (response.status === 403) return null;
  if (!response.ok) throw Error("Bloom unavailable");
  return response.json();
}

export function mountPlayer(paper, book, folder, page, signal, ready, failed) {
  const frame = document.createElement("iframe");
  frame.title = book.title + " · Bloom Player";
  frame.referrerPolicy = "no-referrer";
  frame.sandbox = "allow-scripts allow-same-origin";
  frame.src = playerUrl(folder, page);
  const timeout = setTimeout(failed, 30000);
  signal.addEventListener("abort", () => {
    clearTimeout(timeout);
    frame.remove();
  }, {once:true});
  window.addEventListener("message", event => {
    if (event.origin !== playerOrigin || event.source !== frame.contentWindow) return;
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message?.messageType === "reportBookProperties") {
      clearTimeout(timeout);
      ready();
    }
  }, { signal });
  paper.replaceChildren(frame);
  return direction => frame.contentWindow?.postMessage(JSON.stringify({
    messageType:"control", controlAction:direction > 0 ? "navigate-to-next-page" : "navigate-to-previous-page",
  }), playerOrigin);
}
