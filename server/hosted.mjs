import { timingSafeEqual } from "node:crypto";

export const hosted = process.env.ATLAS_HOSTED === "1";
const password = process.env.ATLAS_PASSWORD;
if (hosted && (!password || password.length < 16))
  throw Error("Set ATLAS_PASSWORD to a private password of at least 16 characters.");
if (hosted && process.env.ATLAS_ONLINE !== "1")
  throw Error("Hosted reading requires ATLAS_ONLINE=1.");

// A single trusted household shares the cache and corrections. Only /healthz is public.
export function authorized(req) {
  if (!hosted) return true;
  const expected = Buffer.from("Basic " + Buffer.from("reader:" + password).toString("base64"));
  const given = Buffer.from(req.headers.authorization || "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
