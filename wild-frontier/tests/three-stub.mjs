// WebGL renderer stand-in for headless tests.
// Everything EXCEPT the GPU calls is the real three.js, so passes, materials,
// textures and scene graph all construct exactly as they do in a browser.
export * from './vendor/three.module.min.js';
import * as THREE from './vendor/three.module.min.js';

class FakeRenderer {
  constructor(opts = {}) {
    this.domElement = opts.canvas || document.createElement('canvas');
    this.shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false };
    this.info = { render: { calls: 0, triangles: 0, frame: 0, points: 0, lines: 0 }, memory: { geometries: 0, textures: 0 }, programs: [] };
    this.outputColorSpace = 'srgb';
    this.toneMapping = 0;
    this.toneMappingExposure = 1;
    this.capabilities = { isWebGL2: true, maxTextureSize: 8192, getMaxAnisotropy: () => 8, precision: 'highp' };
    this.properties = new Map();
    this.autoClear = true;
    this._size = { width: 1280, height: 720 };
    this._pr = 1;
    this._rt = null;
  }
  setPixelRatio(v) { this._pr = v; }
  getPixelRatio() { return this._pr; }
  setSize(w, h) { this._size = { width: w, height: h }; }
  getSize(v) { return (v || new THREE.Vector2()).set(this._size.width, this._size.height); }
  getDrawingBufferSize(v) { return (v || new THREE.Vector2()).set(this._size.width * this._pr, this._size.height * this._pr); }
  setViewport() {} getViewport() {} setScissor() {} getScissor() {} setScissorTest() {}
  setRenderTarget(rt) { this._rt = rt; }
  clear() {} clearColor() {} clearDepth() {} clearStencil() {}
  setClearColor() {} setClearAlpha() {}
  getClearColor(c) { return (c || new THREE.Color()).setRGB(0, 0, 0); }
  getClearAlpha() { return 1; }
  render() { this.info.render.calls++; }
  renderBufferDirect() {}
  compile() {}
  dispose() {}
  getContext() {
    return {
      getExtension: () => null,
      getParameter: () => 0,
      getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    };
  }
  readRenderTargetPixels() {}
  initTexture() {}
  copyFramebufferToTexture() {}
  setAnimationLoop() {}
  getActiveCubeFace() { return 0; }
  getActiveMipmapLevel() { return 0; }
  getRenderTarget() { return this._rt; }
  resetState() {}
  setOpaqueSort() {} setTransparentSort() {}
}
export class WebGLRenderer extends FakeRenderer {}
