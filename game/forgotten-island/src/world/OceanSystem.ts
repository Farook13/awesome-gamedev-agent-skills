import { Color3, Mesh, MeshBuilder, Scene, ShaderMaterial, Vector3 } from "@babylonjs/core";
import { WorldConfig } from "@/core/Config";
import { IslandHeightmap } from "./IslandHeightmap";

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute float shore;

uniform mat4 world;
uniform mat4 viewProjection;
uniform float time;

varying vec3 vWorld;
varying vec3 vNormal;
varying float vDepth;

void main(void) {
    vec3 p = position;
    // Depth of the sea floor below this vertex: 0 at the waterline, deeper offshore.
    float d = shore;
    float amp = mix(0.035, 0.5, smoothstep(0.0, 5.0, d));

    float w1 = sin(p.x * 0.33 + time * 1.15);
    float w2 = sin(p.z * 0.27 - time * 0.95 + p.x * 0.11);
    float w3 = sin((p.x + p.z) * 0.11 + time * 0.55);
    p.y += (w1 + w2) * 0.5 * amp + w3 * 0.55 * amp;

    float dx = cos(p.x * 0.33 + time * 1.15) * 0.33 * 0.5 * amp
             + cos((p.x + p.z) * 0.11 + time * 0.55) * 0.11 * 0.55 * amp;
    float dz = cos(p.z * 0.27 - time * 0.95 + p.x * 0.11) * 0.27 * 0.5 * amp
             + cos((p.x + p.z) * 0.11 + time * 0.55) * 0.11 * 0.55 * amp;

    vNormal = normalize(vec3(-dx, 1.0, -dz));
    vec4 wp = world * vec4(p, 1.0);
    vWorld = wp.xyz;
    vDepth = d;
    gl_Position = viewProjection * wp;
}
`;

const fragmentSource = `
precision highp float;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDepth;

uniform vec3 cameraPosition;
uniform vec3 sunDirection;
uniform vec3 sunColor;
uniform vec3 shallowColor;
uniform vec3 midColor;
uniform vec3 deepColor;
uniform vec3 foamColor;
uniform vec3 skyColor;
uniform float time;
uniform float roughness;

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main(void) {
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(vNormal);

    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
    float depthMix = smoothstep(0.0, 3.2, vDepth);
    float deepMix = smoothstep(2.5, 9.0, vDepth);

    // Caribbean gradient: pale turquoise over sand, teal mid, deep blue offshore.
    vec3 base = mix(shallowColor, midColor, depthMix);
    base = mix(base, deepColor, deepMix);

    // Sky reflection (cheap analytic reflection; keeps the horizon colour).
    vec3 reflection = mix(skyColor * 0.85, skyColor, 0.35);
    vec3 color = mix(base, reflection, clamp(0.1 + fresnel * 0.8, 0.0, 0.92));

    // Sun glitter: a tight specular lobe over ripples.
    vec3 H = normalize(normalize(sunDirection) + V);
    float ndh = max(dot(N, H), 0.0);
    float glint = pow(ndh, 260.0) * 2.6 + pow(ndh, 22.0) * 0.12;
    color += sunColor * glint;

    // Shore foam: a soft band hugging the waterline plus two rolling wave lines.
    float n = noise(vec2(vWorld.x * 0.6 + time * 0.25, vWorld.z * 0.6 - time * 0.2));
    float shoreFoam = (1.0 - smoothstep(0.0, 0.9, vDepth)) * smoothstep(0.25, 0.75, n + 0.35);
    float waveLine = 0.55 + 0.35 * sin(time * 0.8 + vWorld.x * 0.16 + vWorld.z * 0.1);
    float rolling = (1.0 - smoothstep(0.0, 0.22, abs(vDepth - waveLine))) * 0.5;
    float foam = clamp(shoreFoam + rolling * (1.0 - smoothstep(0.2, 2.2, vDepth)), 0.0, 0.9);
    color = mix(color, foamColor, foam);

    // Fade to the haze colour at the horizon so the sea has no visible edge.
    float dist = length(cameraPosition - vWorld);
    float horizon = smoothstep(500.0, 2100.0, dist);
    color = mix(color, skyColor, horizon);

    float alpha = mix(0.62, 0.96, depthMix);
    alpha = mix(alpha, 1.0, horizon);
    alpha = mix(alpha, 0.92, foam);
    gl_FragColor = vec4(color, alpha);
}
`;

/**
 * Custom-shader ocean.
 *
 * Babylon's WaterMaterial gives mirror reflections but always reads as a flat
 * tinted plane. This one is built for the reference look instead: a per-vertex
 * sea-floor depth attribute drives the turquoise-to-deep-blue gradient, shore
 * foam rolls in as animated bands, the low sun lays a glitter path across the
 * surface, and the far edge dissolves into the same haze as the sky.
 */
export class OceanSystem {
    public readonly mesh: Mesh;
    public readonly material: ShaderMaterial;
    private time = 0;

    constructor(private scene: Scene, private reflectionMeshes: Mesh[] = [], private heightmap?: IslandHeightmap) {
        const size = WorldConfig.terrainSize * 5;
        const subdivisions = 180;
        this.mesh = MeshBuilder.CreateGround("ocean", { width: size, height: size, subdivisions }, scene);
        this.mesh.position.y = WorldConfig.seaLevel;
        this.mesh.isPickable = false;

        // Bake sea-floor depth per vertex so the shader knows where the beach is.
        const positions = this.mesh.getVerticesData("position");
        if (positions) {
            const depths = new Float32Array(positions.length / 3);
            for (let i = 0; i < depths.length; i++) {
                const x = positions[i * 3];
                const z = positions[i * 3 + 2];
                const ground = this.heightmap ? this.heightmap.getHeight(x, z) : -4;
                depths[i] = Math.max(0, Math.min(12, WorldConfig.seaLevel - ground));
            }
            this.mesh.setVerticesData("shore", depths, false, 1);
        }

        const mat = new ShaderMaterial(
            "oceanMaterial",
            scene,
            {
                vertexSource,
                fragmentSource,
                // `shaderLanguage` defaults to GLSL; the attribute list must match the mesh buffers.
            },
            {
                attributes: ["position", "normal", "uv", "shore"],
                uniforms: [
                    "world",
                    "viewProjection",
                    "time",
                    "cameraPosition",
                    "sunDirection",
                    "sunColor",
                    "shallowColor",
                    "midColor",
                    "deepColor",
                    "foamColor",
                    "skyColor",
                    "roughness",
                ],
                needAlphaBlending: true,
            }
        );

        mat.backFaceCulling = false;
        mat.alpha = 0.98;
        mat.setFloat("time", 0);
        mat.setColor3("shallowColor", new Color3(0.38, 0.78, 0.72));
        mat.setColor3("midColor", new Color3(0.08, 0.46, 0.52));
        mat.setColor3("deepColor", new Color3(0.02, 0.14, 0.3));
        mat.setColor3("foamColor", new Color3(0.94, 0.96, 0.93));
        mat.setColor3("skyColor", new Color3(0.74, 0.82, 0.86));
        mat.setColor3("sunColor", new Color3(1.0, 0.86, 0.62));
        mat.setVector3("sunDirection", new Vector3(0, 0.3, 1));
        mat.setFloat("roughness", 0.2);

        this.mesh.material = mat;
        this.material = mat;

        scene.onBeforeRenderObservable.add(() => {
            this.time += scene.getEngine().getDeltaTime() / 1000;
            mat.setFloat("time", this.time);
        });
    }

    /** Keeps the old WaterMaterial-era API working (no-op now). */
    public addToReflectionList(_mesh: Mesh): void {
        /* analytic reflections; nothing to register */
    }

    public setSun(directionTowardsSun: Vector3, color: Color3, skyColor?: Color3): void {
        this.material.setVector3("sunDirection", directionTowardsSun);
        this.material.setColor3("sunColor", color);
        if (skyColor) this.material.setColor3("skyColor", skyColor);
    }

    public get seaLevel(): number {
        return WorldConfig.seaLevel;
    }

    public isUnderwater(position: Vector3): boolean {
        return position.y < WorldConfig.seaLevel;
    }

    public dispose(): void {
        this.mesh.dispose();
    }
}
