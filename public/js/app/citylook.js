// How a city's buildings, roofs and trees are lit (2026-12-22, London): a textured look with a tint of its own per building
// (Cesium's appearances have either a texture or a colour per instance, not both), sun and sky light that agree with the
// painted shadows, glass that picks up the sky, and a light haze with distance. Textures are mipmapped: without it brick and
// rows of windows swam in moire patterns from 30 m away.
import { C } from './core.js';
import { viewer } from './scenery.js';

const VS = (band) => `in vec3 position3DHigh; in vec3 position3DLow; in vec3 normal; in vec2 st; in vec4 color;${band ? ' in vec2 band;' : ''} in float batchId;
${band ? 'out vec2 v_band; ' : ''}out vec3 v_positionEC; out vec3 v_normalEC; out vec2 v_st; out vec4 v_color; out vec3 v_upEC;
void main() { vec4 p = czm_computePosition(); v_positionEC = (czm_modelViewRelativeToEye * p).xyz; v_normalEC = czm_normal * normal; v_st = st; v_color = color;${band ? ' v_band = band;' : ''}
  v_upEC = czm_normal * normalize(position3DHigh + position3DLow); gl_Position = czm_modelViewProjectionRelativeToEye * p; }`;
const FS = (kind, band) => `${band ? 'in vec2 v_band; ' : ''}in vec3 v_positionEC; in vec3 v_normalEC; in vec2 v_st; in vec4 v_color; in vec3 v_upEC;
void main() {
  ${band ? `// (an atlas: rows of storeys, v_band = the row's start and height in the image; one quad covers many storeys)
  float fy = clamp(fract(v_st.y), 0.004, 0.996); vec4 t = textureGrad(image_0, vec2(v_st.x, v_band.x + v_band.y * fy), vec2(dFdx(v_st.x), dFdx(v_st.y) * v_band.y), vec2(dFdy(v_st.x), dFdy(v_st.y) * v_band.y));` : 'vec4 t = texture(image_0, v_st);'}
  ${kind === 'leaf' || kind === 'rails' ? 'if (t.a < 0.42) discard;' : ''}
  vec3 toEye = -normalize(v_positionEC), n = normalize(v_normalEC); ${kind === 'leaf' ? '' : 'n = faceforward(n, -toEye, n);'}
  vec3 up = normalize(v_upEC); float sun = dot(n, czm_lightDirectionEC), sky = dot(n, up) * 0.5 + 0.5;
  vec3 c = t.rgb; float lum = dot(c, vec3(0.299, 0.587, 0.114));
  ${kind === 'wall' ? 'float glass = smoothstep(0.035, 0.10, c.b - c.r) * (1.0 - smoothstep(0.60, 0.80, lum)); c *= mix(v_color.rgb, vec3(1.0), glass);' : 'c *= v_color.rgb;'}
  c = pow(c, vec3(2.2));
  ${kind === 'leaf' ? 'float s = clamp(sun * 0.6 + 0.4, 0.0, 1.0); s *= s; float thru = pow(max(0.0, dot(-toEye, czm_lightDirectionEC)), 3.0) * 0.35;' : 'float s = max(sun, 0.0); float thru = 0.0;'}
  vec3 light = vec3(1.62, 1.50, 1.30) * (s + thru) + mix(vec3(0.34, 0.31, 0.27), vec3(0.56, 0.66, 0.82), sky);
  vec3 o = c * light;
  ${kind === 'wall' ? `vec3 r = reflect(-toEye, n); float ru = dot(r, up); vec3 skyc = mix(vec3(0.62, 0.72, 0.82), vec3(0.22, 0.42, 0.74), clamp(ru * 1.5, 0.0, 1.0)); if (ru < 0.0) skyc = mix(vec3(0.62, 0.72, 0.82), vec3(0.20, 0.19, 0.18), clamp(-ru * 5.0, 0.0, 1.0));
  float fr = 0.22 + 0.62 * pow(1.0 - max(0.0, dot(n, toEye)), 3.0); o = mix(o, skyc * 0.9, glass * fr); o += glass * vec3(1.0, 0.94, 0.82) * pow(max(0.0, dot(r, czm_lightDirectionEC)), 120.0) * 1.6;` : ''}
  ${kind === 'gloss' ? `vec3 r = reflect(-toEye, n); float ru = dot(r, up); vec3 skyc = ru > 0.0 ? mix(vec3(0.66, 0.76, 0.86), vec3(0.26, 0.45, 0.76), clamp(ru * 1.4, 0.0, 1.0)) : mix(vec3(0.66, 0.76, 0.86), vec3(0.16, 0.15, 0.15), clamp(-ru * 6.0, 0.0, 1.0));
  o = mix(o, skyc, 0.035 + 0.4 * pow(1.0 - max(0.0, dot(n, toEye)), 4.0)); o += vec3(1.0, 0.95, 0.85) * pow(max(0.0, dot(r, czm_lightDirectionEC)), 90.0) * 0.8;` : ''}
  o = o / (1.0 + max(vec3(0.0), o - 0.75) * 0.55); // (bright stone keeps its detail)
  o = pow(o, vec3(1.0 / 2.2));
  float d = length(v_positionEC); o = mix(o, vec3(0.74, 0.83, 0.92), 0.62 * (1.0 - exp(-max(0.0, d - 60.0) * 0.00085)));
  out_FragColor = vec4(o, 1.0);
}`;
// a look for Primitives whose instances carry st, normals and a `color` attribute (band: an atlas row per vertex too).
// image: a canvas. The texture is made here, not by Cesium's Material, which neither repeats nor mipmaps a canvas.
export function cityLook(image, kind = 'wall', band = false) {
  const ctx = viewer.scene.context, aniso = Math.min(8, C.ContextLimits.maximumTextureFilterAnisotropy || 1);
  // (the smaller levels are made here on a canvas: letting the graphics card make them crashed an old driver)
  const flip = (c) => { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d', { willReadFrequently: true }); g.translate(0, c.height); g.scale(1, -1); g.drawImage(c, 0, 0); return o; };
  const leaf = kind === 'leaf' || kind === 'rails', base = kind === 'leaf' ? [84, 110, 48] : [26, 28, 32], fix = (d, n) => { if (!leaf) return d; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) { d[i] = base[0]; d[i + 1] = base[1]; d[i + 2] = base[2]; } else d[i + 3] = Math.min(255, d[i + 3] * (1 + n * 0.14)); } return d; }; // (gaps green, not black; far leaves don't thin out)
  const levels = []; let cur = flip(image); for (;;) { const g = cur.getContext('2d', { willReadFrequently: true }); levels.push(new Uint8Array(fix(g.getImageData(0, 0, cur.width, cur.height).data, levels.length).buffer)); if (cur.width === 1 && cur.height === 1) break; const o = document.createElement('canvas'); o.width = Math.max(1, cur.width >> 1); o.height = Math.max(1, cur.height >> 1); const q = o.getContext('2d', { willReadFrequently: true }); q.imageSmoothingEnabled = true; q.drawImage(cur, 0, 0, o.width, o.height); cur = o; }
  const tex = new C.Texture({ context: ctx, width: image.width, height: image.height, pixelFormat: C.PixelFormat.RGBA, flipY: false, source: { width: image.width, height: image.height, arrayBufferView: levels[0], mipLevels: levels.slice(1) }, sampler: new C.Sampler({ wrapS: C.TextureWrap.REPEAT, wrapT: band ? C.TextureWrap.CLAMP_TO_EDGE : C.TextureWrap.REPEAT, minificationFilter: C.TextureMinificationFilter.LINEAR_MIPMAP_LINEAR, magnificationFilter: C.TextureMagnificationFilter.LINEAR, maximumAnisotropy: aniso }) });
  const material = new C.Material({ translucent: false, fabric: { type: 'City' + (cityLook.n = (cityLook.n || 0) + 1), uniforms: { image: C.Material.DefaultImageId }, source: 'uniform sampler2D image; czm_material czm_getMaterial(czm_materialInput m) { czm_material q = czm_getDefaultMaterial(m); q.diffuse = texture(image, m.st).rgb; return q; }' } });
  material.uniforms.image = tex; // (a texture can only be given once the material exists)
  return new C.Appearance({ material, translucent: false, closed: false, vertexShaderSource: VS(band), fragmentShaderSource: FS(kind, band), renderState: { depthTest: { enabled: true }, cull: { enabled: false } } });
}

// people walking (citywalk.js): the limbs swing in the vertex shader, so a walker is one object. limb: x = how far it swings
// (metres at full swing, signed by side), y = how far below the knee (signed). color.a: where in the stride this one is.
const VSWALK = `in vec3 position3DHigh; in vec3 position3DLow; in vec3 normal; in vec2 st; in vec2 limb; in vec4 color; in float batchId; uniform float walkT; uniform vec3 walkFwd;
out vec3 v_positionEC; out vec3 v_normalEC; out vec2 v_st; out vec4 v_color; out vec3 v_upEC;
void main() { vec4 p = czm_computePosition(); vec3 up = normalize(position3DHigh + position3DLow); float a = walkT + color.a * 6.2832, sw = sin(a), bend = max(0.0, sign(limb.y) * cos(a)) * abs(limb.y);
  p.xyz += walkFwd * (limb.x * sw - bend * 0.85) + up * (bend * 0.3 + 0.018 * abs(cos(a)) - abs(limb.x * sw) * 0.12);
  v_positionEC = (czm_modelViewRelativeToEye * p).xyz; v_normalEC = czm_normal * normal; v_st = st; v_color = color; v_upEC = czm_normal * up; gl_Position = czm_modelViewProjectionRelativeToEye * p; }`;
export function walkLook(life, fwd) {
  const a = new C.Appearance({ material: life.material, translucent: false, closed: false, vertexShaderSource: VSWALK, fragmentShaderSource: life.fragmentShaderSource, renderState: { depthTest: { enabled: true }, cull: { enabled: false } } });
  a.uniforms = { walkT: 0, walkFwd: new C.Cartesian3(...fwd) }; return a;
}

// soft shadows laid on the ground (st.x: how dark), drawn after the ground and over it
export function shadeLook() {
  const material = new C.Material({ translucent: true, fabric: { type: 'CityShade' + (cityLook.n = (cityLook.n || 0) + 1), uniforms: { tone: new C.Color(0.05, 0.05, 0.07, 0.42) }, source: 'uniform vec4 tone; czm_material czm_getMaterial(czm_materialInput m) { czm_material q = czm_getDefaultMaterial(m); q.diffuse = tone.rgb; q.alpha = tone.a; return q; }' } });
  return new C.Appearance({ material, translucent: true, closed: false, renderState: { depthTest: { enabled: true }, depthMask: false, cull: { enabled: false }, blending: C.BlendingState.ALPHA_BLEND },
    vertexShaderSource: `in vec3 position3DHigh; in vec3 position3DLow; in vec3 normal; in vec2 st; in float batchId; out float v_d; out float v_z; void main() { vec4 p = czm_computePosition(); v_d = st.x; v_z = -(czm_modelViewRelativeToEye * p).z; gl_Position = czm_modelViewProjectionRelativeToEye * p; }`,
    fragmentShaderSource: `in float v_d; in float v_z; void main() { czm_materialInput mi; czm_material q = czm_getMaterial(mi); out_FragColor = vec4(q.diffuse, q.alpha * smoothstep(0.0, 1.0, v_d) * (1.0 - smoothstep(120.0, 220.0, v_z))); }` });
}

// the river (and the parks' lakes): rolling ripples, the sky's reflection growing towards the horizon, sun glitter. The
// surface's st are metres / 1000. tone: the water's own colour (the Thames: grey-green).
export function waterLook(tone = [0.17, 0.21, 0.17]) {
  const material = new C.Material({ translucent: false, fabric: { type: 'CityWater' + (cityLook.n = (cityLook.n || 0) + 1), uniforms: { tone: new C.Color(...tone, 1) }, source: 'uniform vec4 tone; czm_material czm_getMaterial(czm_materialInput m) { czm_material q = czm_getDefaultMaterial(m); q.diffuse = tone.rgb; return q; }' } });
  return new C.Appearance({ material, translucent: false, closed: false, renderState: { depthTest: { enabled: true }, cull: { enabled: false } },
    vertexShaderSource: `in vec3 position3DHigh; in vec3 position3DLow; in vec3 normal; in vec2 st; in float batchId; out vec3 v_positionEC; out vec2 v_m; out vec3 v_up; out vec3 v_east; out vec3 v_north;
void main() { vec4 p = czm_computePosition(); v_positionEC = (czm_modelViewRelativeToEye * p).xyz; v_m = st; vec3 u = normalize(position3DHigh + position3DLow), e = normalize(vec3(-u.y, u.x, 0.0)); v_up = czm_normal * u; v_east = czm_normal * e; v_north = czm_normal * cross(u, e); gl_Position = czm_modelViewProjectionRelativeToEye * p; }`,
    fragmentShaderSource: `in vec3 v_positionEC; in vec2 v_m; in vec3 v_up; in vec3 v_east; in vec3 v_north;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 ns(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f); i = mod(i, 512.0); float a = h21(i), b = h21(i + vec2(1, 0)), c = h21(i + vec2(0, 1)), d = h21(i + vec2(1, 1)); return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx)); }
void main() { vec2 m = v_m * 1000.0; float t = czm_frameNumber / 60.0, d = length(v_positionEC); vec2 g = vec2(0.0); float amp = 0.075;
  g += ns(m * 0.16 + vec2(t * 0.10, t * 0.05)).yz * 0.10; g += ns(m * 0.55 + vec2(-t * 0.22, t * 0.16)).yz * 0.13; g += ns(m * 1.7 + vec2(t * 0.5, -t * 0.35)).yz * 0.12 * exp(-d * 0.006); g += ns(m * 4.6 + vec2(-t * 0.9, t * 0.7)).yz * 0.09 * exp(-d * 0.03); g *= mix(1.0, 0.35, clamp(d / 900.0, 0.0, 1.0));
  vec3 up = normalize(v_up), n = normalize(up - normalize(v_east) * g.x - normalize(v_north) * g.y), e = -normalize(v_positionEC), r = reflect(-e, n); float ru = max(0.02, dot(r, up)), fr = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(n, e)), 5.0); fr = min(fr, 0.72);
  vec3 sky = mix(vec3(0.66, 0.76, 0.86), vec3(0.24, 0.44, 0.74), clamp(ru * 1.6, 0.0, 1.0)); float big = ns(m * 0.035 + t * 0.01).x; czm_materialInput mi; vec3 body = czm_getMaterial(mi).diffuse * (0.85 + 0.35 * big + 0.8 * max(0.0, g.x + g.y));
  vec3 o = mix(body, sky, fr); o += vec3(1.0, 0.93, 0.78) * pow(max(0.0, dot(r, czm_lightDirectionEC)), 260.0) * 1.8; o = mix(o, vec3(0.74, 0.83, 0.92), 0.55 * (1.0 - exp(-max(0.0, d - 60.0) * 0.00085))); out_FragColor = vec4(o, 1.0); }` });
}
