import { Color3, Mesh, MeshBuilder, Scene, ShaderMaterial, Vector3 } from "@babylonjs/core";

const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main(void) {
    vDir = position;
    gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

/**
 * Procedural golden-hour sky dome.
 *
 * A shader (rather than a physically-based scattering model) because it gives
 * direct art control over the look the reference screenshot has: a warm haze
 * band on the horizon, a deep blue zenith, a low sun with a wide glow and
 * soft wind-blown cloud banks. The dome follows the camera and is never
 * depth-written, so it always reads as "infinitely far away".
 */
const fragmentSource = `
precision highp float;
varying vec3 vDir;

uniform vec3 sunDirection;   // direction *towards* the sun
uniform vec3 zenithColor;
uniform vec3 horizonColor;
uniform vec3 hazeColor;
uniform vec3 sunColor;
uniform vec3 groundColor;
uniform float time;
uniform float sunDiscStrength;
uniform float cloudAmount;
uniform float hazeStrength;

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p *= 2.02;
        a *= 0.5;
    }
    return v;
}

void main(void) {
    vec3 dir = normalize(vDir);
    float y = clamp(dir.y, -0.2, 1.0);

    // Vertical gradient: warm near the horizon, cool overhead.
    float t = pow(clamp(y, 0.0, 1.0), 0.55);
    vec3 sky = mix(horizonColor, zenithColor, t);

    // Below the horizon fade into the sea/ground tint (never really visible,
    // but keeps the dome coherent when the camera looks down a cliff).
    sky = mix(groundColor, sky, smoothstep(-0.12, 0.02, dir.y));

    // Sun: tight disc plus a wide, soft glow that bleeds into the haze band.
    float sunDot = max(dot(dir, normalize(sunDirection)), 0.0);
    float disc = smoothstep(0.9985, 0.9995, sunDot) * sunDiscStrength;
    float glow = pow(sunDot, 6.0) * 0.55 + pow(sunDot, 42.0) * 0.5;
    sky += sunColor * glow * (0.35 + 0.65 * smoothstep(-0.05, 0.35, dir.y));
    sky += vec3(1.0, 0.96, 0.86) * disc * 3.4;

    // Horizon haze: thick warm band, strongest opposite the sun.
    float horizonBand = exp(-abs(dir.y) * 7.0);
    sky = mix(sky, hazeColor, horizonBand * hazeStrength * (0.65 + 0.35 * (1.0 - sunDot)));

    // Cloud banks: fbm projected on the dome, drifting with time.
    vec2 cloudUV = dir.xz / max(0.12, dir.y + 0.22);
    float clouds = fbm(cloudUV * 1.35 + vec2(time * 0.006, time * 0.002));
    clouds = smoothstep(0.48, 0.86, clouds);
    clouds *= smoothstep(0.015, 0.22, dir.y) * cloudAmount;
    vec3 cloudLit = mix(vec3(0.62, 0.6, 0.62), sunColor * 1.05, pow(sunDot, 2.0));
    sky = mix(sky, cloudLit, clouds * 0.72);

    // Gentle dithering to keep the big gradients from banding on 8-bit output.
    float dither = (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(sky + dither, 1.0);
}
`;

export class SkySystem {
    public readonly mesh: Mesh;
    public readonly material: ShaderMaterial;

    constructor(private scene: Scene) {
        this.mesh = MeshBuilder.CreateSphere(
            "skyDome",
            { diameter: 4200, segments: 24, sideOrientation: Mesh.BACKSIDE },
            scene
        );
        this.mesh.isPickable = false;
        this.mesh.infiniteDistance = true;
        this.mesh.renderingGroupId = 0;

        const mat = new ShaderMaterial(
            "skyMaterial",
            scene,
            { vertexSource, fragmentSource },
            {
                attributes: ["position"],
                uniforms: [
                    "worldViewProjection",
                    "sunDirection",
                    "zenithColor",
                    "horizonColor",
                    "hazeColor",
                    "sunColor",
                    "groundColor",
                    "time",
                    "sunDiscStrength",
                    "cloudAmount",
                    "hazeStrength",
                ],
            }
        );
        mat.backFaceCulling = false;
        mat.disableDepthWrite = true;
        mat.setVector3("sunDirection", new Vector3(0, 1, 0));
        mat.setColor3("zenithColor", new Color3(0.16, 0.37, 0.62));
        mat.setColor3("horizonColor", new Color3(0.95, 0.72, 0.45));
        mat.setColor3("hazeColor", new Color3(0.98, 0.82, 0.62));
        mat.setColor3("sunColor", new Color3(1.0, 0.78, 0.45));
        mat.setColor3("groundColor", new Color3(0.18, 0.24, 0.28));
        mat.setFloat("time", 0);
        mat.setFloat("sunDiscStrength", 1);
        mat.setFloat("cloudAmount", 0.75);
        mat.setFloat("hazeStrength", 0.55);

        this.mesh.material = mat;
        this.material = mat;
    }

    public setTime(seconds: number): void {
        this.material.setFloat("time", seconds);
    }

    public setSunDirection(dir: Vector3): void {
        this.material.setVector3("sunDirection", dir);
    }

    public dispose(): void {
        this.mesh.dispose();
    }
}
