import { t } from "./catalog-language.js";
// Google's Translate player accepts short passages. Split at whitespace when possible.
export function* googleChunks(text) {
  let rest = text.trim();
  while (rest) {
    let end = Math.min(rest.length, 180);
    if (end < rest.length) {
      const space = rest.slice(0, end).search(/\s+\S*$/u);
      if (space > 0) end = space;
      else if (/[\uD800-\uDBFF]/.test(rest[end - 1])) end--;
    }
    yield rest.slice(0, end);
    rest = rest.slice(end).trimStart();
  }
}

export function googleAudioUrl(text, language) {
  const url = new URL("https://translate.google.com/translate_tts");
  url.search = new URLSearchParams({ ie: "UTF-8", client: "tw-ob", tl: language, q: text });
  return url.href;
}

export const googleVoice = { name: "Google Translate · online", voiceURI: "google-translate" };

export class GooglePlayer {
  constructor(makeAudio = () => new Audio()) {
    this.makeAudio = makeAudio;
  }
  play(passages, { language, speed = 1, volume = 1, onStart, onEnd, onError }) {
    this.stop();
    const audio = this.audio = this.makeAudio();
    let chunks, index;
    const fail = () => {
      if (audio !== this.audio) return;
      this.stop();
      onError(t("Не удалось загрузить озвучивание. Проверьте подключение и попробуйте ещё раз."));
    };
    const next = () => {
      if (audio !== this.audio) return;
      let chunk = chunks?.next();
      while (!chunk || chunk.done) {
        const passage = passages.next();
        if (passage.done) { this.stop(); onEnd(); return; }
        index = passage.value.index;
        chunks = googleChunks(passage.value.text);
        chunk = chunks.next();
      }
      audio.src = "/api/audio/passage?" + new URLSearchParams({ q: chunk.value, tl: language });
      audio.playbackRate = speed;
      this.resume();
    };
    audio.volume = volume;
    audio.onplaying = () => { if (audio === this.audio) onStart(index); };
    audio.onerror = fail;
    audio.onended = next;
    next();
  }
  pause() { this.audio?.pause(); }
  resume() {
    const audio = this.audio;
    audio?.play().catch(error => {
      if (audio === this.audio && error.name !== "AbortError") audio.onerror?.();
    });
  }
  stop() {
    const audio = this.audio;
    this.audio = null;
    if (!audio) return;
    audio.onerror = audio.onended = audio.onplaying = null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
}
