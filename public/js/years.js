import { $ } from "./ui.js";
import { t, locale } from "./catalog-language.js";

// A date range contributes to each year it overlaps, just like a single-year filter.
export function yearCounts(books, min, max) {
  const counts = Array(max - min + 1).fill(0);
  for (const { yearFrom, yearTo } of books) {
    if (yearFrom == null) continue;
    for (let year = yearFrom; year <= (yearTo ?? yearFrom); year++) counts[year - min]++;
  }
  return counts;
}

export function setupYears(books, update, perYear = false) {
  let min = Infinity, max = -Infinity;
  for (const { yearFrom, yearTo } of books) {
    if (yearFrom == null) continue;
    min = Math.min(min, yearFrom);
    max = Math.max(max, yearTo ?? yearFrom);
  }
  if (!Number.isFinite(min)) min = max = 0;
  const span = max - min || 1;
  const field = $(".years"), chart = $(".year-chart"), tip = $(".year-tip");
  const from = $("#yearFrom"), to = $("#yearTo"), reset = $("#all-years");
  const number = new Intl.NumberFormat(locale);
  const position = year => (year - min) / span * 100 + "%";
  for (const input of [from, to]) {
    input.min = min;
    input.max = max;
  }
  from.value = min;
  to.value = max;
  reset.onclick = () => {
    from.value = min;
    to.value = max;
    update();
  };

  // Short collection timelines can double as single-year filters.
  const axis = $(".year-axis");
  const singleYears = perYear && span <= 16;
  axis.classList.toggle("many-years", singleYears && span > 8);
  axis.replaceChildren();
  axis.removeAttribute("aria-hidden");
  const steps = singleYears ? max - min : Math.min(4, max - min);
  for (let i = 0; i <= steps; i++) {
    const year = Math.round(min + span * i / (steps || 1));
    const tick = document.createElement(singleYears ? "button" : "span");
    tick.textContent = year;
    if (singleYears) {
      tick.type = "button";
      tick.onclick = () => {
        from.value = to.value = year;
        update();
      };
      tick.append(document.createElement("small"));
    }
    axis.append(tick);
  }

  let counts, anchor;
  function inspect(event) {
    const bounds = chart.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    const index = Math.round(x * span);
    tip.style.left = "clamp(4rem, " + position(min + index) + ", 100% - 4rem)";
    tip.textContent = (min + index) + " · " + t("Книг") + " " + number.format(counts[index]);
    tip.hidden = false;
    return min + index;
  }
  function select(year) {
    const start = Math.min(year, anchor), end = Math.max(year, anchor);
    if (from.valueAsNumber === start && to.valueAsNumber === end) return;
    from.value = start;
    to.value = end;
    update();
  }
  chart.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    anchor = inspect(event);
    chart.setPointerCapture(event.pointerId);
  };
  chart.onpointermove = chart.onpointerup = event => {
    if (!event.isPrimary) return;
    const year = inspect(event);
    if (anchor != null) select(year);
  };
  chart.onlostpointercapture = () => { anchor = null; tip.hidden = true; };
  chart.onpointerleave = () => { tip.hidden = true; };

  return (eligible, matches) => {
    const all = from.value === from.min && to.value === to.max;
    const dated = matches.filter(book => book.yearFrom != null).length;
    const undated = matches.length - dated;
    counts = yearCounts(eligible, min, max);
    if (singleYears) [...axis.children].forEach((button, i) => {
      // Keep the time scale evenly spaced, with only populated years actionable.
      button.disabled = !counts[i];
      button.lastChild.textContent = counts[i] ? number.format(counts[i]) : "";
      button.setAttribute("aria-label", (min + i) + (counts[i] ? " · " + t("Книг") + " " + number.format(counts[i]) : ""));
      button.setAttribute("aria-pressed", String(from.valueAsNumber === min + i && to.valueAsNumber === min + i));
    });
    const peak = Math.max(...counts);
    for (const [input, prop] of [[from, "--start"], [to, "--end"]]) {
      field.style.setProperty(prop, position(input.valueAsNumber));
    }
    $(".year-values output").value = from.value === to.value ? from.value : from.value + " – " + to.value;
    $("#year-count").textContent = t("Книг за период") + " " + number.format(dated) +
      (undated ? " · " + t("Книги без даты") + " " + number.format(undated) : "");
    reset.disabled = all;
    field.classList.toggle("no-dates", !peak && all);
    if (!peak && all) return;
    const height = peak || 1;
    $(".year-chart svg").setAttribute("viewBox", `0 0 ${span} ${height}`);
    const points = counts.map((n, i) => i + "," + (height - n));
    $("#year-area").setAttribute("d", `M0,${height} L${points.join(" ")} V${height} Z`);
  };
}
