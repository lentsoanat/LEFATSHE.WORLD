export interface WebGLCapability {
  supported: boolean;
  isSoftwareGl: boolean;
  renderer: string;
}

export interface WebGLProbeContext {
  RENDERER: number;
  getExtension(name: string): unknown;
  getParameter(param: number): unknown;
  isContextLost?: () => boolean;
}

export interface WebGLProbeCanvas {
  addEventListener?: (
    type: string,
    listener: (event: Event) => void,
    options?: boolean | AddEventListenerOptions
  ) => void;
  removeEventListener?: (
    type: string,
    listener: (event: Event) => void,
    options?: boolean | EventListenerOptions
  ) => void;
  getContext(
    contextId: string,
    options?: WebGLContextAttributes
  ): WebGLProbeContext | null;
}

export interface RendererClassification {
  disabled: boolean;
  isSoftwareGl: boolean;
}

const DISABLED_RENDERER_RE = /\bdisabled\b/i;
const SOFTWARE_RENDERER_RE =
  /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i;

export function classifyWebGLRenderer(
  renderer: string | null | undefined
): RendererClassification {
  const normalized = (renderer ?? '').trim();
  const disabled = DISABLED_RENDERER_RE.test(normalized);
  const isSoftwareGl = disabled || SOFTWARE_RENDERER_RE.test(normalized);
  return { disabled, isSoftwareGl };
}

function suppressContextCreationError(event: Event): void {
  if (typeof event?.preventDefault === 'function') {
    event.preventDefault();
  }
}

/**
 * Pure, uncached probe for WebGL2 support (required by Three.js r163+).
 * Never invokes THREE.WebGLRenderer, preventing Three.js console errors when
 * WebGL is disabled or sandboxed.
 */
export function probeWebGL2Capability(
  createCanvas?: () => WebGLProbeCanvas | null
): WebGLCapability {
  const canvas = createCanvas
    ? createCanvas()
    : typeof document !== 'undefined'
      ? document.createElement('canvas')
      : null;

  if (!canvas || typeof canvas.getContext !== 'function') {
    return { supported: false, isSoftwareGl: true, renderer: '' };
  }

  canvas.addEventListener?.('webglcontextcreationerror', suppressContextCreationError, false);
  let gl: WebGLProbeContext | null = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance',
    });
  } catch {
    gl = null;
  } finally {
    canvas.removeEventListener?.('webglcontextcreationerror', suppressContextCreationError, false);
  }

  if (!gl || gl.isContextLost?.()) {
    return { supported: false, isSoftwareGl: true, renderer: '' };
  }

  let renderer = '';
  try {
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info') as
      | { UNMASKED_RENDERER_WEBGL?: number }
      | null;
    const param =
      debugExt && typeof debugExt.UNMASKED_RENDERER_WEBGL === 'number'
        ? debugExt.UNMASKED_RENDERER_WEBGL
        : gl.RENDERER;
    renderer = String(gl.getParameter(param) ?? '');
  } catch {
    renderer = '';
  }

  try {
    const loseExt = gl.getExtension('WEBGL_lose_context') as
      | { loseContext?: () => void }
      | null;
    loseExt?.loseContext?.();
  } catch {
    // Ignore context release errors
  }

  const { disabled, isSoftwareGl } = classifyWebGLRenderer(renderer);
  if (disabled) {
    return { supported: false, isSoftwareGl: true, renderer };
  }

  return {
    supported: true,
    isSoftwareGl,
    renderer,
  };
}

let cachedCapability: WebGLCapability | null = null;

export function detectWebGLCapability(): WebGLCapability {
  if (cachedCapability !== null) return cachedCapability;
  cachedCapability = probeWebGL2Capability();
  return cachedCapability;
}

export function resetWebGLCapabilityCache(): void {
  cachedCapability = null;
}

/**
 * Safely acquires a WebGL2 context directly from a canvas before constructing
 * THREE.WebGLRenderer so Three.js never emits console.error messages when
 * WebGL context creation is blocked or exhausted.
 */
export function acquireWebGL2Context(
  canvas: WebGLProbeCanvas,
  options: WebGLContextAttributes
): WebGL2RenderingContext | null {
  canvas.addEventListener?.('webglcontextcreationerror', suppressContextCreationError, false);
  try {
    let gl = canvas.getContext('webgl2', options);
    if (!gl && options.antialias) {
      gl = canvas.getContext('webgl2', { ...options, antialias: false });
    }
    if (!gl || gl.isContextLost?.()) {
      return null;
    }
    if (typeof gl.getParameter === 'function' && typeof gl.getExtension === 'function') {
      try {
        const debugExt = gl.getExtension('WEBGL_debug_renderer_info') as
          | { UNMASKED_RENDERER_WEBGL?: number }
          | null;
        const param =
          debugExt && typeof debugExt.UNMASKED_RENDERER_WEBGL === 'number'
            ? debugExt.UNMASKED_RENDERER_WEBGL
            : gl.RENDERER;
        const renderer = String(gl.getParameter(param) ?? '');
        if (classifyWebGLRenderer(renderer).disabled) {
          const loseExt = gl.getExtension('WEBGL_lose_context') as
            | { loseContext?: () => void }
            | null;
          loseExt?.loseContext?.();
          return null;
        }
      } catch {
        // Proceed with acquired context if debug query is restricted
      }
    }
    return gl as unknown as WebGL2RenderingContext;
  } catch {
    return null;
  } finally {
    canvas.removeEventListener?.('webglcontextcreationerror', suppressContextCreationError, false);
  }
}
