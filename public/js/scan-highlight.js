const svg = "http://www.w3.org/2000/svg";

export function renderWords(element, text, language, select) {
  const content = document.createDocumentFragment();
  for (const token of new Intl.Segmenter(language, {granularity:"word"}).segment(text)) {
    if (!token.isWordLike) { content.append(token.segment); continue; }
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = token.segment;
    button.setAttribute("aria-pressed", "false");
    button.onclick = () => select(token.index, button);
    content.append(button);
  }
  element.replaceChildren(content);
}

export function paintBoxes(stage, {width, height, boxes}) {
  stage.querySelector("svg")?.remove();
  if (!boxes.length) return;
  const overlay = document.createElementNS(svg, "svg");
  overlay.setAttribute("viewBox", `0 0 ${width} ${height}`);
  overlay.setAttribute("aria-hidden", "true");
  for (const [x,y,w,h] of boxes) {
    const rect = document.createElementNS(svg, "rect");
    for (const [key,value] of Object.entries({x,y,width:w,height:h,rx:2})) rect.setAttribute(key,value);
    overlay.append(rect);
  }
  stage.append(overlay);
}
