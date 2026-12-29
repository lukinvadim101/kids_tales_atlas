import { startCatalog } from "./catalog.js";
import { closeViewer, preview } from "./viewer.js";
import { get } from "./ui.js";

await startCatalog({ load: () => get("./catalog.json"), preview, close: closeViewer });
