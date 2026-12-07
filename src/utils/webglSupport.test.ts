import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acquireWebGL2Context,
  classifyWebGLRenderer,
  probeWebGL2Capability,
  type WebGLProbeCanvas,
  type WebGLProbeContext,
} from './webglSupport';

function makeMockCanvas(options: {
  gl?: WebGLProbeContext | null;
  throwOnGetContext?: boolean;
  failWhenAntialias?: boolean;
}): WebGLProbeCanvas {
  return {
    addEventListener: () => {},
    removeEventListener: () => {},
    getContext: (_contextId, attrs) => {
      if (options.throwOnGetContext) {
        throw new Error('WebGL disabled by policy');
      }
      if (options.failWhenAntialias && attrs?.antialias) {
        return null;
      }
      return options.gl ?? null;
    },
  };
}

test('classifyWebGLRenderer identifies hardware, software, and disabled renderers', () => {
  assert.deepEqual(classifyWebGLRenderer('ANGLE (Apple, Apple M2 Pro, OpenGL 4.1)'), {
    disabled: false,
    isSoftwareGl: false,
  });
  assert.deepEqual(classifyWebGLRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'), {
    disabled: false,
    isSoftwareGl: true,
  });
  assert.deepEqual(classifyWebGLRenderer('llvmpipe (LLVM 15.0.6, 256 bits)'), {
    disabled: false,
    isSoftwareGl: true,
  });
  assert.deepEqual(classifyWebGLRenderer('Disabled'), {
    disabled: true,
    isSoftwareGl: true,
  });
});

test('probeWebGL2Capability returns unsupported when getContext returns null', () => {
  const result = probeWebGL2Capability(() => makeMockCanvas({ gl: null }));
  assert.deepEqual(result, {
    supported: false,
    isSoftwareGl: true,
    renderer: '',
  });
});

test('probeWebGL2Capability returns unsupported when getContext throws', () => {
  const result = probeWebGL2Capability(() => makeMockCanvas({ throwOnGetContext: true }));
  assert.equal(result.supported, false);
  assert.equal(result.isSoftwareGl, true);
});

test('probeWebGL2Capability returns unsupported when context is already lost', () => {
  const mockGl: WebGLProbeContext = {
    RENDERER: 0x1f01,
    isContextLost: () => true,
    getExtension: () => null,
    getParameter: () => 'ANGLE (Apple, Apple M2)',
  };
  const result = probeWebGL2Capability(() => makeMockCanvas({ gl: mockGl }));
  assert.equal(result.supported, false);
});

test('probeWebGL2Capability detects hardware WebGL2 and releases probe context', () => {
  let lostCount = 0;
  const mockGl: WebGLProbeContext = {
    RENDERER: 0x1f01,
    isContextLost: () => false,
    getExtension: (name) => {
      if (name === 'WEBGL_debug_renderer_info') {
        return { UNMASKED_RENDERER_WEBGL: 0x9246 };
      }
      if (name === 'WEBGL_lose_context') {
        return {
          loseContext: () => {
            lostCount += 1;
          },
        };
      }
      return null;
    },
    getParameter: (param) =>
      param === 0x9246 ? 'ANGLE (Apple, Apple M3 Max, OpenGL 4.1)' : 'WebKit WebGL',
  };

  const result = probeWebGL2Capability(() => makeMockCanvas({ gl: mockGl }));
  assert.deepEqual(result, {
    supported: true,
    isSoftwareGl: false,
    renderer: 'ANGLE (Apple, Apple M3 Max, OpenGL 4.1)',
  });
  assert.equal(lostCount, 1);
});

test('probeWebGL2Capability detects SwiftShader software WebGL2 and flags Disabled renderer as unsupported', () => {
  const swiftGl: WebGLProbeContext = {
    RENDERER: 0x1f01,
    getExtension: () => null,
    getParameter: () => 'Google SwiftShader',
  };
  const swiftResult = probeWebGL2Capability(() => makeMockCanvas({ gl: swiftGl }));
  assert.equal(swiftResult.supported, true);
  assert.equal(swiftResult.isSoftwareGl, true);

  const disabledGl: WebGLProbeContext = {
    RENDERER: 0x1f01,
    getExtension: () => null,
    getParameter: () => 'Disabled',
  };
  const disabledResult = probeWebGL2Capability(() => makeMockCanvas({ gl: disabledGl }));
  assert.equal(disabledResult.supported, false);
});

test('acquireWebGL2Context retries without antialias when antialiased context fails and returns null when disabled', () => {
  const mockGl: WebGLProbeContext = {
    RENDERER: 0x1f01,
    isContextLost: () => false,
    getExtension: () => null,
    getParameter: () => 'Google SwiftShader',
  };

  const retryCanvas = makeMockCanvas({ gl: mockGl, failWhenAntialias: true });
  const acquired = acquireWebGL2Context(retryCanvas, { alpha: true, antialias: true });
  assert.ok(acquired !== null);

  const disabledCanvas = makeMockCanvas({ gl: null });
  const missing = acquireWebGL2Context(disabledCanvas, { alpha: true, antialias: false });
  assert.equal(missing, null);
});
