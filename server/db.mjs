import lockfile from "proper-lockfile";
import { PGlite } from "@electric-sql/pglite";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
export const root = fileURLToPath(new URL("../", import.meta.url));
export async function openDatabase(
  directory = path.join(root, ".local/catalog"),
) {
  await mkdir(directory, { recursive: true });
  const release = await lockfile.lock(directory).catch((error) => {
    if (error.code === "ELOCKED")
      throw Error(
        "The catalog is in use. Stop the running server or importer before opening it again.",
      );
    throw error;
  });
  const db = new PGlite(directory);
  const shutdown = db.close.bind(db);
  db.close = async () => {
    try {
      await shutdown();
    } finally {
      await release();
    }
  };
  try {
    await db.exec(
      "CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied timestamptz DEFAULT now())",
    );
    const folder = path.join(root, "db/migrations");
    for (const name of (await readdir(folder)).sort()) {
      const { rows } = await db.query(
        "SELECT 1 FROM migrations WHERE name=$1",
        [name],
      );
      if (!rows.length)
        await db.transaction(async (tx) => {
          await tx.exec(await readFile(path.join(folder, name), "utf8"));
          await tx.query("INSERT INTO migrations(name) VALUES ($1)", [name]);
        });
    }
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
}
export const readData = async (name) =>
  JSON.parse(await readFile(path.join(root, "data", name + ".json"), "utf8"));
