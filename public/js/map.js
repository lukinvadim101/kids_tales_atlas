// Multiple roles in one country still count as one book on its pin.
export function groupPlaces(books) {
  const groups = new Map();
  for (const book of books) {
    for (const place of book.places) {
      if (!place.country || !Number.isFinite(place.longitude) || !Number.isFinite(place.latitude)) continue;
      if (!groups.has(place.country))
        groups.set(place.country, { ...place, name:place.country, workIds:new Set() });
      groups.get(place.country).workIds.add(book.id);
    }
  }
  return groups;
}

// Geographic coordinates enter at this boundary. Pixel transforms never leave the provider.
export class MapProvider {
  mount(host, features, onSelect) {
    throw Error("Implement mount");
  }
  setPlaces(groups) {
    throw Error("Implement setPlaces");
  }
  focus(longitude, latitude) {
    throw Error("Implement focus");
  }
  reset() {
    throw Error("Implement reset");
  }
  zoom(factor) {
    throw Error("Implement zoom");
  }
  draw() {
    throw Error("Implement draw");
  }
}
const ns = "http://www.w3.org/2000/svg";
function el(kind, attrs = {}, text = "") {
  const node = document.createElementNS(ns, kind);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text) node.textContent = text;
  return node;
}
export class Map2DProvider extends MapProvider {
  mount(host, features, onSelect) {
    this.host = host;
    this.onSelect = onSelect;
    this.places = [];
    this.features = features;
    this.reset();
    this.svg = el("svg", {
      "aria-label": "World map with selectable story locations",
      width: "100%",
      height: "100%",
    });
    host.append(this.svg);
    this.layer = el("g");
    this.svg.append(this.layer);
    this.layer.append(
      el("image", {
        href: "./assets/relief.jpg",
        x: 0,
        y: 0,
        width: 1440,
        height: 720,
        preserveAspectRatio: "none",
      }),
    );
    this.land = el("g", { class: "countries" });
    this.layer.append(this.land);
    const point = ([lon, lat]) =>
      [(lon + 180) * 4, (90 - lat) * 4].map((n) => n.toFixed(2)).join(",");
    for (const f of features.features) {
      const polygons =
        f.geometry.type === "Polygon"
          ? [f.geometry.coordinates]
          : f.geometry.coordinates;
      const d = polygons
        .flatMap((poly) =>
          poly.map((ring) => "M" + ring.map(point).join("L") + "Z"),
        )
        .join("");
      const p = el("path", {
        d,
        "data-country": f.properties.name,
        "fill-rule": "evenodd",
      });
      p.append(el("title", {}, f.properties.name));
      this.land.append(p);
    }
    const grid = el("g", { class: "graticule" });
    for (let lon = -180; lon <= 180; lon += 15) {
      const x = (lon + 180) * 4;
      grid.append(el("path", { d: "M" + x + " 0v720" }));
    }
    for (let lat = -90; lat <= 90; lat += 15) {
      const y = (90 - lat) * 4;
      grid.append(el("path", { d: "M0 " + y + "h1440" }));
    }
    this.layer.append(grid);
    this.labels = el("g", { "pointer-events": "none" });
    this.layer.append(this.labels);
    for (const [name, lon, lat, cls] of [
      ["NORTH AMERICA", -104, 54, "continent"],
      ["SOUTH AMERICA", -66, -20, "continent"],
      ["EUROPE", 24, 61, "continent"],
      ["AFRICA", 21, 2, "continent"],
      ["ASIA", 93, 57, "continent"],
      ["OCEANIA", 138, -24, "continent"],
      ["Pacific Ocean", -137, 0, "ocean"],
      ["Atlantic Ocean", -35, 5, "ocean"],
      ["Indian Ocean", 79, -24, "ocean"],
      ["Pacific Ocean", 161, 4, "ocean"],
    ]) {
      this.labels.append(
        el(
          "text",
          {
            x: (lon + 180) * 4,
            y: (90 - lat) * 4,
            class: cls,
            "text-anchor": "middle",
          },
          name,
        ),
      );
    }
    this.markers = el("g");
    this.layer.append(this.markers);
    this.resize = new ResizeObserver(() => {
      if (this.level === 1) this.reset();
      else this.draw();
    });
    this.resize.observe(host);
    let start = null,
      dragged = false;
    host.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      start = { x: e.clientX, y: e.clientY, cx: this.cx, cy: this.cy };
      dragged = false;
    });
    host.addEventListener("pointermove", (e) => {
      if (!start) return;
      const dx = e.clientX - start.x,
        dy = e.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) {
        dragged = true;
        host.setPointerCapture(e.pointerId);
        this.cx = start.cx - dx / this.scale;
        this.cy = start.cy - dy / this.scale;
        this.draw();
      }
    });
    const end = () => {
      start = null;
    };
    host.addEventListener("pointerup", end);
    host.addEventListener("pointercancel", end);
    host.addEventListener("pointerleave", () => {
      if (!dragged) end();
    });
    host.addEventListener("click", (e) => {
      if (dragged) {
        dragged = false;
        return;
      }
      const mark = e.target.closest("[data-place]"),
        land = e.target.closest("[data-country]");
      if (mark) this.onSelect(mark.dataset.place, "place");
      else if (land) this.onSelect(land.dataset.country, "country");
    });
    host.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const rect = host.getBoundingClientRect();
        this.zoom(
          e.deltaY < 0 ? 1.18 : 1 / 1.18,
          e.clientX - rect.left,
          e.clientY - rect.top,
        );
      },
      { passive: false },
    );
    host.addEventListener("keydown", (e) => {
      if (e.target.dataset.place && ["Enter", " "].includes(e.key)) {
        e.preventDefault();
        this.onSelect(e.target.dataset.place, "place");
        return;
      }
      const moves = {
        ArrowUp: [0, -60],
        ArrowDown: [0, 60],
        ArrowLeft: [-60, 0],
        ArrowRight: [60, 0],
      };
      if (moves[e.key]) {
        e.preventDefault();
        this.cx += moves[e.key][0] / this.scale;
        this.cy += moves[e.key][1] / this.scale;
        this.draw();
      }
      if (["+", "=", "-"].includes(e.key)) {
        e.preventDefault();
        this.zoom(e.key === "-" ? 1 / 1.4 : 1.4);
      }
    });
    this.draw();
  }
  setPlaces(groups) {
    this.places = groups;
    this.draw();
  }
  reset() {
    this.level = 1;
    this.cx = 720;
    this.cy = 299;
    if (this.svg) this.draw();
  }
  focus(lon, lat) {
    this.level = 2.7;
    this.cx = (lon + 180) * 4;
    this.cy = (90 - lat) * 4;
    this.draw();
  }
  zoom(f, x = this.host.clientWidth / 2, y = this.host.clientHeight / 2) {
    const prev = this.scale;
    this.level = Math.max(1, Math.min(9, this.level * f));
    this.scale = this.base * this.level;
    this.cx += (x - this.w / 2) * (1 / prev - 1 / this.scale);
    this.cy += (y - this.h / 2) * (1 / prev - 1 / this.scale);
    this.draw();
  }
  draw() {
    if (!this.markers) return;
    this.w = this.host.clientWidth;
    this.h = this.host.clientHeight;
    if (!this.w || !this.h) return;
    this.base = Math.max(this.w / 1440, this.h / 720);
    this.scale = this.base * this.level;
    const clamp = (v, half, max) => Math.max(half, Math.min(max - half, v));
    this.cx = clamp(this.cx, this.w / 2 / this.scale, 1440);
    this.cy = clamp(this.cy, this.h / 2 / this.scale, 720);
    this.layer.setAttribute(
      "transform",
      "translate(" +
        this.w / 2 +
        " " +
        this.h / 2 +
        ") scale(" +
        this.scale +
        ") translate(" +
        -this.cx +
        " " +
        -this.cy +
        ")",
    );
    this.markers.replaceChildren();
    for (const p of this.places) {
      const x = (p.longitude + 180) * 4,
        y = (90 - p.latitude) * 4;
      const g = el("g", {
        transform:
          "translate(" + x + " " + y + ") scale(" + 1 / this.scale + ")",
        class: "marker",
        tabindex: 0,
        role: "button",
        "data-place": p.name,
        "aria-label":
          p.name +
          ", " +
          p.workIds.length +
          (p.workIds.length === 1 ? " story" : " stories"),
      });
      g.append(
        el(
          "title",
          {},
          p.name +
            " · " +
            p.workIds.length +
            (p.workIds.length === 1 ? " story" : " stories"),
        ),
        el("circle", { r: 12, class: "hitring" }),
        el("circle", { r: 8, class: "halo" }),
        el("circle", { r: 4.5, class: "dot" }),
      );
      if (this.level > 1.4)
        g.append(el("text", { x: 10, y: 4, class: "place-label" }, p.name));
      this.markers.append(g);
    }
  }
}
