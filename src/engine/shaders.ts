export const vertexShaderSource = `
  attribute vec2 a_position;
  attribute vec2 a_texCoord;
  varying vec2 v_texCoord;
  
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
    // Flip Y-axis since WebGL textures have 0,0 at bottom left, but DOM images have 0,0 at top left.
    v_texCoord = vec2(a_texCoord.x, 1.0 - a_texCoord.y);
  }
`;

// Helper for noise and random
const commonGLSL = `
  precision highp float;
  varying vec2 v_texCoord;
  uniform sampler2D u_image;
  uniform float u_time;
  uniform float u_intensity;
  
  // Random noise function
  float rand(vec2 co){
      return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);
  }
  
  // Overlay blend mode
  float blendOverlay(float base, float blend) {
      return base < 0.5 ? (2.0 * base * blend) : (1.0 - 2.0 * (1.0 - base) * (1.0 - blend));
  }
  vec3 blendOverlay(vec3 base, vec3 blend) {
      return vec3(blendOverlay(base.r, blend.r), blendOverlay(base.g, blend.g), blendOverlay(base.b, blend.b));
  }
  
  // Vignette helper
  float vignette(vec2 uv, float strength) {
      vec2 center = uv - 0.5;
      float dist = length(center);
      return smoothstep(0.8, 0.2, dist * strength);
  }
`;

export const normalShader = `
  ${commonGLSL}
  void main() {
    gl_FragColor = texture2D(u_image, v_texCoord);
  }
`;

export const cinematicWarmShader = `
  ${commonGLSL}
  void main() {
    vec4 color = texture2D(u_image, v_texCoord);
    
    // Warm highlights, teal shadows
    vec3 highlights = vec3(1.0, 0.9, 0.8);
    vec3 shadows = vec3(0.1, 0.2, 0.3);
    
    float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    vec3 graded = mix(shadows, highlights, lum);
    
    // Blend with original based on luminance to keep detail, but push colors
    vec3 blended = mix(color.rgb, graded * color.rgb * 1.5, 0.6); // Push orange/teal
    
    // Crushed blacks, lifted contrast
    blended = pow(blended, vec3(1.1));
    blended = smoothstep(vec3(0.05), vec3(0.95), blended);
    
    // Vignette
    float vig = vignette(v_texCoord, 1.2);
    blended *= mix(1.0, vig, 0.6);
    
    // Film grain (time-varying)
    float noise = rand(v_texCoord * u_time) * 0.15;
    blended = blendOverlay(blended, vec3(0.5 + noise));
    
    // Halation/Glow
    if(lum > 0.8) {
      blended += vec3(0.1, 0.05, 0.0) * (lum - 0.8) * 5.0;
    }
    
    // Flicker
    float flicker = 1.0 + (rand(vec2(u_time, 0.0)) - 0.5) * 0.03;
    blended *= flicker;
    
    vec3 finalColor = mix(color.rgb, blended, u_intensity);
    gl_FragColor = vec4(finalColor, color.a);
  }
`;

export const vhsShader = `
  ${commonGLSL}
  void main() {
    // Chromatic aberration
    float offset = 0.003 * u_intensity;
    float r = texture2D(u_image, v_texCoord + vec2(offset, 0.0)).r;
    float g = texture2D(u_image, v_texCoord).g;
    float b = texture2D(u_image, v_texCoord - vec2(offset, 0.0)).b;
    
    vec3 col = vec3(r, g, b);
    
    // Scanlines
    float scanline = sin(v_texCoord.y * 800.0 + u_time * 10.0) * 0.04;
    col -= scanline;
    
    // Oversaturated reds
    col.r *= 1.1;
    
    vec4 orig = texture2D(u_image, v_texCoord);
    gl_FragColor = vec4(mix(orig.rgb, col, u_intensity), orig.a);
  }
`;

export const vintageFilmShader = `
  ${commonGLSL}
  void main() {
    vec4 color = texture2D(u_image, v_texCoord);
    
    // Sepia tint
    vec3 sepia = vec3(1.2, 1.0, 0.8) * dot(color.rgb, vec3(0.299, 0.587, 0.114));
    
    // Faded blacks
    vec3 faded = mix(sepia, vec3(1.0), 0.1);
    faded = faded * 0.9 + 0.1;
    
    // Light leak
    float leak = sin(v_texCoord.x * 5.0 + u_time + sin(u_time)) * 0.5 + 0.5;
    leak *= sin(v_texCoord.y * 2.0 - u_time) * 0.5 + 0.5;
    vec3 leakColor = vec3(1.0, 0.6, 0.2) * leak * 0.4;
    
    faded += leakColor;
    
    // Dust/Scratch
    float scratch = rand(vec2(v_texCoord.x, floor(u_time * 10.0))) > 0.99 ? 0.2 : 0.0;
    faded += scratch;
    
    gl_FragColor = vec4(mix(color.rgb, faded, u_intensity), color.a);
  }
`;

export const moodyBwShader = `
  ${commonGLSL}
  void main() {
    vec4 color = texture2D(u_image, v_texCoord);
    float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    
    // High contrast
    float contrast = 1.5;
    float l = (lum - 0.5) * contrast + 0.5;
    
    vec3 bw = vec3(l);
    
    // Vignette
    float vig = vignette(v_texCoord, 1.5);
    bw *= mix(1.0, vig, 0.8);
    
    // Grain
    float noise = rand(v_texCoord * u_time) * 0.1;
    bw += noise;
    
    gl_FragColor = vec4(mix(color.rgb, bw, u_intensity), color.a);
  }
`;

export const dreamyPastelShader = `
  ${commonGLSL}
  void main() {
    vec4 color = texture2D(u_image, v_texCoord);
    
    // Lift shadows, lower contrast
    vec3 pastel = (color.rgb - 0.5) * 0.8 + 0.5;
    pastel += vec3(0.1, 0.1, 0.2); 
    
    float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    float bloom = smoothstep(0.6, 1.0, lum) * 0.2;
    pastel += bloom;
    
    pastel += rand(v_texCoord * u_time) * 0.05;
    
    gl_FragColor = vec4(mix(color.rgb, pastel, u_intensity), color.a);
  }
`;

export const vibrantPopShader = `
  ${commonGLSL}
  void main() {
    vec4 color = texture2D(u_image, v_texCoord);
    
    float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    vec3 vibrant = mix(vec3(lum), color.rgb, 1.5);
    
    vibrant = (vibrant - 0.5) * 1.2 + 0.5;
    
    gl_FragColor = vec4(mix(color.rgb, vibrant, u_intensity), color.a);
  }
`;

export const goldenHourShader = `
  ${commonGLSL}
  void main() {
    vec4 color = texture2D(u_image, v_texCoord);
    
    vec3 gold = vec3(1.2, 1.05, 0.8);
    vec3 tinted = color.rgb * gold;
    
    float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    tinted += vec3(0.2, 0.1, 0.0) * smoothstep(0.5, 1.0, lum);
    
    float vig = vignette(v_texCoord, 1.0);
    tinted *= mix(1.0, vig, 0.4);
    
    gl_FragColor = vec4(mix(color.rgb, tinted, u_intensity), color.a);
  }
`;

export const coldCyberpunkShader = `
  ${commonGLSL}
  void main() {
    vec4 color = texture2D(u_image, v_texCoord);
    
    float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    
    vec3 shadows = vec3(0.0, 0.0, 0.3);
    vec3 highlights = vec3(0.0, 0.8, 1.0);
    
    vec3 graded = mix(shadows, highlights, lum);
    vec3 tinted = mix(color.rgb, graded, 0.5);
    
    tinted = (tinted - 0.5) * 1.3 + 0.5;
    
    float offset = 0.005;
    float r = texture2D(u_image, v_texCoord + vec2(offset, 0.0)).r;
    float b = texture2D(u_image, v_texCoord - vec2(offset, 0.0)).b;
    tinted.r = mix(tinted.r, r, 0.5);
    tinted.b = mix(tinted.b, b, 0.5);
    
    gl_FragColor = vec4(mix(color.rgb, tinted, u_intensity), color.a);
  }
`;

export const filterShaders: Record<string, string> = {
  'Normal': normalShader,
  'Cinematic Warm': cinematicWarmShader,
  'VHS Retro': vhsShader,
  'Vintage Film': vintageFilmShader,
  'Moody B&W': moodyBwShader,
  'Dreamy Pastel': dreamyPastelShader,
  'Vibrant Pop': vibrantPopShader,
  'Golden Hour': goldenHourShader,
  'Cold Cyberpunk': coldCyberpunkShader,
};
