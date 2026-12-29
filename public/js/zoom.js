// Coordinates are relative to the center of the fitted page, in CSS pixels.
export function pageZoom(paper, turn) {
  let scale = 1, x = 0, y = 0, hover, preview = false, touch;
  const limit = (n, range) => Math.max(-range, Math.min(n, range));
  function center(point) {
    const r = paper.getBoundingClientRect();
    return { x:point.clientX - r.left - r.width / 2, y:point.clientY - r.top - r.height / 2 };
  }

  function draw() {
    const img = paper.firstElementChild;
    if (!img || img.tagName !== "IMG") return;
    x = limit(x, Math.max(0, (img.offsetWidth * scale - paper.clientWidth) / 2));
    y = limit(y, Math.max(0, (img.offsetHeight * scale - paper.clientHeight) / 2));
    img.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
    paper.classList.toggle("magnified", scale > 1);
  }

  function reset() {
    clearTimeout(hover);
    preview = false;
    touch = null;
    scale = 1;
    x = y = 0;
    draw();
  }

  function fit() {
    const img = paper.firstElementChild;
    if (!img || img.tagName !== "IMG") return;
    const ratio = Math.min(paper.clientWidth / img.naturalWidth, paper.clientHeight / img.naturalHeight);
    img.style.width = img.naturalWidth * ratio + "px";
    img.style.height = img.naturalHeight * ratio + "px";
    reset();
  }
  new ResizeObserver(fit).observe(paper);

  function zoom(value, point, previous = point) {
    const next = Math.max(1, Math.min(value, 5));
    x = point.x - (previous.x - x) * next / scale;
    y = point.y - (previous.y - y) * next / scale;
    scale = next;
    draw();
  }

  function follow(point) {
    x = -point.x * (scale - 1);
    y = -point.y * (scale - 1);
    draw();
  }

  paper.onpointermove = event => {
    if (paper.classList.contains("digital") || event.pointerType !== "mouse" || !paper.firstElementChild) return;
    clearTimeout(hover);
    const point = center(event);
    if (scale > 1) return follow(point);
    if (event.target.tagName === "IMG" && !event.buttons) {
      hover = setTimeout(() => {
        preview = true;
        scale = 2;
        follow(point);
      }, 550);
    }
  };
  paper.onpointerleave = () => {
    clearTimeout(hover);
    if (preview) reset();
  };
  paper.onpointerdown = () => clearTimeout(hover);
  paper.onclick = event => {
    if (event.target !== paper.firstElementChild || event.target.tagName !== "IMG") return;
    if (scale > 1) reset();
    else zoom(2.25, center(event));
  };
  paper.addEventListener("wheel", event => {
    if (paper.classList.contains("digital") || !event.ctrlKey || !paper.firstElementChild) return;
    event.preventDefault();
    clearTimeout(hover);
    preview = false;
    zoom(scale * Math.exp(-event.deltaY / 100), center(event));
  }, { passive:false });

  function gesture([a, b]) {
    if (!b) return { ...center(a), distance:0 };
    return {
      ...center({ clientX:(a.clientX + b.clientX) / 2, clientY:(a.clientY + b.clientY) / 2 }),
      distance:Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    };
  }
  paper.ontouchstart = event => {
    clearTimeout(hover);
    preview = false;
    const point = gesture(event.touches);
    touch = { start:point, last:point, swipe:scale === 1 && event.touches.length === 1 };
  };
  paper.addEventListener("touchmove", event => {
    if (!touch) return;
    const point = gesture(event.touches);
    if (!touch.swipe && !paper.classList.contains("digital")) {
      event.preventDefault();
      const factor = point.distance && touch.last.distance ? point.distance / touch.last.distance : 1;
      zoom(scale * factor, point, touch.last);
    }
    touch.last = point;
  }, { passive:false });
  paper.ontouchend = event => {
    if (!touch) return;
    if (event.touches.length) {
      touch.last = gesture(event.touches);
      touch.swipe = false;
      return;
    }
    const end = center(event.changedTouches[0]);
    const dx = end.x - touch.start.x, dy = end.y - touch.start.y;
    if (touch.swipe && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      event.preventDefault();
      turn(dx < 0 ? 1 : -1);
    }
    touch = null;
  };
  paper.ontouchcancel = () => { touch = null; };

  function key(event) {
    if (paper.firstElementChild?.tagName !== "IMG") return false;
    if (["+", "=", "-"].includes(event.key)) {
      clearTimeout(hover);
      preview = false;
      zoom(scale * (event.key === "-" ? 0.8 : 1.25), {x:0, y:0});
    } else if (event.key === "0" || (event.key === "Escape" && scale > 1)) reset();
    else return false;
    event.preventDefault();
    return true;
  }
  return { fit, reset, key };
}
