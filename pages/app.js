import { startCatalog } from "./catalog.js";
import { get } from "./ui.js";

await startCatalog({ load: () => get("./catalog.json") });
