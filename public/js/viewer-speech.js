import { t } from "./catalog-language.js";
import { readStored, storageKey } from "./storage.js";

// Some systems list sound effects alongside narrators.
const effects = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;
const narrators = /^(Samantha|Daniel|Karen|Moira|Milena|Paulina|Mónica|Monica|Microsoft (Zira|David|Helena|Sabina|Irina))\b/i;

export function rankedVoices(voices, language, locales = []) {
  const base = lang => lang.split(/[-_]/)[0].toLowerCase();
  const region = locales.find(tag => base(tag) === base(language));
  function score(v) {
    return (v.localService ? 100 : 0) +
      (/\b(enhanced|premium|natural|neural)\b/i.test(v.name) ? 20 : 0) +
      (narrators.test(v.name) ? 10 : 0) + (v.default ? 5 : 0) + (v.lang === region ? 2 : 0);
  }
  return voices.filter(v => base(v.lang) === base(language) && !effects.test(v.name))
    .sort((a, b) => score(b) - score(a));
}

// Let the voice handle punctuation inside sentences. Add breathing room at paragraph ends.
export function passages(text, language) {
  const parts = [];
  const sentences = Intl.Segmenter && new Intl.Segmenter(language, { granularity:"sentence" });
  for (const paragraph of text.trim().split(/\n\s*\n/)) {
    const prose = paragraph.replace(/\s+/gu, " ").trim();
    if (!prose) continue;
    const lines = sentences ? sentences.segment(prose) : [{ segment:prose }];
    for (const { segment } of lines) {
      let rest = segment.trim();
      while (rest.length > 180) {
        const head = rest.slice(0, 180);
        const clause = Math.max(...[", ", "; ", ": ", " — ", "、", "，"].map(mark => head.lastIndexOf(mark)));
        const space = head.lastIndexOf(" ");
        let end = clause >= 65 ? clause + 1 : space > 0 ? space : head.length;
        if (/[\uD800-\uDBFF]/.test(rest[end - 1])) end--;
        parts.push({ text:rest.slice(0, end).trim(), pause:60 });
        rest = rest.slice(end).trim();
      }
      if (rest) parts.push({ text:rest, pause:150 });
    }
    parts.at(-1).pause = 420;
  }
  return parts;
}

export function reader(button, status) {
  const synth = window.speechSynthesis;
  const toggle = document.querySelector(".speech-toggle");
  const options = document.querySelector("#speech-options");
  const picker = document.querySelector("#speech-voice");
  const rate = document.querySelector("#speech-rate");
  let language, voices = [], active, timer, parts = [], index = 0;

  function save(key, value) {
    try { localStorage.setItem(storageKey(key), JSON.stringify(value)); } catch { /* Use this session. */ }
  }
  const storedRate = readStored("speech.rate");
  if ([...rate.options].some(o => o.value === storedRate)) rate.value = storedRate;

  toggle.onclick = () => {
    options.hidden = !options.hidden;
    toggle.setAttribute("aria-expanded", String(!options.hidden));
    if (!options.hidden) options.scrollIntoView({block:"nearest"});
  };

  const id = v => v.voiceURI || v.name + "|" + v.lang;
  function refresh() {
    if (!language || !synth) return;
    const choice = picker.value || readStored("speech.voice." + language);
    voices = rankedVoices(synth.getVoices(), language, navigator.languages);
    const automatic = (voices[0] ? voices[0].name + " · " : "") + t("Автоматически");
    picker.replaceChildren(new Option(automatic, ""),
      ...voices.map(v => new Option(v.name + " · " + v.lang, id(v))));
    if (voices.some(v => id(v) === choice)) picker.value = choice;
    picker.disabled = voices.length < 2;
  }
  synth?.addEventListener?.("voiceschanged", refresh);
  function setLanguage(next) {
    if (language === next) return;
    stop();
    language = next;
    picker.value = "";
    refresh();
  }

  function label() {
    button.textContent = active ? t("Остановить") : t("Читать вслух");
    button.setAttribute("aria-pressed", String(!!active));
  }

  function stop() {
    clearTimeout(timer);
    if (!active) return;
    active = null;
    synth.cancel();
    label();
  }

  function unavailable() {
    active = null;
    label();
    status.textContent = t("Голос для этого языка недоступен на устройстве.");
  }

  function speak() {
    const part = parts[index];
    if (!part) { active = null; label(); return; }
    const voice = voices.find(v => id(v) === picker.value) || voices[0];
    const speech = active = new SpeechSynthesisUtterance(part.text);
    speech.lang = voice?.lang || language;
    if (voice) speech.voice = voice;
    speech.rate = Number(rate.value);
    speech.volume = 0.85;
    speech.onend = () => {
      if (speech !== active) return;
      index++;
      if (index === parts.length) { active = null; label(); return; }
      timer = setTimeout(speak, part.pause);
    };
    speech.onerror = () => { if (speech === active) unavailable(); };
    label();
    try { synth.speak(speech); } catch { unavailable(); }
  }

  function play(text) {
    if (active) return stop();
    status.textContent = "";
    if (!synth || !window.SpeechSynthesisUtterance) return unavailable();
    if (!voices.length) refresh();
    parts = passages(text, language);
    index = 0;
    speak();
  }

  picker.onchange = rate.onchange = event => {
    const key = event.target === rate ? "speech.rate" : "speech.voice." + language;
    save(key, event.target.value);
    if (active) { stop(); speak(); }
  };
  label();
  return { play, stop, setLanguage };
}
