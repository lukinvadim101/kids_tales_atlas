import { t } from "./catalog-language.js";
import { countryName, term } from "./catalog-terms.js";
import { openReadingRoom } from "./reading-room.js";
import { $, esc, icon, lang, link } from "./ui.js";
import { paginate } from "./book-pages.js";
import { GoogleSpeechService } from "./speech.js";
import { AudioStoryService, GoogleRecordingProvider, narrationRights } from "./audio-tale.js";

let dispose;
export function closeReader() { dispose?.(); dispose = null; }

const e = esc;
function originalUrl(value) {
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.href : null; }
  catch { return null; }
}
const sourceLink = (url, label) => originalUrl(url) ? link(originalUrl(url), label) : e(label);
function languageName(value) { try { return lang(value); } catch { return value || "Unknown"; } }
function dateLabel(work) { return work.source_date || work.version_year || (work.era === "Undated" ? "Date unknown" : work.era || "Date unknown"); }
function options(element, choices, selected) {
  element.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
  if (choices.some(c => c[0] === selected)) element.value = selected;
}
function figure(media) {
  return '<figure class="folio-plate"><img loading="lazy" src="' + e(media.url) + '" alt="' + e(media.title)
    + '"><figcaption><strong>' + e(media.title) + '</strong> ' + e(media.attribution || media.creator) + ' · '
    + e(media.license) + ' · ' + sourceLink(media.source_url, "Original image") + '</figcaption></figure>';
}
function details(work, showRights = true) {
  const card = work.book_card || {};
  const fields = new Map();
  function add(label, html) {
    if (!html) return;
    if (!fields.has(label)) fields.set(label, new Set());
    fields.get(label).add(html);
  }
  function text(label, value) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item == null || !String(item).trim()) continue;
      const parts = String(item).split(":::").map(value => value.trim());
      if (label === "Published in") { add(label, e(parts.map(countryName).join(" · "))); continue; }
      add(label, e((["Genre", "Type", "Shape", "Format", "Character", "Reality"].includes(label) ? parts.map(term) : parts).join(" · ")));
    }
  }
  text("Title", card.Title || work.title);
  text("Original title", work.original_title);
  text("Alternative title", work.alternative_titles);
  for (const person of work.contributors || []) {
    for (const role of person.roles?.length ? person.roles : ["Contributor"]) text(role, person.name);
  }
  if (!fields.has("Author")) text("Author", work.author);
  text("Abstract", work.abstract || card.Abstract);
  if (work.summary !== work.abstract) text("Summary", work.summary);
  for (const [label, value] of Object.entries(card)) {
    if (label === "Language" && work.languages?.length) continue;
    if (!["Title", "Abstract", "contributors"].includes(label)) text(label, value);
  }
  text("Book ID", work.source_identifier || work.id);
  text("Pages", work.scan_page_count);
  if (!card.Language || work.languages?.length) text("Language", work.languages?.length ? work.languages.map(languageName) : work.source_language_labels);
  if (work.original_language) text("Original language", languageName(work.original_language));
  if (!card.Type) text("Type", work.work_type);
  if (!card.Published) text("Published", work.source_date || work.version_year);
  text("Narrative setting", work.setting_era);
  for (const place of work.places || []) text(place.role || "Place", [countryName(place.name), term(countryName(place.region))].filter(Boolean).join(" · "));
  for (const [key, values] of Object.entries(work.facets || {})) {
    if (key !== "color") text(key[0].toUpperCase()+key.slice(1), values);
  }
  for (const edition of work.editions || []) {
    text("Publisher", edition.publisher);
    text("Published", edition.publication_year);
    text("ISBN", edition.isbn);
    if (edition.source_url !== work.source_url || edition.title !== (card.Title || work.title)) {
      add("Edition", sourceLink(edition.source_url, edition.title));
    }
  }
  add("Source", sourceLink(work.source_url, work.source_name || t("Запись каталога")));
  add("Original book", sourceLink(work.original_url || work.source_url, t("Открыть оригинал")));
  if (work.year_evidence) add("Date evidence", sourceLink(work.year_evidence, term("Date evidence")));
  for (const ref of work.references || []) {
    add("Further references", [sourceLink(ref.url, ref.title), e(ref.source_name), e(ref.note)].filter(Boolean).join(" · "));
  }
  for (const related of work.related || []) {
    add("Related works", e(related.relationship_type) + ' · <a href="#story/' + encodeURIComponent(related.id) + '">' +
      e(related.title) + '</a> · ' + sourceLink(related.evidence_url, term("Evidence")));
  }
  if (showRights) {
    text("Rights", work.rights_notice);
    for (const r of work.rights || []) add("Rights", sourceLink(r.evidence_url, r.license || r.rights_status)
      + (r.verification_date ? ' · checked ' + e(String(r.verification_date).slice(0,10)) : ''));
  }
  return '<table class="book-metadata"><caption>' + t("О книге") + '</caption><tbody>' +
    [...fields].map(([label, values]) => '<tr><th scope="row">' + e(term(label).replace(/^[a-z]/, letter => letter.toUpperCase())) + '</th><td>' +
      [...values].map(value => '<div dir="auto">' + value + '</div>').join("") + '</td></tr>').join("") +
    '</tbody></table>';
}
function download(blob, filename) {
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function savedSettings(key) {
  try { return JSON.parse(localStorage.getItem(key) ?? localStorage.getItem(key.replace("kids-tales-echo.", "world-story-atlas."))) || {}; } catch { return {}; }
}

export function showScanReader(work, dismiss, initialPage) {
  closeReader();
  dispose = openReadingRoom(work, dismiss, details(work, false), initialPage);
}

export function showReader(work, back = "#explore", { audioProvider = null } = {}) {
  closeReader();
  const host = $("#reader"), find = selector => host.querySelector(selector);
  const backName = back === "#explore" ? "globe" : "library";
  host.innerHTML = '<div class="book-shell"><a class="back" href="' + e(back) + '">' + icon("back") + 'Back to ' + backName + '</a>'
    + '<header class="book-hero"><p class="book-imprint">' + icon("books") + ' Storybook · ' + e(work.genre || "Literature") + '</p><h1 dir="auto">'
    + e(work.title) + '</h1><p class="book-byline">' + e(work.author || "Attribution unavailable") + '</p><p class="book-location">'
    + [work.places.map(p => p.name).join(" · "), dateLabel(work)].filter(Boolean).map(e).join(" · ") + '</p></header><div id="book-content"></div></div>';
  const content = find("#book-content"), external = work.access_mode === "external" || work.source_id === "icdl";
  const versions = (work.texts || []).filter(v => v.content?.trim());
  if (external || !versions.length) {
    const library = work.source_name || "International Children’s Digital Library", href = originalUrl(work.original_url || work.source_url);
    content.innerHTML = '<section class="external-reading"><div>' + icon("books") + '<span>' + e(library) + '</span></div>'
      + '<h2>Read at the original library</h2><p>' + (external
        ? 'This catalog record links to the library’s book viewer. Pages, illustrations and reading access are provided there.'
        : 'The local collection has no readable text for this edition.') + '</p>'
      + (href ? '<a class="book-primary" href="' + e(href) + '" target="_blank" rel="noreferrer">Open Original Book</a>' : '')
      + '</section>' + details(work);
    return;
  }

  const speech = new GoogleSpeechService(), audio = new AudioStoryService(audioProvider);
  const savedKey = 'kids-tales-echo.audio-tale.' + work.id, saved = savedSettings(savedKey);
  const books = new Map();
  let version = versions.find(v => v.id === saved.versionId) || versions[0], pageIndex = 0, panel = "read";
  const recorder = new GoogleRecordingProvider();
  let highlighted = null, activeParagraph = null, previewing = false, exportTask = null, voiceRequest = null;
  dispose = () => { speech.stop(); voiceRequest?.abort(); exportTask?.abort(); };
  const illustrations = work.media.filter(m => m.media_type === "Illustration" && m.url?.startsWith('/assets/') && m.license && m.source_url);
  function book(v) {
    if (!books.has(v.id)) books.set(v.id, paginate(v.content, {
      language: v.language, age: work.age_suitability, illustrated: !!illustrations.length, manualBreaks: v.manual_breaks || []
    }));
    return books.get(v.id);
  }
  content.innerHTML = '<div class="book-switch" aria-label="Storybook sections"><button data-panel="read">Read</button><button data-panel="audio">Audio Tale</button><button data-panel="info">Book details</button></div>'
    + '<div id="book-editions" class="book-editions"><label>Language<select id="readlang"></select></label>'
    + '<label>Edition or translation<select id="readversion"></select></label><div class="edition-credit" id="book-credit"></div></div>'
    + '<section id="book-read"><div class="page-topline"><div class="page-actions"><button id="play" class="book-primary">Read along</button>'
    + '<button id="pause">Pause</button><button id="stop">Stop</button></div><details class="read-voice"><summary>Voice &amp; speed</summary>'
    + '<div class="voice-settings"><label>Voice<select id="voice"></select></label><label>Speed<select id="speed"></select></label></div></details></div>'
    + '<div class="read-meter"><progress id="progress" max="1" value="0" aria-label="Narration progress"></progress><small id="speechstatus" role="status"></small></div>'
    + '<div class="page-spread" id="book-spread"><div id="page-art"></div><section class="book-leaf"><div class="running-head">'
    + '<span id="running-language"></span><span id="folio-top"></span></div><div id="readbody" class="book-prose"></div></section></div>'
    + '<nav class="page-turns" aria-label="Book pages"><button id="page-prev">Previous page</button><label>Page <input id="page-jump" type="number" min="1" inputmode="numeric">'
    + ' of <span id="page-count"></span></label><button id="page-next">Next page</button></nav><div id="compare"></div></section>'
    + '<section id="book-audio" class="audio-studio" hidden><header><h2>Prepare an Audio Tale</h2><p>Choose a voice for this edition. Preview it on this device and save your narration settings.</p></header>'
    + '<div class="studio-controls"><label>Voice<select id="studio-voice"></select></label><label>Speed<select id="studio-speed"></select></label></div>'
    + '<div class="page-actions"><button class="book-primary" id="voice-preview">Preview voice</button><button id="full-preview">Preview full text</button>'
    + '<button id="studio-pause">Pause</button><button id="studio-stop">Stop</button></div><p id="studio-status" role="status"></p><progress id="studio-progress" aria-label="Audio preview progress" max="1" value="0"></progress>'
    + '<div class="studio-save"><button id="save-tale">Save settings</button><button id="get-plan">Download narration plan</button>'
    + '</div><div class="recording-export" id="recording-export" hidden><label>Recording voice<select id="export-voice"></select></label>'
    + '<div class="page-actions"><button id="get-recording">Export WAV</button><button id="cancel-export" hidden>Cancel export</button></div>' + '</div><small id="save-status" role="status"></small>'
    + '<p class="studio-note">' + (audio.provider ? 'The connected synthesis provider creates the WAV recording.' :
      'Google Translate reads each passage online and provides the audio for WAV export.') + '</p></section>'
    + '<section id="book-info" hidden>' + details(work) + '<h2>Illustrations &amp; media</h2>' + (illustrations.length
      ? '<div class="plate-gallery">' + illustrations.map(figure).join('') + '</div>' : '<p>No illustrations are cataloged for this text.</p>') + '</section>';

  const language = find("#readlang"), edition = find("#readversion"), voice = find("#voice"), speed = find("#speed");
  const studioVoice = find("#studio-voice"), studioSpeed = find("#studio-speed");
  const speeds = ["0.75", "1", "1.25", "1.5", "2"].map(s => [s, s + "×"]);
  options(speed, speeds, String(saved.speed || 1)); options(studioSpeed, speeds, speed.value);
  options(language, [...new Set(versions.map(v => v.language))].map(l => [l, languageName(l)]), version.language);

  function clearHighlight() {
    if (highlighted) {
      const mark = highlighted.querySelector("mark");
      if (mark) { mark.replaceWith(document.createTextNode(mark.textContent)); highlighted.normalize(); }
      highlighted.classList.remove("speaking-sentence");
    }
    activeParagraph?.classList.remove("speaking-paragraph");
    highlighted = activeParagraph = null;
  }
  function stateControls() {
    const ok = !!narrationRights(work, version), hasVoice = ok && !!voice.value;
    const playing = speech.state === "playing", paused = speech.state === "paused";
    find("#play").disabled = !hasVoice || playing;
    find("#play").textContent = paused ? "Resume" : "Read along";
    find("#pause").disabled = !playing; find("#stop").disabled = !playing && !paused;
    find("#voice-preview").disabled = !hasVoice;
    find("#full-preview").disabled = !hasVoice;
    find("#studio-pause").disabled = !playing && !paused;
    find("#studio-pause").textContent = paused ? "Resume" : "Pause";
    find("#studio-stop").disabled = !playing && !paused;
    find("#save-tale").disabled = !ok; find("#get-plan").disabled = !ok;
    find("#get-recording").disabled = !ok || !!exportTask || (!audio.provider && !find("#export-voice").value);
    find("#cancel-export").hidden = !exportTask;
  }
  function standby() {
    const notice = !narrationRights(work, version) ? "Audio clearance is unavailable for this edition."
      : voice.value ? "Google Translate · online · " + languageName(version.language)
        : "No " + languageName(version.language) + " voice is available on this device.";
    find("#speechstatus").textContent = notice; find("#studio-status").textContent = notice;
    stateControls();
  }
  function stop() {
    speech.stop(); clearHighlight();
    find("#progress").value = find("#studio-progress").value = 0;
    standby();
  }
  function refreshVoices() {
    const voices = speech.voices(version.language), list = voices.map(v => [v.voiceURI, v.name]);
    const selected = voice.value || (version.id === saved.versionId ? saved.voiceURI : "");
    if (!list.length) list.push(["", "No online voice available"]);
    options(voice, list, selected); options(studioVoice, list, voice.value);
    voice.disabled = studioVoice.disabled = !voices.length;
    find("#readbody").querySelectorAll("[data-sentence]").forEach(span => {
      if (voice.value && narrationRights(work, version)) {
        span.tabIndex = 0; span.setAttribute("role", "button"); span.title = "Read from this passage";
      } else { span.removeAttribute("role"); span.removeAttribute("tabindex"); span.removeAttribute("title"); }
    });
    if (speech.state === "stopped") standby(); else stateControls();
  }
  function drawPage(index, manual = false) {
    const b = book(version), page = b.pages[index];
    if (!page) return;
    if (manual) stop(); else clearHighlight();
    pageIndex = index;
    const body = find("#readbody"); body.lang = version.language; body.dir = "auto"; body.replaceChildren();
    let p, last = -1;
    for (const s of page.sentences) {
      if (s.paragraph !== last) {
        p = document.createElement("p"); body.append(p); last = s.paragraph;
      }
      const span = document.createElement("span");
      span.dataset.sentence = s.id; span.textContent = s.text;
      if (voice.value && narrationRights(work, version)) {
        span.tabIndex = 0; span.setAttribute("role", "button"); span.title = "Read from this passage";
      }
      p.append(span);
    }
    const plates = illustrations.filter((m, i) => (m.page_number ? m.page_number - 1 : Math.floor(i * b.pages.length / illustrations.length)) === index);
    find("#page-art").innerHTML = plates.map(figure).join("");
    find("#book-spread").classList.toggle("with-plate", plates.length > 0);
    find("#folio-top").textContent = (index + 1) + " / " + b.pages.length;
    find("#running-language").textContent = version.title;
    find("#page-count").textContent = b.pages.length;
    const jump = find("#page-jump"); jump.max = b.pages.length; jump.value = index + 1;
    find("#page-prev").disabled = index === 0; find("#page-next").disabled = index + 1 === b.pages.length;
    if (manual) find("#book-spread").scrollIntoView({ block: "start" });
  }
  function highlight(event) {
    const s = event.sentence;
    if (!s || panel !== "read") return;
    if (pageIndex !== s.page) drawPage(s.page);
    clearHighlight();
    highlighted = find('[data-sentence="' + s.id + '"]');
    if (!highlighted) return;
    activeParagraph = highlighted.closest("p");
    if (event.mode === "paragraph") activeParagraph.classList.add("speaking-paragraph");
    else highlighted.classList.add("speaking-sentence");
    if (event.word) {
      const [begin, end] = event.word, mark = document.createElement("mark");
      mark.textContent = s.text.slice(begin, end);
      highlighted.replaceChildren(s.text.slice(0, begin), mark, s.text.slice(end));
    }
    const active = highlighted.querySelector("mark") || highlighted;
    const rect = active.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > innerHeight - 48) active.scrollIntoView({ block: "center" });
  }
  function narrate(start, sample = false) {
    const selected = speech.voices(version.language).find(v => v.voiceURI === voice.value);
    if (!narrationRights(work, version) || !selected) return;
    stop();
    const b = book(version); previewing = sample;
    if (sample) start = b.sentences.slice(0, 15).find(s => s.words.length >= 7 && s.words.length <= 40)?.id ?? start;
    speech.play(b, {
      language: version.language, voice: selected, speed: Number(speed.value), start,
      end: sample ? Math.min(start + 1, b.sentences.length) : b.sentences.length
    }, event => {
      if (event.state === "stopped") clearHighlight(); else highlight(event);
      const precision = { word: "Word", sentence: "Sentence", paragraph: "Paragraph" }[event.mode];
      const status = event.status === "Reading" ? precision + " highlighting · page " + (event.sentence.page + 1) : event.status;
      const sr = find("#speechstatus"), ar = find("#studio-status");
      if (sr.textContent !== status) sr.textContent = status;
      const studioText = event.status === "Reading" ? (previewing ? "Voice sample" : "Live preview") + " · page " + (event.sentence.page + 1) : event.status;
      if (ar.textContent !== studioText) ar.textContent = studioText;
      find("#progress").value = event.progress;
      find("#studio-progress").value = sample ? Math.min(1, Math.max(0, (event.progress * b.text.length - b.sentences[start].start) / Math.max(1, b.sentences[start].text.length))) : event.progress;
      stateControls();
    });
  }

  function comparison() {
    const compare = find("#compare"), others = versions.filter(v => v.id !== version.id);
    if (!others.length) { compare.innerHTML = '<p class="book-translation-note">No additional verified translation is cataloged.</p>'; return; }
    compare.innerHTML = '<details class="parallel-edition"><summary>Compare another edition</summary><label>Parallel edition<select></select></label>'
      + '<p class="edition-credit"></p><div class="parallel-leaf" dir="auto"></div><div class="page-actions"><button>Previous</button><span></span><button>Next</button></div></details>';
    const select = compare.querySelector("select"), details = compare.querySelector("details");
    const [prev, next] = compare.querySelectorAll("button");
    options(select, others.map(v => [v.id, languageName(v.language) + " · " + v.title]));
    let i = 0;
    function draw() {
      const v = others.find(t => t.id === select.value), b = book(v), page = b.pages[i];
      const leaf = compare.querySelector(".parallel-leaf"); leaf.lang = v.language;
      const first = page.sentences[0], last = page.sentences.at(-1);
      leaf.textContent = b.text.slice(first.start, last.end).trim();
      compare.querySelector(".edition-credit").innerHTML = e([v.kind, v.translator, v.publication_date, v.license].filter(Boolean).join(" · ")) + " · " + sourceLink(v.source_url, "Source text");
      compare.querySelector(".page-actions span").textContent = "Page " + (i + 1) + " of " + b.pages.length;
      prev.disabled = i === 0; next.disabled = i + 1 === b.pages.length;
    }
    details.ontoggle = () => { if (details.open) draw(); };
    select.onchange = () => { i = 0; draw(); };
    prev.onclick = () => { i--; draw(); }; next.onclick = () => { i++; draw(); };
  }
  function selectVersion(v) {
    exportTask?.abort(); speech.stop(); version = v;
    options(edition, versions.filter(w => w.language === v.language).map(w => [w.id, w.title + (w.translator ? " · " + w.translator : "")]), v.id);
    const credit = [v.kind, v.translator, v.publication_date, v.license].filter(Boolean);
    find("#book-credit").innerHTML = e(credit.join(" · ")) + " · " + sourceLink(v.source_url, "Source text");
    refreshVoices(); stop(); drawPage(0); comparison(); find("#save-status").textContent = "";
    if (panel === "audio") refreshRecordingVoices();
  }
  function switchPanel(name) {
    stop(); panel = name;
    for (const key of ["read", "audio", "info"]) {
      const current = key === name;
      find('[data-panel="' + key + '"]').setAttribute("aria-pressed", String(current));
      find("#book-" + key).hidden = !current;
    }
    find("#book-editions").hidden = name === "info";
    if (name === "audio") refreshRecordingVoices();
  }
  const selectSentence = target => {
    const id = target.closest("[data-sentence]")?.dataset.sentence;
    if (id !== undefined) narrate(Number(id));
  };
  find("#readbody").onclick = event => selectSentence(event.target);
  find("#readbody").onkeydown = event => {
    if (["Enter", " "].includes(event.key) && event.target.hasAttribute("data-sentence")) {
      event.preventDefault(); selectSentence(event.target);
    }
  };
  host.querySelectorAll("[data-panel]").forEach(button => button.onclick = () => switchPanel(button.dataset.panel));
  language.onchange = () => selectVersion(versions.find(v => v.language === language.value));
  edition.onchange = () => selectVersion(versions.find(v => v.id === edition.value));
  find("#play").onclick = () => speech.state === "paused" ? speech.resume() : narrate(book(version).pages[pageIndex].first);
  find("#pause").onclick = () => speech.pause(); find("#stop").onclick = stop;
  find("#page-prev").onclick = () => drawPage(pageIndex - 1, true);
  find("#page-next").onclick = () => drawPage(pageIndex + 1, true);
  find("#page-jump").onchange = event => {
    const target = Number(event.target.value);
    if (Number.isInteger(target) && target > 0 && target <= book(version).pages.length) drawPage(target - 1, true);
    else event.target.value = pageIndex + 1;
  };
  voice.onchange = () => { studioVoice.value = voice.value; stop(); };
  studioVoice.onchange = () => { voice.value = studioVoice.value; stop(); };
  speed.onchange = () => { studioSpeed.value = speed.value; stop(); };
  studioSpeed.onchange = () => { speed.value = studioSpeed.value; stop(); };
  find("#voice-preview").onclick = () => narrate(0, true);
  find("#full-preview").onclick = () => narrate(0);
  find("#studio-pause").onclick = () => speech.state === "paused" ? speech.resume() : speech.pause();
  find("#studio-stop").onclick = stop;
  function settings() {
    return {
      versionId: version.id, voiceURI: voice.value || null, voiceName: voice.value ? voice.selectedOptions[0].text : null,
      speed: Number(speed.value), language: version.language, recordingVoice: find("#export-voice").value || null
    };
  }
  find("#save-tale").onclick = () => {
    try { localStorage.setItem(savedKey, JSON.stringify(settings())); find("#save-status").textContent = "Settings saved on this device."; }
    catch { find("#save-status").textContent = "Device storage unavailable. Download the narration plan to keep these settings."; }
  };
  find("#get-plan").onclick = () => {
    const plan = audio.prepare(work, version, book(version), settings());
    download(new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" }), work.id + "-" + version.language + ".json");
    find("#save-status").textContent = "Narration plan downloaded.";
  };
  async function refreshRecordingVoices() {
    voiceRequest?.abort();
    const request = new AbortController(), select = find("#export-voice");
    voiceRequest = request;
    const prior = select.value || (saved.versionId === version.id ? saved.recordingVoice : null);
    find("#recording-export").hidden = true;
    select.replaceChildren();
    if (!narrationRights(work, version)) return;
    let choices = [];
    try {
      if (audio.provider) choices = [[audio.provider.name || "Configured provider", audio.provider.name || "Configured provider"]];
      else choices = (await recorder.voices(version.language, request.signal)).map(v => [v.name, v.name + " · " + v.language]);
    } catch { /* The checked source can still be read and its narration plan prepared offline. */ }
    if (request.signal.aborted) return;
    options(select, choices, prior);
    find("#recording-export").hidden = choices.length === 0;
    stateControls();
  }
  find("#cancel-export").onclick = () => {
    exportTask?.abort(); find("#save-status").textContent = "Export canceled.";
  };
  find("#get-recording").onclick = async () => {
    const controller = new AbortController(), current = version;
    exportTask = controller; stateControls();
    try {
      find("#save-status").textContent = "Preparing recording…";
      const wav = audio.provider
        ? (await audio.render(work, version, book(version), settings(), {
          signal: controller.signal,
          onProgress: p => { if (!controller.signal.aborted) find("#save-status").textContent = "Rendering " + Math.round(p * 100) + "%"; }
        })).audio
        : await recorder.export(work, version, find("#export-voice").value, Number(speed.value), controller.signal);
      if (!controller.signal.aborted) {
        download(wav, work.id + "-" + current.language + ".wav");
        find("#save-status").textContent = "Recording downloaded.";
      }
    } catch (error) {
      if (!controller.signal.aborted) find("#save-status").textContent = error.message;
    } finally { if (exportTask === controller) { exportTask = null; if (!controller.signal.aborted || host.contains(edition)) stateControls(); } }
  };
  selectVersion(version); switchPanel("read");
}
