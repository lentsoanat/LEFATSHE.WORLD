import type { VisualTheme } from '../types/atlas';

export interface CaptureViewportOptions {
  containerEl: HTMLElement | null;
  svgEl?: SVGSVGElement | null;
  captureThreeCanvas?: (() => HTMLCanvasElement | null) | null;
  visualTheme: VisualTheme;
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

const DEFAULT_MAX_WIDTH = 480;
const DEFAULT_MAX_HEIGHT = 270;
const DEFAULT_QUALITY = 0.78;

function getThemeBackdrop(theme: VisualTheme): { bg: string; glow: string } {
  if (theme === 'photoreal') {
    return { bg: '#030712', glow: 'rgba(14, 165, 233, 0.14)' };
  }
  if (theme === 'light') {
    return { bg: '#DBE7F4', glow: 'rgba(255, 255, 255, 0.45)' };
  }
  return { bg: '#070B14', glow: 'rgba(56, 189, 248, 0.12)' };
}

function drawElementFit(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceRect: { left: number; top: number; width: number; height: number },
  containerRect: DOMRect,
  scaleX: number,
  scaleY: number
): void {
  if (sourceRect.width <= 0 || sourceRect.height <= 0) return;
  const dx = (sourceRect.left - containerRect.left) * scaleX;
  const dy = (sourceRect.top - containerRect.top) * scaleY;
  const dw = sourceRect.width * scaleX;
  const dh = sourceRect.height * scaleY;
  try {
    ctx.drawImage(source, dx, dy, dw, dh);
  } catch {
    // Ignore CORS-tainted or zero-sized canvas layers safely
  }
}

async function rasterizeSvgElement(
  svgEl: SVGSVGElement,
  width: number,
  height: number
): Promise<HTMLImageElement | null> {
  if (width <= 0 || height <= 0) return null;

  try {
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    clone.setAttribute('width', String(Math.round(width)));
    clone.setAttribute('height', String(Math.round(height)));
    if (!clone.getAttribute('viewBox')) {
      clone.setAttribute('viewBox', `0 0 ${Math.round(width)} ${Math.round(height)}`);
    }

    // Inline computed font family for crisp labels in standalone SVG rasterization
    clone.style.fontFamily =
      'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

    const serializer = new XMLSerializer();
    const serialized = serializer.serializeToString(clone);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.decoding = 'async';
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('SVG rasterize failed'));
        image.src = url;
      });
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

/**
 * Composites the live 2D/3D AtlasMap viewport (background, Three.js WebGL globe or
 * 2D photoreal/ocean canvases, interactive D3 SVG layer, and 2D particle flows)
 * into a compact JPEG data URL suitable for localStorage persistence and downloads.
 */
export async function captureAtlasViewportScreenshot({
  containerEl,
  svgEl,
  captureThreeCanvas,
  visualTheme,
  maxWidth = DEFAULT_MAX_WIDTH,
  maxHeight = DEFAULT_MAX_HEIGHT,
  quality = DEFAULT_QUALITY,
}: CaptureViewportOptions): Promise<string | null> {
  if (!containerEl || typeof document === 'undefined') return null;

  const containerRect = containerEl.getBoundingClientRect();
  if (containerRect.width < 24 || containerRect.height < 24) return null;

  const aspect = containerRect.width / containerRect.height;
  let outWidth = maxWidth;
  let outHeight = Math.round(outWidth / aspect);
  if (outHeight > maxHeight) {
    outHeight = maxHeight;
    outWidth = Math.round(outHeight * aspect);
  }
  outWidth = Math.max(160, outWidth);
  outHeight = Math.max(90, outHeight);

  const outputCanvas = document.createElement('canvas');
  outputCanvas.width = outWidth;
  outputCanvas.height = outHeight;
  const ctx = outputCanvas.getContext('2d');
  if (!ctx) return null;

  const scaleX = outWidth / containerRect.width;
  const scaleY = outHeight / containerRect.height;

  // 1. Theme backdrop + subtle ambient vignette
  const backdrop = getThemeBackdrop(visualTheme);
  ctx.fillStyle = backdrop.bg;
  ctx.fillRect(0, 0, outWidth, outHeight);

  const grad = ctx.createRadialGradient(
    outWidth * 0.5,
    outHeight * 0.5,
    outHeight * 0.08,
    outWidth * 0.5,
    outHeight * 0.5,
    Math.max(outWidth, outHeight) * 0.65
  );
  grad.addColorStop(0, backdrop.glow);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, outWidth, outHeight);

  // 2. Collect child canvas layers in exact DOM stacking order relative to SVG
  const allCanvases = Array.from(containerEl.querySelectorAll('canvas'));
  const resolvedSvg = svgEl ?? (containerEl.querySelector('svg.atlas-map-svg') as SVGSVGElement | null);

  let threeCanvas: HTMLCanvasElement | null = null;
  if (captureThreeCanvas) {
    try {
      threeCanvas = captureThreeCanvas();
    } catch {
      threeCanvas = null;
    }
  }

  const canvasesBeforeSvg: HTMLCanvasElement[] = [];
  const canvasesAfterSvg: HTMLCanvasElement[] = [];

  for (const canvas of allCanvases) {
    if (canvas.width === 0 || canvas.height === 0) continue;
    const style = window.getComputedStyle(canvas);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') <= 0) {
      continue;
    }

    if (resolvedSvg) {
      const relation = canvas.compareDocumentPosition(resolvedSvg);
      const isBeforeSvg = Boolean(relation & Node.DOCUMENT_POSITION_FOLLOWING);
      if (isBeforeSvg) {
        canvasesBeforeSvg.push(canvas);
      } else {
        canvasesAfterSvg.push(canvas);
      }
    } else {
      canvasesBeforeSvg.push(canvas);
    }
  }

  // 3. Draw background canvases (Three.js WebGL globe, PhotorealEarthCanvas, LivingOceanCanvas)
  for (const canvas of canvasesBeforeSvg) {
    const src = threeCanvas && canvas === threeCanvas ? threeCanvas : canvas;
    const rect = canvas.getBoundingClientRect();
    drawElementFit(ctx, src, rect, containerRect, scaleX, scaleY);
  }

  // If Three.js canvas wasn't matched in canvasesBeforeSvg (e.g. shadow/portal), draw it now
  if (threeCanvas && !canvasesBeforeSvg.includes(threeCanvas) && !canvasesAfterSvg.includes(threeCanvas)) {
    const rect = threeCanvas.getBoundingClientRect();
    drawElementFit(ctx, threeCanvas, rect, containerRect, scaleX, scaleY);
  }

  // 4. Draw interactive D3 SVG layer (choropleth countries, borders, pins, hazards, waves)
  if (resolvedSvg) {
    const svgRect = resolvedSvg.getBoundingClientRect();
    const svgImg = await rasterizeSvgElement(resolvedSvg, svgRect.width, svgRect.height);
    if (svgImg) {
      drawElementFit(ctx, svgImg, svgRect, containerRect, scaleX, scaleY);
    }
  }

  // 5. Draw foreground canvases (2D particle flows)
  for (const canvas of canvasesAfterSvg) {
    const rect = canvas.getBoundingClientRect();
    drawElementFit(ctx, canvas, rect, containerRect, scaleX, scaleY);
  }

  try {
    return outputCanvas.toDataURL('image/jpeg', quality);
  } catch {
    // Fallback: if a cross-origin texture somehow tainted the canvas, return SVG-only capture
    if (!resolvedSvg) return null;
    try {
      const fallbackCanvas = document.createElement('canvas');
      fallbackCanvas.width = outWidth;
      fallbackCanvas.height = outHeight;
      const fctx = fallbackCanvas.getContext('2d');
      if (!fctx) return null;
      fctx.fillStyle = backdrop.bg;
      fctx.fillRect(0, 0, outWidth, outHeight);
      const svgRect = resolvedSvg.getBoundingClientRect();
      const svgImg = await rasterizeSvgElement(resolvedSvg, svgRect.width, svgRect.height);
      if (svgImg) {
        drawElementFit(fctx, svgImg, svgRect, containerRect, scaleX, scaleY);
      }
      return fallbackCanvas.toDataURL('image/jpeg', quality);
    } catch {
      return null;
    }
  }
}
