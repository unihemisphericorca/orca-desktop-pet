// GLSL shared by every skin, so they all swim and open their mouths the same way.
// Plain strings with no imports, which also lets them be compile-checked on their own.

// Bends one vertex: first the jaw, then the swimming wave. Nose is at +Z, up is +Y.
export const DEFORM = `
uniform float uSwim; uniform float uBend; uniform float uZMin; uniform float uZMax;
uniform float uAmp; uniform float uPhase; uniform float uSwing;
uniform float uJawOpen;     // 0 = closed, 1 = as wide as the model was made
uniform vec4 uJawLine;      // hinge z, hinge y, tip z, tip y of the line between the jaws
uniform vec3 uJawShape;     // lowest y of the jaw, angle that closes it, how far it tucks in
uniform float uTilt;        // head tilt in radians; the body stays still

vec3 deform(vec3 p) {
  // lower jaw: the models are made mouth-open, so closing rotates it up around the hinge
  float line = uJawLine.y + (uJawLine.w - uJawLine.y) * (p.z - uJawLine.x) / (uJawLine.z - uJawLine.x);
  // a jaw that tucks in also bends more gradually at the corner of the mouth
  float jaw = smoothstep(uJawLine.x - 0.012, uJawLine.x + 0.018 + uJawShape.z * 2.0, p.z)
            * (1.0 - smoothstep(line - 0.004, line + 0.004, p.y))
            * smoothstep(uJawShape.x - 0.01, uJawShape.x, p.y);
  float a = uJawShape.y * (1.0 - uJawOpen) * jaw;
  vec2 d = vec2(p.z - uJawLine.x, p.y - uJawLine.y);
  p.z = uJawLine.x + d.x * cos(a) - d.y * sin(a);
  p.y = uJawLine.y + d.y * cos(a) + d.x * sin(a);
  p.z -= uJawShape.z * (1.0 - uJawOpen) * jaw;     // closes under the upper lip, not past it

  // head tilt: only what is ahead of the neck turns, blending in so there is no crease
  float head = smoothstep(0.15, 0.36, p.z);
  float r = uTilt * head;
  vec2 q = vec2(p.x, p.y + 0.02);
  p.x = q.x * cos(r) - q.y * sin(r);
  p.y = q.x * sin(r) + q.y * cos(r) - 0.02;
  p.x -= (p.z - 0.15) * uTilt * 0.35 * head;

  // swimming: a vertical wave that grows toward the tail
  float len = uZMax - uZMin;
  float along = 1.0 - clamp((p.z - uZMin) / max(0.001, len), 0.0, 1.0);
  float amp = pow(along, 3.0);
  float k = 6.28318 / (len * 0.62);
  float w = p.z * k + uPhase;
  p.y += sin(w) * uAmp * uSwing * amp * uSwim;
  p.y -= amp * 0.15 * (1.0 - cos(w)) * uAmp * uSwing * uSwim;
  p.y += uBend * pow(along, 1.6) * 0.07;
  return p;
}
`;

// Rim glow and drifting scanlines.
export const HOLO_VERT = DEFORM + `
varying vec2 vUv; varying vec3 vNormalView; varying vec3 vView;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(deform(position), 1.0);
  vNormalView = normalize(normalMatrix * normal);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

export const HOLO_FRAG = `
uniform sampler2D uMap; uniform float uTime;
varying vec2 vUv; varying vec3 vNormalView; varying vec3 vView;
void main() {
  float lum = dot(texture2D(uMap, vUv).rgb, vec3(0.299, 0.587, 0.114));
  float rim = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vView))), 2.0);
  float scan = 0.82 + 0.18 * sin(gl_FragCoord.y * 1.1 - uTime * 3.0);
  vec3 cyan = vec3(0.20, 0.85, 1.0);
  vec3 violet = vec3(0.62, 0.45, 1.0);
  vec3 tint = mix(cyan, violet, 0.5 + 0.5 * sin(uTime * 0.4 + vUv.x * 6.0));
  vec3 colour = mix(vec3(0.0, 0.22, 0.55), vec3(0.65, 1.0, 1.0), sqrt(lum)) * scan + tint * rim;
  gl_FragColor = vec4(colour, clamp(0.62 + lum * 0.3 + rim, 0.0, 0.95));
}
`;

// ASCII art: the screen is cut into character cells, each holding a glyph picked by
// how bright the orca is there. Uses HOLO_VERT.
export const ASCII_FRAG = `
uniform sampler2D uMap; uniform sampler2D uGlyphs; uniform float uCount;
uniform vec2 uCell; uniform float uTime;
varying vec2 vUv; varying vec3 vNormalView; varying vec3 vView;
void main() {
  vec2 cell = floor(gl_FragCoord.xy / uCell);
  vec2 local = fract(gl_FragCoord.xy / uCell);
  // slightly blurred sample, so the cyan seams and specks do not break up the characters
  float lum = sqrt(dot(texture2D(uMap, vUv, 1.5).rgb, vec3(0.299, 0.587, 0.114)));
  float light = max(dot(normalize(vNormalView), vec3(-0.3, 0.8, 0.52)), 0.0);
  float level = clamp(lum * 0.95 + light * 0.3 - 0.1, 0.0, 0.999);
  // now and then a cell flickers to another character, like running code
  float noise = fract(sin(dot(cell + floor(uTime * 5.0), vec2(12.9898, 78.233))) * 43758.5453);
  float mixUp = fract(sin(dot(cell, vec2(41.3, 17.9))) * 24634.6345) - 0.5;
  float glyph = clamp(floor((level + mixUp * 0.22) * uCount), 0.0, uCount - 1.0);
  if (noise > 0.96) glyph = floor(fract(noise * 91.7) * uCount);
  float ink = texture2D(uGlyphs, vec2((glyph + local.x) / uCount, local.y)).r;
  vec3 text = mix(vec3(0.10, 0.85, 0.45), vec3(0.90, 1.0, 0.95), smoothstep(0.45, 0.85, level));
  // dark behind the black skin, paler behind the white patches, so the markings read
  float white = smoothstep(0.50, 0.70, lum);
  vec3 backing = mix(vec3(0.0, 0.05, 0.04), vec3(0.62, 0.86, 0.76), white);
  text = mix(text, vec3(0.0, 0.22, 0.14), white);
  ink = clamp(ink * 1.7, 0.0, 1.0);
  gl_FragColor = vec4(mix(backing, text, ink), mix(0.9, 1.0, ink));
}
`;

// Glowing mesh edges.
export const LINE_VERT = DEFORM + `
varying float vAlong;
void main() {
  vAlong = (position.z - uZMin) / max(0.001, uZMax - uZMin);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(deform(position), 1.0);
}
`;

export const LINE_FRAG = `
uniform float uTime;
varying float vAlong;
void main() {
  float pulse = pow(0.5 + 0.5 * sin(vAlong * 14.0 + uTime * 1.6), 6.0);
  vec3 colour = mix(vec3(0.05, 0.75, 0.95), vec3(0.70, 1.0, 1.0), pulse);
  gl_FragColor = vec4(colour, 0.7 + 0.3 * pulse);
}
`;

// Particles that make up the body.
export const DOT_VERT = DEFORM + `
attribute float seed;
uniform float uTime; uniform float uSize;
varying float vSeed; varying vec3 vColour;
attribute vec3 tone;
void main() {
  vec3 p = deform(position);
  p += 0.004 * vec3(sin(uTime * 1.7 + seed * 40.0), cos(uTime * 1.3 + seed * 70.0), sin(uTime + seed * 90.0));
  vSeed = seed;
  vColour = tone;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.7 + 0.6 * seed);
}
`;

export const DOT_FRAG = `
uniform float uTime;
varying float vSeed; varying vec3 vColour;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float twinkle = 0.8 + 0.2 * sin(uTime * 2.0 + vSeed * 50.0);
  gl_FragColor = vec4(vColour * twinkle, (1.0 - r * r) * 0.95);
}
`;

// Fading trail left behind the tail (positions are already in world space).
export const TRAIL_VERT = `
attribute float born;
uniform float uTime; uniform float uSize;
varying float vLife;
void main() {
  vLife = clamp(1.0 - (uTime - born) / 2.2, 0.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  gl_PointSize = uSize * vLife;
}
`;

export const TRAIL_FRAG = `
varying float vLife;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0 || vLife <= 0.0) discard;
  gl_FragColor = vec4(0.30, 0.85, 1.0, (1.0 - r) * vLife * 0.7);
}
`;
