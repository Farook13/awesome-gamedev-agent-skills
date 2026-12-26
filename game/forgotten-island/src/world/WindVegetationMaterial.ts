import { Scene, ShaderMaterial, Texture, Vector3, Color3 } from "@babylonjs/core";

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
attribute float phase;

uniform mat4 view;
uniform mat4 viewProjection;
uniform float time;
uniform float windStrength;

varying vec2 vUV;
varying vec3 vNormal;
varying float vHeightFactor;
varying float vViewDepth;

void main(void) {
    mat4 finalWorld = mat4(world0, world1, world2, world3);
    vec3 pos = position;
    float heightFactor = clamp(pos.y / 6.0, 0.0, 1.0);
    float sway = sin(time * 1.4 + phase + pos.y * 0.5) * windStrength * heightFactor;
    float sway2 = cos(time * 0.9 + phase * 1.7) * windStrength * 0.5 * heightFactor;
    pos.x += sway;
    pos.z += sway2;
    vec4 worldPos = finalWorld * vec4(pos, 1.0);
    gl_Position = viewProjection * worldPos;
    vUV = uv;
    vNormal = normalize((finalWorld * vec4(normal, 0.0)).xyz);
    vHeightFactor = heightFactor;
    vViewDepth = length((view * worldPos).xyz);
}
`;

const fragmentSource = `
precision highp float;
varying vec2 vUV;
varying vec3 vNormal;
varying float vHeightFactor;

uniform sampler2D diffuseSampler;
uniform vec3 sunDirection;
uniform vec3 sunColor;
uniform vec3 ambientColor;
uniform vec3 fogColor;
uniform float fogDensity;

varying float vViewDepth;

void main(void) {
    vec3 n = normalize(vNormal);
    float ndl = max(dot(n, -sunDirection), 0.15);
    vec4 texColor = texture2D(diffuseSampler, vUV);
    if (texColor.a < 0.3) discard;
    vec3 lit = texColor.rgb * (ambientColor + sunColor * ndl);
    // Same exponential-squared haze the terrain uses, so palms do not pop
    // against a fogged hillside in the distance.
    float fogFactor = 1.0 - exp(-pow(vViewDepth * fogDensity, 2.0));
    lit = mix(lit, fogColor, clamp(fogFactor, 0.0, 0.92));
    gl_FragColor = vec4(lit, 1.0);
}
`;

/**
 * Shared shader material for all wind-animated vegetation (trees, bushes,
 * grass). Sway amount increases with local vertex height so trunks stay
 * rooted while canopies/blades flex, using thin-instance attributes so a
 * single draw call can animate thousands of plants with per-plant phase
 * offsets (no two plants swaying perfectly in sync).
 */
export function createWindVegetationMaterial(scene: Scene, name: string, diffuseTexture: Texture, windStrength = 0.12): ShaderMaterial {
    const mat = new ShaderMaterial(
        name,
        scene,
        { vertexSource, fragmentSource },
        {
            attributes: ["position", "normal", "uv", "world0", "world1", "world2", "world3", "phase"],
            uniforms: [
                "view",
                "viewProjection",
                "time",
                "windStrength",
                "sunDirection",
                "sunColor",
                "ambientColor",
                "fogColor",
                "fogDensity",
            ],
            samplers: ["diffuseSampler"],
            needAlphaBlending: false,
        }
    );
    mat.setTexture("diffuseSampler", diffuseTexture);
    mat.setFloat("time", 0);
    mat.setFloat("windStrength", windStrength);
    mat.setVector3("sunDirection", new Vector3(0, -1, 0));
    mat.setColor3("sunColor", new Color3(1, 1, 1));
    mat.setColor3("ambientColor", new Color3(0.4, 0.4, 0.4));
    mat.setColor3("fogColor", new Color3(0.82, 0.78, 0.72));
    mat.setFloat("fogDensity", 0.003);
    mat.backFaceCulling = false;
    return mat;
}
