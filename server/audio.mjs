import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, open, stat, rm } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import os from "node:os";
import path from "node:path";
const run = promisify(execFile);
let rendering = false;
import { googleAudioUrl, googleChunks, googleVoice } from "../public/js/google-speech.js";
function reply(res, status, value) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(value));
}
export async function handleAudio(req, res, name, url, catalog) {
  if (name === "/api/audio/passage" && req.method === "GET") {
    const text = url.searchParams.get("q"), language = url.searchParams.get("tl");
    if (!text?.trim() || text.length > 180 || !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(language || ""))
      return reply(res, 400, { error: "Invalid audio passage or language." });
    if (req.headers["sec-fetch-site"] === "cross-site")
      return reply(res, 403, { error: "Open the local reader to listen." });
    const controller = new AbortController();
    res.on("close", () => controller.abort());
    try {
      const response = await fetch(googleAudioUrl(text, language), {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
      });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/"))
        return reply(res, 502, { error: "Google did not return audio for this passage." });
      const mp3 = Buffer.from(await response.arrayBuffer());
      res.writeHead(200, { "Content-Type": "audio/mpeg", "Content-Length": mp3.length,
        "Cache-Control": "private, max-age=3600" });
      res.end(mp3);
    } catch {
      if (!res.destroyed) reply(res, 502, { error: "Could not fetch audio from Google." });
    }
    return;
  }
  if (name === "/api/audio/voices" && req.method === "GET") {
    const language = url.searchParams
      .get("language")
      ?.toLowerCase()
      .split("-")[0];
    return reply(res, 200, {
      provider: "Google Translate",
      voices: [{ name: googleVoice.name, language: language || "auto" }],
    });
  }
  if (name !== "/api/audio/render")
    return reply(res, 404, { error: "Unknown audio resource" });
  if (req.method !== "POST")
    return reply(res, 405, { error: "Use POST to render a recording." });
  if (
    !req.headers["content-type"]?.startsWith("application/json") ||
    (req.headers.origin && req.headers.origin !== "http://" + req.headers.host)
  )
    return reply(res, 403, {
      error: "Submit export requests from the local reader.",
    });
  let raw = "",
    body;
  for await (const part of req) {
    raw += part;
    if (raw.length > 8192)
      return reply(res, 413, { error: "Request is too large." });
  }
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(res, 400, { error: "Malformed export options." });
  }
  if (typeof body?.workId !== "string")
    return reply(res, 400, { error: "Choose a local work." });
  const work = await catalog.detail(body.workId);
  const version = work?.texts.find((v) => v.id === body.versionId);
  const cleared =
    version?.content &&
    work.source_id === "pg" &&
    work.audio_generation_allowed !== false &&
    work.rights.some(
      (r) =>
        r.edition_id === version.edition_id &&
        r.jurisdiction === "US" &&
        r.license === "Public domain in the USA" &&
        r.evidence_url,
    );
  if (!cleared)
    return reply(res, 403, {
      error: "This edition has no local audio clearance.",
    });
  const rate = Number(body.rate ?? 1);
  if (body.voice !== googleVoice.name || !(rate >= 0.5 && rate <= 2))
    return reply(res, 400, {
      error: "Choose a supported voice and playback speed.",
    });
  if (rendering)
    return reply(res, 409, {
      error: "Another export is running. Please retry after it finishes.",
    });
  rendering = true;
  const ctrl = new AbortController();
  res.on("close", () => ctrl.abort());
  let folder;
  try {
    folder = await mkdtemp(path.join(os.tmpdir(), "story-audio-"));
    const input = path.join(folder, "story.mp3"), output = path.join(folder, "story.wav");
    const mp3 = await open(input, "w");
    try {
      for (const text of googleChunks(version.content)) {
        const response = await fetch(googleAudioUrl(text, version.language), {
          signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(30000)])
        });
        if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/"))
          throw Error("Google audio unavailable.");
        await mp3.writeFile(Buffer.from(await response.arrayBuffer()));
      }
    } finally { await mp3.close(); }
    await run("ffmpeg", ["-loglevel", "error", "-i", input, "-af", "atempo=" + rate,
      "-ac", "1", "-c:a", "pcm_s16le", output], { signal: ctrl.signal, timeout: 900000 });
    const { size } = await stat(output);
    if (size <= 4096) throw Error("Voice produced no samples.");
    res.writeHead(200, {
      "content-type": "audio/wav",
      "content-length": size,
      "content-disposition": 'attachment; filename="story.wav"',
    });
    await pipeline(createReadStream(output), res);
  } catch (error) {
    if (!res.destroyed && !res.headersSent)
      reply(res, 503, {
        error:
          "Google audio export failed. Check the network connection and ffmpeg installation.",
      });
  } finally {
    rendering = false;
    if (folder) await rm(folder, { recursive: true, force: true });
  }
}
