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
uniform float uNod;         // head up (+) or down (-), head only
uniform float uTail;        // tail raised (+) or lowered (-), tail only
uniform float uArch;        // back arched: nose and flukes drop, the middle rises
uniform float uShape;       // 1 = reshape this model's snout and chin like a real orca's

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

  // flippers: orcas steer and balance with them, so they make small slow adjustments
  float side = sign(p.x);
  float fin = uShape * smoothstep(0.095, 0.125, abs(p.x)) * (1.0 - smoothstep(-0.12, -0.09, p.y))
            * smoothstep(0.13, 0.16, p.z) * (1.0 - smoothstep(0.29, 0.31, p.z));
  float flap = side * (0.09 * sin(uPhase * 0.5) + 0.04 * sin(uPhase * 0.23 + side)) * fin;
  vec2 f = vec2(p.x - side * 0.095, p.y + 0.13);
  p.x = side * 0.095 + f.x * cos(flap) - f.y * sin(flap);
  p.y = -0.13 + f.y * cos(flap) + f.x * sin(flap);

  // real orcas have a blunt, rounded head with no beak and a chin that tapers smoothly.
  // Both are measured from the line where the shut lips meet.
  float lips = -0.045;
  float nose = uShape * smoothstep(0.34, 0.50, p.z);
  if (p.y > lips) p.y = lips + (p.y - lips) * (1.0 + 0.20 * nose);
  float chin = uShape * smoothstep(0.29, 0.41, p.z) * (1.0 - smoothstep(0.43, 0.49, p.z))
             * (1.0 - smoothstep(0.09, 0.11, abs(p.x)));        // leaves the flippers alone
  if (p.y < lips) p.y = lips + (p.y - lips) * (1.0 - 0.30 * chin);
  p.x *= 1.0 + 0.30 * nose;
  p.z -= uShape * 0.22 * max(0.0, p.z - 0.465);                 // shortens the pointed tip

  // head tilt: only what is ahead of the neck turns, blending in so there is no crease
  float head = smoothstep(0.15, 0.36, p.z);
  float r = uTilt * head;
  vec2 q = vec2(p.x, p.y + 0.02);
  p.x = q.x * cos(r) - q.y * sin(r);
  p.y = q.x * sin(r) + q.y * cos(r) - 0.02;
  p.x -= (p.z - 0.15) * uTilt * 0.35 * head;

  // nod: the head alone lifts or drops, hinged at the neck
  float n = uNod * head;
  vec2 h = vec2(p.z - 0.15, p.y + 0.02);
  p.z = 0.15 + h.x * cos(n) - h.y * sin(n);
  p.y = h.y * cos(n) + h.x * sin(n) - 0.02;

  // tail: only the part behind the belly bends, more toward the flukes
  float t = uTail * (1.0 - smoothstep(-0.36, -0.06, p.z));
  vec2 e = vec2(p.z + 0.12, p.y);
  p.z = -0.12 + e.x * cos(t) + e.y * sin(t);
  p.y = e.y * cos(t) - e.x * sin(t);

  // swimming, as measured on real orcas: an up-and-down (never side to side) wave that is
  // largest at the flukes, about a fifth of body length from top to bottom, while the head
  // answers with a much smaller movement of its own
  float len = uZMax - uZMin;
  float along = 1.0 - clamp((p.z - uZMin) / max(0.001, len), 0.0, 1.0);
  float amp = pow(along, 3.0);
  float k = 6.28318 / (len * 0.95);
  float w = p.z * k + uPhase;
  p.y += sin(w) * uAmp * uSwing * amp * uSwim;
  p.y -= amp * 0.15 * (1.0 - cos(w)) * uAmp * uSwing * uSwim;
  p.y += sin(uZMax * k + uPhase) * uAmp * uSwing * uSwim * 0.18 * smoothstep(0.05, 0.45, p.z);
  p.y += uArch * (0.35 - 4.0 * p.z * p.z);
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

// Blown glass: clear in the middle, bright at the edges, with hard glints. Her white markings
// are frosted so she still reads as an orca. Uses HOLO_VERT. (The desktop behind cannot be
// bent through her: a transparent window never sees what is under it.)
export const GLASS_FRAG = `
uniform sampler2D uMap; uniform float uTime;
varying vec2 vUv; varying vec3 vNormalView; varying vec3 vView;
void main() {
  vec3 n = normalize(vNormalView);
  vec3 v = normalize(vView);
  float edge = pow(1.0 - abs(dot(n, v)), 2.0);
  vec3 r = reflect(-v, n);
  float glint = pow(max(dot(r, normalize(vec3(0.35, 0.75, 0.55))), 0.0), 48.0)
              + 0.5 * pow(max(dot(r, normalize(vec3(-0.75, 0.15, 0.45))), 0.0), 22.0);
  float sky = smoothstep(-0.3, 0.9, r.y);
  float streak = smoothstep(0.07, 0.0, abs(r.y - 0.42 - 0.03 * sin(uTime * 0.6)));
  float lum = dot(texture2D(uMap, vUv).rgb, vec3(0.299, 0.587, 0.114));
  float frost = smoothstep(0.22, 0.50, lum);

  vec3 colour = mix(vec3(0.01, 0.17, 0.42), vec3(0.93, 0.98, 1.0), frost);
  // thick glass at the rim: deep blue just inside, a bright line right at the edge
  colour = mix(colour, vec3(0.05, 0.45, 0.80), smoothstep(0.15, 0.55, edge) * (1.0 - frost * 0.7));
  colour = mix(colour, vec3(0.70, 0.94, 1.0), smoothstep(0.62, 0.95, edge));
  colour += sky * 0.10 + streak * 0.28 + glint;
  // a faint rainbow where the light skims the surface
  colour += 0.10 * edge * cos(6.28318 * (edge * 1.4 + vec3(0.0, 0.33, 0.67)));
  float alpha = 0.48 + frost * 0.42 + edge * 0.55 + streak * 0.20 + glint;
  gl_FragColor = vec4(colour, clamp(alpha, 0.0, 0.96));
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
