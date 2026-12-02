import Phaser from 'phaser';
/**
 * Custom WebGL post-process: colour grading (lift/gamma tint, contrast, saturation), vignette, film grain,
 * light rays from a screen-space light position and a radial shockwave distortion triggered by big hits.
 */
const frag = `
precision mediump float;
uniform sampler2D uMainSampler; uniform float uTime; uniform vec2 uLight; uniform float uRays; uniform vec3 uTint; uniform vec3 uWave; uniform float uSat; uniform vec2 uRes;
varying vec2 outTexCoord;
void main(){
  vec2 uv = outTexCoord;
  if (uWave.z > 0.0) { vec2 d = uv - uWave.xy; d.x *= uRes.x / uRes.y; float dist = length(d); float r = (1.0 - uWave.z) * 0.6; float w = 0.06; float k = smoothstep(r - w, r, dist) * (1.0 - smoothstep(r, r + w, dist)); uv -= normalize(d + 1e-5) * k * 0.025 * uWave.z * vec2(uRes.y / uRes.x, 1.0); }
  vec4 c = texture2D(uMainSampler, uv);
  if (uRays > 0.0) { vec2 dir = (uv - uLight) / 28.0; vec2 p = uv; float decay = 1.0; vec3 acc = vec3(0.0); for (int i = 0; i < 28; i++) { p -= dir; vec3 s = texture2D(uMainSampler, p).rgb; acc += max(s - 0.72, 0.0) * decay; decay *= 0.94; } c.rgb += acc * uRays * 0.18; }
  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114)); c.rgb = mix(vec3(l), c.rgb, uSat);
  c.rgb = (c.rgb - 0.5) * 1.08 + 0.5; c.rgb *= mix(vec3(1.0), uTint, 0.25);
  vec2 v = outTexCoord - 0.5; c.rgb *= 1.0 - dot(v, v) * 0.9;
  float n = fract(sin(dot(outTexCoord * uRes + uTime, vec2(12.9898, 78.233))) * 43758.5453); c.rgb += (n - 0.5) * 0.035;
  gl_FragColor = vec4(c.rgb, 1.0);
}`;
export class GradePipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
    light = new Phaser.Math.Vector2(0.6, 0.25); rays = 0.6; tint = [1, 1, 1]; wave = [0.5, 0.5, 0]; sat = 1.1;
    constructor(game: Phaser.Game) { super({ game, name: 'Grade', fragShader: frag }); }
    onPreRender() {
        this.set1f('uTime', this.game.loop.time / 1000); this.set2f('uLight', this.light.x, 1 - this.light.y); this.set1f('uRays', this.rays);
        this.set3f('uTint', this.tint[0], this.tint[1], this.tint[2]); this.set3f('uWave', this.wave[0], 1 - this.wave[1], this.wave[2]); this.set1f('uSat', this.sat); this.set2f('uRes', this.renderer.width, this.renderer.height);
    }
}
