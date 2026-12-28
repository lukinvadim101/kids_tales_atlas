import { speechChunks } from "./book-pages.js";

const PUBLIC_DOMAIN = "Public domain in the USA";
export function narrationRights(work, version) {
  if (work.access_mode === "external" || work.source_id === "icdl" || work.audio_generation_allowed === false || work.audio_permitted === false) return null;
  if (!version?.content || version.license !== PUBLIC_DOMAIN) return null;
  return work.rights.find(r => r.edition_id === version.edition_id && r.jurisdiction === "US"
    && r.license === version.license && r.evidence_url) || null;
}

// Providers supply mono PCM Int16 chunks at a consistent sample rate. Keep provider
// credentials and any third-party network requests in the provider's server adapter.
export class AudioStoryService {
  constructor(provider = null) { this.provider = provider; }
  prepare(work, version, pages, settings) {
    const rights = narrationRights(work, version);
    if (!rights) throw Error("This edition has no clearance for audio preparation.");
    const covers = work.media.filter(m => m.license === PUBLIC_DOMAIN && m.url && m.source_url);
    return {
      schema: "kids-tales-atlas/audio-tale/1", workId: work.id, versionId: version.id,
      title: work.title, edition: version.title, author: work.author, translator: version.translator || null,
      language: version.language, source: version.source_url, license: rights.license,
      jurisdiction: rights.jurisdiction, rightsEvidence: rights.evidence_url, settings,
      artwork: covers.map(m => ({ title: m.title, url: m.url, creator: m.creator, license: m.license, source: m.source_url })),
      chunks: pages.sentences.flatMap(s => speechChunks(s, 1200).map(c => ({
        page: s.page + 1, sentence: s.id, offset: s.start + c.start, text: c.text
      })))
    };
  }
  async render(work, version, pages, settings, { signal, onProgress = () => {} } = {}) {
    const plan = this.prepare(work, version, pages, settings);
    if (!this.provider) throw Error("Connect a synthesis provider to export a recording.");
    let sampleRate;
    const parts = [];
    for (const [i, chunk] of plan.chunks.entries()) {
      signal?.throwIfAborted();
      const part = await this.provider.synthesize(chunk.text, { ...settings, language: version.language, signal });
      if (!(part.samples instanceof Int16Array) || part.samples.length === 0 || !Number.isInteger(part.sampleRate)
          || part.sampleRate < 8000 || part.sampleRate > 192000 || (sampleRate && sampleRate !== part.sampleRate)) {
        throw Error("Provider returned incompatible mono PCM audio.");
      }
      sampleRate = part.sampleRate;
      parts.push(part.samples);
      onProgress((i + 1) / plan.chunks.length);
    }
    signal?.throwIfAborted();
    return { audio: stitchWav(parts, sampleRate, plan), metadata: plan };
  }
}

function ascii(text) { return Uint8Array.from(text, c => c.charCodeAt(0)); }
function number(value, size) {
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  if (size === 2) view.setUint16(0, value, true);
  else view.setUint32(0, value, true);
  return bytes;
}
function infoField(tag, value) {
  const content = new TextEncoder().encode((value || "") + "\0");
  return [ascii(tag), number(content.length, 4), content, new Uint8Array(content.length % 2)];
}
export function stitchWav(parts, sampleRate, metadata) {
  const samples = parts.reduce((n, p) => n + p.length, 0);
  const info = [ascii("INFO"), ...infoField("INAM", metadata.title), ...infoField("IART", metadata.author),
    ...infoField("ICMT", metadata.source + " · " + metadata.license)];
  const infoSize = info.reduce((n, p) => n + p.byteLength, 0);
  const dataSize = 2 * samples, size = 36 + dataSize + 8 + infoSize;
  if (!samples || size > 0xffffffff) throw Error("Recording exceeds WAV format limits or has no samples.");
  const pcm = parts.map(part => {
    const bytes = new Uint8Array(part.length * 2), view = new DataView(bytes.buffer);
    part.forEach((s, i) => view.setInt16(2 * i, s, true));
    return bytes;
  });
  return new Blob([ascii("RIFF"), number(size, 4), ascii("WAVEfmt "), number(16, 4), number(1, 2), number(1, 2),
    number(sampleRate, 4), number(sampleRate * 2, 4), number(2, 2), number(16, 2), ascii("LIST"), number(infoSize, 4),
    ...info, ascii("data"), number(dataSize, 4), ...pcm], { type: "audio/wav" });
}

export class GoogleRecordingProvider {
  async voices(language, signal) {
    const response = await fetch("/api/audio/voices?" + new URLSearchParams({ language }), { signal });
    if (!response.ok) return [];
    const result = await response.json();
    return Array.isArray(result.voices) ? result.voices : [];
  }
  async export(work, version, voice, speed, signal) {
    if (!narrationRights(work, version)) throw Error("This edition has no clearance for a recording.");
    const response = await fetch("/api/audio/render", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: work.id, versionId: version.id, voice, rate: speed }), signal
    });
    if (!response.ok) {
      let message = "Recording could not be prepared.";
      try { message = (await response.json()).error || message; } catch {}
      throw Error(message);
    }
    const blob = await response.blob();
    if (!blob.type.startsWith("audio/") || !blob.size) throw Error("Recording provider returned no audio.");
    return blob;
  }
}
