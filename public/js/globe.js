import { t } from "./catalog-language.js";
import { countryName, term } from "./catalog-terms.js";
import { MapProvider } from "./map.js";
import {
  RAD,
  cameraBasis,
  createMaps,
  dot,
  position,
  RaySphere,
  SphereMesh,
} from "./globe-surface.js";

const HOME = { lon: 38, lat: 24, level: 1 };
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const wrap = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;
const geographicalLabels = [
  ["Africa", 19, 1],
  ["Europe", 32, 58],
  ["Asia", 83, 51],
  ["Oceania", 133, -25],
  ["North America", -104, 55],
  ["South America", -62, -13],
  ["Indian Ocean", 69, -22, true],
  ["Atlantic Ocean", -34, -11, true],
  ["Pacific Ocean", -135, -4, true],
  ["Pacific Ocean", 159, 6, true],
  ["Southern Ocean", 18, -58, true],
].map(([label, lon, lat, ocean]) => ({
  label: ocean ? term(label) : [...term(label).toUpperCase()].join(" "),
  p: position(lon, lat), ocean
}));

function stylesheet() {
  if (document.querySelector("link[data-globe-style]")) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "./globe.css";
  link.dataset.globeStyle = "";
  document.head.append(link);
}
function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
function surfaceCanvas() {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  return canvas;
}

/** Renderer contract: all public locations are WGS84 degrees, east/north positive. */
export class Globe3DProvider extends MapProvider {
  mount(host, features, onSelect) {
    stylesheet();
    this.host = host;
    this.onSelect = onSelect;
    this.layers = { labels: true, markers: true };
    this.abort = new AbortController();
    this.selected = 0;
    this.hovered = 0;
    this.places = [];
    this.pointers = new Map();
    Object.assign(this, HOME);
    host.classList.add("spherical-atlas");
    host.setAttribute(
      "aria-label",
      t("Интерактивный глобус. Вращайте мышью или стрелками, меняйте масштаб клавишами плюс и минус. Нажмите Enter для выбора страны в центре."),
    );
    host.tabIndex = 0;
    this.maps = createMaps(features);
    this.surface = surfaceCanvas();
    this.overlay = surfaceCanvas();
    this.ink = this.overlay.getContext("2d");
    this.pins = document.createElement("div");
    this.pins.className = "globe-pins";
    host.append(this.surface, this.overlay, this.pins);
    const options = {
      alpha: true,
      antialias: true,
      depth: true,
      premultipliedAlpha: true,
      powerPreference: "low-power",
    };
    const gl = this.surface.getContext("webgl", options);
    if (gl) {
      try {
        this.renderer = new SphereMesh(gl, this.maps);
      } catch (error) {
        console.warn("Sphere mesh initialization failed", error);
      }
    }
    if (!this.renderer) this.useSoftware();
    else {
      host.dataset.renderer = "webgl-sphere";
      this.listen(this.surface, "webglcontextlost", (e) => {
        e.preventDefault();
        this.useSoftware();
        this.draw();
      });
    }
    this.maps.reliefReady.then((ready) => {
      if (ready && !this.abort.signal.aborted) {
        this.renderer.update(this.maps);
        this.draw();
      }
    });
    this.observe = new ResizeObserver(() => this.draw());
    this.observe.observe(host);
    this.visibility = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.lastSpin = null;
      this.draw();
    });
    this.visibility.observe(host);
    this.listen(matchMedia("(prefers-reduced-motion: reduce)"), "change", () => this.draw());
    for (const type of ["focusin", "focusout", "pointerenter", "pointerup", "pointercancel"]) {
      this.listen(host, type, () => this.draw());
    }
    this.bindControls();
    this.draw();
  }
  useSoftware() {
    const next = surfaceCanvas();
    this.surface.replaceWith(next);
    this.surface = next;
    this.renderer = new RaySphere(next.getContext("2d"), this.maps);
    this.host.dataset.renderer = "ray-sphere";
  }
  listen(target, type, fn, options = {}) {
    target.addEventListener(type, fn, {
      ...options,
      signal: this.abort.signal,
    });
  }
  setLayers(next) {
    Object.assign(this.layers, next);
    this.host.toggleAttribute("data-hide-labels", !this.layers.labels);
    this.draw();
  }
  setPlaces(groups, country = "") {
    const previous = new Map(this.places.map(p => [p.name, p.node]));
    this.places = groups.map(group => {
      let node = previous.get(group.name);
      if (node) previous.delete(group.name);
      else {
        node = document.createElement("button");
        node.type = "button";
        node.className = "globe-pin";
        node.dataset.place = group.name;
        const tip = document.createElement("span");
        tip.className = "globe-pin-label";
        node.append(tip);
        this.pins.append(node);
      }
      const name = countryName(group.name), count = group.workIds.length;
      node.setAttribute("aria-label", name + " · " + t("Найдено книг: ") + count);
      node.setAttribute("aria-pressed", String(group.name === country));
      node.firstElementChild.textContent = name + " · " + count;
      return { ...group, node, point:position(group.longitude, group.latitude) };
    });
    for (const node of previous.values()) node.remove();

    const only = this.places.length === 1 ? this.places[0] : null;
    this.host.toggleAttribute("data-single", !!only);
    if (only && country) {
      this.focus(only.longitude, only.latitude, country, 500);
    } else {
      this.selected = 0;
      this.selectedPlace = null;
      if (only) this.moveTo(only.longitude, only.latitude, 1, 500);
      else if (this.places.length && !this.places.some(p => this.pinInView(p.point))) {
        const first = this.places[0];
        this.moveTo(first.longitude, first.latitude, 1, 500);
      } else if (this.single) {
        this.moveTo(this.lon, this.lat, 1, 400);
      }
    }
    this.single = only;
    this.draw();
  }
  pinInView(point) {
    // A direct search link can load before the first frame has been drawn.
    if (!this.view) return dot(point, position(this.lon, this.lat)) > 0.1;
    const [x, y, z] = this.project(point);
    return z > 0.1 && x >= 0 && y >= 0 && x <= this.view.width && y <= this.view.height;
  }
  // Country and place names are optional, for callers focusing a naked coordinate.
  focus(lon, lat, country, durationMs = 850) {
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    const id = this.maps.countries.find((x) => x.name === country)?.id;
    this.selected = country ? (id || 0) : (this.atCoordinate(lon, lat)?.id || 0);
    this.selectedPlace = this.places.find(
      (p) =>
        Math.abs(p.latitude - lat) < 0.01 &&
        Math.abs(wrap(p.longitude - lon)) < 0.01,
    )?.name;
    this.moveTo(
      lon,
      lat,
      Math.max(1.16, Math.min(this.level, 1.75)),
      durationMs,
    );
  }
  moveTo(lon, lat, level, duration) {
    this.motion = null;
    if (prefersReducedMotion() || duration <= 0) {
      Object.assign(this, { lon, lat, level });
    } else {
      this.motion = {
        time: performance.now(),
        duration,
        lon: this.lon,
        lat: this.lat,
        level: this.level,
        dx: wrap(lon - this.lon),
        dy: wrap(lat - this.lat),
        dz: level - this.level,
      };
    }
    this.draw();
  }
  reset() {
    this.selected = this.hovered = 0;
    this.selectedPlace = null;
    this.moveTo(HOME.lon, HOME.lat, HOME.level, 650);
  }
  zoom(factor) {
    this.motion = null;
    this.level = clamp(this.level * factor, 0.66, 3.25);
    this.draw();
  }
  atCoordinate(lon, lat) {
    const { width, height, ids, countries } = this.maps;
    const x = ((wrap(lon) + 180) / 360) * width,
      y = clamp(((90 - lat) / 180) * height, 0, height);
    return countries.find((c) => ids.isPointInPath(c.path, x, y, "evenodd"));
  }
  atScreen(x, y) {
    if (!this.view) return null;
    const { width, height, radius, basis } = this.view;
    const nx = (x - width / 2) / radius,
      ny = (height / 2 - y) / radius,
      square = 1 - nx * nx - ny * ny;
    if (square < 0) return null;
    const z = Math.sqrt(square);
    const world = [0, 1, 2].map(
      (i) => nx * basis[0][i] + ny * basis[1][i] + z * basis[2][i],
    );
    return this.atCoordinate(
      Math.atan2(world[0], world[2]) / RAD,
      Math.asin(clamp(world[1], -1, 1)) / RAD,
    );
  }
  selectPin(name) {
    const p = this.places.find((p) => p.name === name);
    if (!p) return;
    this.onSelect(p.name, "place");
  }
  selectCountry(country) {
    if (!country) return;
    this.onSelect(country.name, "country");
  }
  bindControls() {
    const host = this.host;
    let drag = null,
      pinch = null;
    const coord = (e) => {
      const r = host.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const distance = () => {
      const [a, b] = [...this.pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    this.listen(host, "pointerdown", (e) => {
      if (e.button !== 0) return;
      this.motion = null;
      const p = coord(e);
      this.pointers.set(e.pointerId, p);
      const marker = e.target.closest("[data-place]")?.dataset.place;
      if (this.pointers.size === 1)
        drag = { ...p, lon: this.lon, lat: this.lat, marker, moved: false };
      else if (this.pointers.size === 2) {
        pinch = { distance: distance(), level: this.level };
        drag = null;
        host.dataset.dragging = "";
      }
      host.setPointerCapture(e.pointerId);
    });
    this.listen(host, "pointermove", (e) => {
      const p = coord(e);
      if (!this.pointers.has(e.pointerId)) {
        if (e.pointerType === "mouse") {
          const country = this.atScreen(p.x, p.y);
          const id = country?.id || 0;
          if (id !== this.hovered) {
            this.hovered = id;
            host.title = countryName(country?.name) || "";
            this.draw();
          }
        }
        return;
      }
      this.pointers.set(e.pointerId, p);
      if (pinch && this.pointers.size >= 2 && pinch.distance > 0) {
        this.level = clamp(
          (pinch.level * distance()) / pinch.distance,
          0.66,
          3.25,
        );
      } else if (drag && this.view) {
        const dx = p.x - drag.x,
          dy = p.y - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        drag.moved = true;
        host.dataset.dragging = "";
        const rate = 75 / this.view.radius;
        this.lon = wrap(
          drag.lon - dx * rate * (Math.cos(drag.lat * RAD) >= 0 ? 1 : -1),
        );
        this.lat = wrap(drag.lat + dy * rate);
      }
      this.hovered = 0;
      this.draw();
    });
    const finish = (e, activate) => {
      if (!this.pointers.has(e.pointerId)) return;
      const p = coord(e),
        last = drag;
      this.pointers.delete(e.pointerId);
      if (host.hasPointerCapture(e.pointerId))
        host.releasePointerCapture(e.pointerId);
      if (activate && last && !last.moved && !pinch) {
        if (last.marker) this.selectPin(last.marker);
        else this.selectCountry(this.atScreen(p.x, p.y));
      }
      pinch = null;
      const remaining = [...this.pointers.values()][0];
      drag = remaining
        ? { ...remaining, lon: this.lon, lat: this.lat, moved: true }
        : null;
      if (!remaining) delete host.dataset.dragging;
    };
    this.listen(host, "pointerup", (e) => finish(e, true));
    this.listen(host, "pointercancel", (e) => finish(e, false));
    this.listen(host, "lostpointercapture", (e) => finish(e, false));
    this.listen(host, "pointerleave", () => {
      this.hovered = 0;
      host.title = "";
      this.draw();
    });
    // Keyboard activation, including assistive technology synthesized clicks.
    this.listen(host, "click", (e) => {
      if (e.detail === 0 && e.target.closest("[data-place]"))
        this.selectPin(e.target.closest("[data-place]").dataset.place);
    });
    this.listen(
      host,
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoom(Math.exp(-clamp(e.deltaY, -240, 240) * 0.0022));
      },
      { passive: false },
    );
    this.listen(host, "keydown", (e) => {
      if (e.target.closest("[data-place]") && ["Enter", " "].includes(e.key))
        return;
      this.motion = null;
      const step = 12 / this.level;
      const yaw = Math.cos(this.lat * RAD) >= 0 ? 1 : -1;
      switch (e.key) {
        case "ArrowLeft":
          this.lon = wrap(this.lon - step * yaw);
          break;
        case "ArrowRight":
          this.lon = wrap(this.lon + step * yaw);
          break;
        case "ArrowDown":
          this.lat = wrap(this.lat - step);
          break;
        case "ArrowUp":
          this.lat = wrap(this.lat + step);
          break;
        case "+":
        case "=":
          this.zoom(1.2);
          break;
        case "-":
          this.zoom(1 / 1.2);
          break;
        case "Home":
          this.onSelect(null, "country");
          if (!this.single) this.reset();
          break;
        case "Enter":
          if (this.view)
            this.selectCountry(
              this.atScreen(this.view.width / 2, this.view.height / 2),
            );
          break;
        default:
          return;
      }
      e.preventDefault();
      this.draw();
    });
  }
  draw() {
    if (!this.frame && this.renderer && !this.abort.signal.aborted)
      this.frame = requestAnimationFrame((t) => this.paint(t));
  }
  paint(time) {
    this.frame = 0;
    const width = this.host.clientWidth,
      height = this.host.clientHeight;
    if (!width || !height) return;
    if (this.motion) {
      const m = this.motion,
        t = clamp((time - m.time) / m.duration, 0, 1),
        ease = t * t * (3 - 2 * t);
      this.lon = wrap(m.lon + m.dx * ease);
      this.lat = wrap(m.lat + m.dy * ease);
      this.level = m.level + m.dz * ease;
      if (t === 1) this.motion = null;
    }
    const spin = this.visible && !this.single && !this.motion && !this.pointers.size &&
      !prefersReducedMotion() && !this.host.matches(":focus-visible, :has(:focus-visible)") &&
      !(matchMedia("(hover: hover)").matches && this.host.matches(":hover"));
    if (spin && this.lastSpin != null) {
      // One turn in three minutes. Limit jumps after a suspended frame.
      this.lon = wrap(this.lon + Math.min(time - this.lastSpin, 100) * 0.002);
    }
    this.lastSpin = spin ? time : null;
    const radius = Math.min(width, height) * 0.49 * this.level;
    const basis = cameraBasis(this.lon, this.lat);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const software = this.renderer instanceof RaySphere;
    for (const layer of [this.surface, this.overlay]) {
      const scale =
        layer === this.surface && software
          ? Math.min(dpr, 520 / Math.min(width, height))
          : dpr;
      const w = Math.max(1, Math.round(width * scale)),
        h = Math.max(1, Math.round(height * scale));
      if (layer.width !== w || layer.height !== h) {
        layer.width = w;
        layer.height = h;
      }
    }
    this.view = {
      width,
      height,
      radius,
      basis,
      selected: this.selected,
      hovered: this.hovered,
    };
    this.renderer.draw(this.view);
    this.ink.setTransform(
      this.overlay.width / width,
      0,
      0,
      this.overlay.height / height,
      0,
      0,
    );
    this.ink.clearRect(0, 0, width, height);
    this.rim();
    this.drawLabels();
    this.positionPins();
    this.host.toggleAttribute("data-close", this.level > 2);
    if (this.motion) this.draw();
    else if (spin) {
      clearTimeout(this.spinTimer);
      this.spinTimer = setTimeout(() => this.draw(), software ? 65 : 24);
    }
  }
  rim() {
    const ctx = this.ink,
      { width, height, radius: r } = this.view;
    ctx.save();
    ctx.translate(width / 2, height / 2);
    for (const [offset, color, line] of [
      [0.4, "#f5dfa3a8", 1.25],
      [3.4, "#ceb17f80", 0.8],
      [8.3, "#ccb07770", 0.8],
      [13.3, "#baa06e42", 0.8],
    ]) {
      ctx.beginPath();
      ctx.arc(0, 0, r + offset, 0, 2 * Math.PI);
      ctx.strokeStyle = color;
      ctx.lineWidth = line;
      ctx.stroke();
    }
    ctx.beginPath();
    for (let i = 0; i < 180; i++) {
      const a = (i * 2 - 90) * RAD,
        c = Math.cos(a),
        s = Math.sin(a);
      const outer = r + (i % 15 === 0 ? 13 : i % 5 === 0 ? 10.8 : 7.6);
      ctx.moveTo(c * (r + 4.5), s * (r + 4.5));
      ctx.lineTo(c * outer, s * outer);
    }
    ctx.strokeStyle = "#d7bf8e99";
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.restore();
  }
  project(point) {
    const { width, height, radius, basis } = this.view;
    return [
      width / 2 + radius * dot(point, basis[0]),
      height / 2 - radius * dot(point, basis[1]),
      dot(point, basis[2]),
    ];
  }
  drawLabels() {
    if (!this.layers.labels) return;
    const ctx = this.ink;
    const occupied = [];
    if (this.layers.markers)
      for (const place of this.places) {
        const [x, y, z] = this.project(place.point);
        if (z > 0.07) occupied.push([x - 7, y - 7, x + 7, y + 7]);
      }
    for (const { label, p, ocean } of geographicalLabels) {
      const [x, y, z] = this.project(p);
      if (z < 0.36) continue;
      const size = clamp(
        this.view.radius * (ocean ? 0.051 : 0.042),
        10,
        ocean ? 17 : 14,
      );
      ctx.font = (ocean ? "italic " : "600 ") + size + "px Georgia, serif";
      const w = ctx.measureText(label).width;
      if (
        occupied.some(
          (b) =>
            x + w / 2 > b[0] &&
            x - w / 2 < b[2] &&
            y + size / 2 > b[1] &&
            y - size / 2 < b[3],
        )
      )
        continue;
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.globalAlpha = clamp((z - 0.24) * 1.7, 0.25, 0.93);
      ctx.lineWidth = 2;
      ctx.strokeStyle = ocean ? "#263e3b98" : "#eddaac9c";
      ctx.strokeText(label, x, y);
      ctx.fillStyle = ocean ? "#e4e1bf" : "#51452e";
      ctx.fillText(label, x, y);
      ctx.restore();
      occupied.push([x - w / 2, y - size / 2, x + w / 2, y + size / 2]);
    }
  }
  positionPins() {
    const { width, height } = this.view;
    for (const p of this.places) {
      const [x, y, z] = this.project(p.point);
      p.node.hidden =
        !this.layers.markers ||
        z < 0.07 ||
        x < 0 ||
        x > width ||
        y < 0 ||
        y > height;
      p.node.toggleAttribute("data-selected", this.selectedPlace === p.name);
      if (p.node.hidden) continue;
      p.node.style.left = x + "px";
      p.node.style.top = y + "px";
      p.node.style.zIndex = String(
        Math.round(z * 30) + (this.selectedPlace === p.name ? 40 : 0),
      );
    }
  }
  destroy() {
    if (!this.abort) return;
    this.abort.abort();
    this.observe.disconnect();
    this.visibility.disconnect();
    clearTimeout(this.spinTimer);
    cancelAnimationFrame(this.frame);
    this.renderer.destroy();
    this.surface.remove();
    this.overlay.remove();
    this.pins.remove();
    this.host.classList.remove("spherical-atlas");
    for (const key of ["renderer", "single", "close", "hideLabels", "dragging"])
      delete this.host.dataset[key];
  }
}
