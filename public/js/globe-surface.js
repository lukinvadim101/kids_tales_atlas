// A geographic UV sphere. Longitude 0° faces +Z; +Y is geographic north.
// Triangles, pins, country picking and the low-resource renderer share this basis.
export const RAD = Math.PI / 180;
export function position(lon, lat) {
  const a = lon * RAD,
    b = lat * RAD;
  return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)];
}
export function cameraBasis(lon, lat) {
  const a = lon * RAD,
    b = lat * RAD;
  return [
    [Math.cos(a), 0, -Math.sin(a)],
    [-Math.sin(b) * Math.sin(a), Math.cos(b), -Math.sin(b) * Math.cos(a)],
    position(lon, lat),
  ];
}
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function canvas(width, height) {
  const node = document.createElement("canvas");
  node.width = width;
  node.height = height;
  return node;
}

function mapPath(feature, width, height) {
  const path = new Path2D();
  const geometry = feature.geometry;
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  for (const polygon of polygons) {
    for (const ring of polygon) {
      ring.forEach(([lon, lat], i) => {
        const x = ((lon + 180) / 360) * width;
        const y = ((90 - lat) / 180) * height;
        if (i === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      });
      path.closePath();
    }
  }
  return path;
}

export function createMaps(features) {
  const width = 2048,
    height = 1024;
  const chart = canvas(width, height),
    regions = canvas(width, height);
  const ctx = chart.getContext("2d", { willReadFrequently: true });
  const ids = regions.getContext("2d", { willReadFrequently: true });
  const countries = features.features.map((feature, index) => ({
    name: feature.properties.name,
    id: index + 1,
    path: mapPath(feature, width, height),
  }));
  ids.fillStyle = "#000";
  ids.fillRect(0, 0, width, height);
  for (const { id, path } of countries) {
    ids.fillStyle = "rgb(" + id + ",0,0)";
    ids.fill(path, "evenodd");
  }
  // Country IDs are exact in polygon interiors. Use vector picking at borders.
  const regionPixels = ids.getImageData(0, 0, width, height).data;
  function embellish() {
    ctx.strokeStyle = "rgba(70,53,35,.65)";
    ctx.lineWidth = 1.15;
    for (const country of countries) ctx.stroke(country.path);
    ctx.beginPath();
    for (let a = 0; a < 360; a += 15) {
      ctx.moveTo((a / 360) * width, 0);
      ctx.lineTo((a / 360) * width, height);
    }
    for (let b = 15; b < 180; b += 15) {
      ctx.moveTo(0, (b / 180) * height);
      ctx.lineTo(width, (b / 180) * height);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(53,69,59,.33)";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.setLineDash([7, 4]);
    ctx.strokeStyle = "rgba(92,62,40,.53)";
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = "#86a8a7";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#dcc99a";
  for (const country of countries) ctx.fill(country.path, "evenodd");
  embellish();
  const maps = { chart, regions, regionPixels, countries, ids, width, height };
  maps.reliefReady = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, width, height);
      const pixels = ctx.getImageData(0, 0, width, height);
      const data = pixels.data;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i],
          g = data[i + 1],
          b = data[i + 2];
        const sea = g - r > 7 && b - r > 7;
        const relief = sea ? g - 209 : r - 213;
        const grain = ((Math.imul(i / 4, 2654435761) >>> 26) / 64 - 0.5) * 5;
        data[i] = (sea ? 117 : 223) + relief * (sea ? 1.25 : 0.98) + grain;
        data[i + 1] = (sea ? 158 : 202) + relief * (sea ? 1.1 : 1.21) + grain;
        data[i + 2] = (sea ? 158 : 151) + relief * (sea ? 1.04 : 1.32) + grain;
      }
      ctx.putImageData(pixels, 0, 0);
      embellish();
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = "./assets/relief.jpg";
  });
  return maps;
}

const VERT = `
attribute vec3 point;
attribute vec2 uv;
uniform vec3 east;
uniform vec3 north;
uniform vec3 front;
uniform vec2 size;
varying vec2 texUV;
varying vec3 normal;
void main() {
  normal = vec3(dot(point,east),dot(point,north),dot(point,front));
  texUV = uv;
  gl_Position = vec4(normal.xy * size, -normal.z * .95, 1.);
}`;
const FRAG = `
precision mediump float;
uniform sampler2D chart;
uniform sampler2D regions;
uniform float selected;
uniform float hovered;
varying vec2 texUV;
varying vec3 normal;
void main() {
  vec3 n = normalize(normal);
  if (n.z < 0.) discard;
  vec3 c = texture2D(chart,texUV).rgb;
  float id = floor(texture2D(regions,texUV).r * 255. + .5);
  if (selected > .5 && abs(id-selected) < .5) c=mix(c,vec3(.84,.47,.18),.53);
  else if (hovered > .5 && abs(id-hovered) < .5) c=mix(c,vec3(.99,.78,.39),.34);
  float light = max(0.,dot(n,vec3(-.44,.51,.74)));
  c *= .52 + .56 * light;
  c += vec3(.057,.047,.021)*pow(max(0.,dot(n,vec3(-.39,.43,.81))),5.);
  c = mix(c,vec3(.69,.74,.62),.22 * pow(1.-n.z,5.));
  gl_FragColor=vec4(c,1.);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw Error(
      gl.getShaderInfoLog(shader) || "Could not compile the globe shader",
    );
  }
  return shader;
}
function makeSphere(horizontal = 160, vertical = 96) {
  const vertices = [],
    indices = [];
  for (let j = 0; j <= vertical; j++) {
    const v = j / vertical;
    for (let i = 0; i <= horizontal; i++) {
      const u = i / horizontal;
      vertices.push(...position(u * 360 - 180, 90 - v * 180), u, v);
      if (i < horizontal && j < vertical) {
        const a = j * (horizontal + 1) + i,
          b = a + horizontal + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  return [new Float32Array(vertices), new Uint16Array(indices)];
}

export class SphereMesh {
  constructor(gl, maps) {
    this.gl = gl;
    const program = gl.createProgram();
    const vertex = compile(gl, gl.VERTEX_SHADER, VERT);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    this.program = program;
    this.uniforms = Object.fromEntries(
      ["east", "north", "front", "size", "selected", "hovered"].map((k) => [
        k,
        gl.getUniformLocation(program, k),
      ]),
    );
    const [vertices, indices] = makeSphere();
    const vbo = gl.createBuffer(),
      ibo = gl.createBuffer();
    this.buffers = [vbo, ibo];
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    this.count = indices.length;
    for (const [attr, components, offset] of [
      ["point", 3, 0],
      ["uv", 2, 12],
    ]) {
      const loc = gl.getAttribLocation(program, attr);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, components, gl.FLOAT, false, 20, offset);
    }
    this.textures = ["chart", "regions"].map((key, i) => {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      const filter = i === 0 ? gl.LINEAR : gl.NEAREST;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGB,
        gl.RGB,
        gl.UNSIGNED_BYTE,
        maps[key],
      );
      gl.uniform1i(gl.getUniformLocation(program, key), i);
      return texture;
    });
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
  }
  update(maps) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[0]);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGB,
      gl.RGB,
      gl.UNSIGNED_BYTE,
      maps.chart,
    );
  }
  draw(view) {
    const { gl, uniforms: u } = this,
      { basis, width, height, radius } = view;
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    [u.east, u.north, u.front].forEach((loc, i) =>
      gl.uniform3fv(loc, basis[i]),
    );
    gl.uniform2f(u.size, (2 * radius) / width, (2 * radius) / height);
    gl.uniform1f(u.selected, view.selected);
    gl.uniform1f(u.hovered, view.hovered);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  }
  destroy() {
    const gl = this.gl;
    for (const buf of this.buffers) gl.deleteBuffer(buf);
    for (const tex of this.textures) gl.deleteTexture(tex);
    gl.deleteProgram(this.program);
  }
}

// Without WebGL, intersect orthographic rays with exactly the same sphere.
// The CPU surface is resolution capped for older GPUs and software-only browsers.
export class RaySphere {
  constructor(ctx, maps) {
    this.ctx = ctx;
    this.update(maps);
  }
  update(maps) {
    this.maps = maps;
    this.colors = maps.chart
      .getContext("2d")
      .getImageData(0, 0, maps.width, maps.height).data;
  }
  draw({ width, height, radius, basis, selected, hovered }) {
    const surface = this.ctx.canvas;
    const w = surface.width,
      h = surface.height;
    if (!this.pixels || this.pixels.width !== w || this.pixels.height !== h) {
      this.pixels = this.ctx.createImageData(w, h);
    }
    const pix = this.pixels.data;
    pix.fill(0);
    const pxRadius = (radius * w) / width,
      pyRadius = (radius * h) / height;
    const { regionPixels, width: tw, height: th } = this.maps;
    const [a, b, c] = basis;
    const y0 = Math.max(0, Math.floor(h / 2 - pyRadius)),
      y1 = Math.min(h, Math.ceil(h / 2 + pyRadius));
    for (let j = y0; j < y1; j++) {
      const y = (h / 2 - j - 0.5) / pyRadius,
        span = pxRadius * Math.sqrt(Math.max(0, 1 - y * y));
      const x0 = Math.max(0, Math.ceil(w / 2 - span - 0.5)),
        x1 = Math.min(w, Math.floor(w / 2 + span - 0.5) + 1);
      for (let i = x0; i < x1; i++) {
        const x = (i + 0.5 - w / 2) / pxRadius,
          z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
        const lon = Math.atan2(
          a[0] * x + b[0] * y + c[0] * z,
          a[2] * x + b[2] * y + c[2] * z,
        );
        const lat = Math.asin(
          Math.max(-1, Math.min(1, a[1] * x + b[1] * y + c[1] * z)),
        );
        const u = Math.min(
          tw - 1,
          Math.floor((lon / (2 * Math.PI) + 0.5) * tw),
        );
        const v = Math.min(th - 1, Math.floor((0.5 - lat / Math.PI) * th));
        const src = (v * tw + u) * 4,
          dest = (j * w + i) * 4,
          id = regionPixels[src];
        const light =
          0.52 + 0.56 * Math.max(0, -0.44 * x + 0.51 * y + 0.74 * z);
        const mix =
          id && id === selected ? 0.53 : id && id === hovered ? 0.32 : 0;
        for (let k = 0; k < 3; k++) {
          const pigment = k === 0 ? 214 : k === 1 ? 132 : 57;
          pix[dest + k] =
            (this.colors[src + k] * (1 - mix) + pigment * mix) * light;
        }
        pix[dest + 3] = 255;
      }
    }
    this.ctx.putImageData(this.pixels, 0, 0);
  }
  destroy() {}
}
