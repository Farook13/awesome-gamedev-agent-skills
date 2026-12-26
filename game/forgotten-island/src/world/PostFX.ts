import {
    Camera,
    Color4,
    DefaultRenderingPipeline,
    ImageProcessingConfiguration,
    Scene,
    SSAO2RenderingPipeline,
} from "@babylonjs/core";

export interface PostFXOptions {
    quality?: "low" | "medium" | "high";
    ssao?: boolean;
}

/**
 * The single biggest "AAA screenshot" lever: a full cinematic grade applied
 * to every material at once.
 *
 * - ACES filmic tone mapping with a warm, slightly lifted exposure
 * - bloom strong enough to make the low sun and fire glow
 * - colour curves: warm highlights, cool shadows, +saturation
 * - subtle chromatic aberration, animated film grain and a soft vignette
 * - FXAA + MSAA and optional screen-space ambient occlusion for contact
 *   shadows under palms, rocks and the shelter
 */
export function applyCinematicLook(scene: Scene, camera: Camera, opts: PostFXOptions = {}): DefaultRenderingPipeline {
    const quality = opts.quality ?? "high";

    const pipeline = new DefaultRenderingPipeline("islandCinematic", true, scene, [camera]);
    // FXAA does the edge work; MSAA on the pipeline's own render target costs a
    // lot on integrated GPUs (a 650x613 preview was running at 9 fps) and its
    // resolve is one more thing that can go wrong on unusual drivers.
    pipeline.samples = 1;
    pipeline.fxaaEnabled = true;
    pipeline.fxaa.samples = 2;

    // Bloom: hot sky, sun glints on water, campfire, embers.
    pipeline.bloomEnabled = true;
    pipeline.bloomThreshold = 0.82;
    pipeline.bloomWeight = 0.45;
    pipeline.bloomKernel = 64;
    pipeline.bloomScale = 0.5;

    // Gentle sharpen keeps procedural geometry from looking soft after bloom.
    pipeline.sharpenEnabled = true;
    pipeline.sharpen.edgeAmount = 0.18;
    pipeline.sharpen.colorAmount = 0.9;

    // Lens character.
    pipeline.chromaticAberrationEnabled = true;
    pipeline.chromaticAberration.aberrationAmount = 14;
    pipeline.chromaticAberration.radialIntensity = 0.75;
    pipeline.grainEnabled = true;
    pipeline.grain.intensity = 4.2;
    pipeline.grain.animated = true;

    // Colour grade.
    const ip = pipeline.imageProcessing;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.22;
    ip.contrast = 1.1;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 1.7;
    ip.vignetteStretch = 0.35;
    ip.vignetteColor = new Color4(0, 0, 0, 0);
    ip.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;

    ip.colorCurvesEnabled = true;
    const curves = ip.colorCurves!;
    curves.globalSaturation = 12;
    curves.highlightsHue = 18;
    curves.highlightsDensity = 8;
    curves.highlightsSaturation = 6;
    curves.midtonesHue = 8;
    curves.midtonesDensity = 4;
    curves.midtonesSaturation = 5;
    curves.shadowsHue = -12;
    curves.shadowsDensity = 10;
    curves.shadowsSaturation = -4;

    // SSAO2 is opt-in only. It runs through the PrePassRenderer/MRT path, and
    // on a real browser that path can leave the composite showing the AO buffer
    // itself -- a full-screen wash of noisy brown with the scene barely visible
    // (fps also collapses). The rest of the grade is plain post-processes and is
    // safe everywhere, so AO is off by default.
    if (opts.ssao === true && quality !== "low") {
        // Contact shadowing in the crevices where palms meet sand, under the
        // shelter and between the rocks -- flat procedural geometry needs it.
        const ssao = new SSAO2RenderingPipeline("islandSSAO", scene, { ssaoRatio: 0.5, blurRatio: 0.5 }, [camera]);
        ssao.radius = 2.2;
        ssao.totalStrength = 0.8;
        ssao.base = 0.22;
        ssao.samples = quality === "high" ? 12 : 8;
        ssao.expensiveBlur = false;
    }

    return pipeline;
}
