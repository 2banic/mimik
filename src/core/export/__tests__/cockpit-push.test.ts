import { describe, expect, it } from 'vitest';
import { hotspotForStep, normalizeHotspot } from '@/core/export/cockpit-push';
import type { Screenshot, Step } from '@/core/guides/types';

describe('normalizeHotspot', () => {
  it('normalisiert CSS-px gegen einen 2× (Retina) Screenshot', () => {
    // Screenshot 3840×2160 @ dpr 2 → CSS-Viewport 1920×1080
    const h = normalizeHotspot({ x: 0, y: 0, width: 192, height: 108 }, 2, 3840, 2160);
    expect(h).toEqual({ x: 0, y: 0, w: 0.1, h: 0.1 });
  });

  it('trifft die Mitte unabhängig vom DPR', () => {
    const h = normalizeHotspot({ x: 960, y: 540, width: 0, height: 0 }, 2, 3840, 2160);
    expect(h?.x).toBeCloseTo(0.5);
    expect(h?.y).toBeCloseTo(0.5);
  });

  it('funktioniert bei dpr=1', () => {
    const h = normalizeHotspot({ x: 192, y: 108, width: 96, height: 54 }, 1, 1920, 1080);
    expect(h).toEqual({ x: 0.1, y: 0.1, w: 0.05, h: 0.05 });
  });

  it('klemmt Werte außerhalb des Viewports auf [0,1]', () => {
    const h = normalizeHotspot({ x: -50, y: 2000, width: 5000, height: 5000 }, 1, 1920, 1080);
    expect(h).toEqual({ x: 0, y: 1, w: 1, h: 1 });
  });

  it('gibt null bei unbrauchbaren Maßen', () => {
    expect(normalizeHotspot(undefined, 2, 3840, 2160)).toBeNull();
    expect(normalizeHotspot({ x: 0, y: 0, width: 1, height: 1 }, 0, 3840, 2160)).toBeNull();
    expect(normalizeHotspot({ x: 0, y: 0, width: 1, height: 1 }, 2, 0, 0)).toBeNull();
  });
});

describe('hotspotForStep', () => {
  const baseStep = (rect?: { x: number; y: number; width: number; height: number }, dpr?: number): Step => ({
    id: 's1',
    guideId: 'g1',
    index: 0,
    description: '',
    action: 'click',
    url: '',
    timestamp: 0,
    elementMeta: rect
      ? {
          tag: 'button',
          cssSelector: 'button',
          textContent: null,
          ariaLabel: null,
          placeholder: null,
          altText: null,
          name: null,
          role: 'button',
          href: null,
          inputType: null,
          dataTestId: null,
          rect,
          devicePixelRatio: dpr ?? 1,
        }
      : undefined,
  });

  const shot = (width: number, height: number, pixelRatio?: number): Screenshot => ({
    id: 'sc1',
    stepId: 's1',
    blob: new Blob(),
    mimeType: 'image/jpeg',
    width,
    height,
    pixelRatio,
  });

  it('nutzt den DPR aus dem Screenshot', () => {
    const h = hotspotForStep(baseStep({ x: 960, y: 0, width: 0, height: 0 }, 1), shot(3840, 2160, 2));
    expect(h?.x).toBeCloseTo(0.5); // dpr aus Screenshot (2), nicht aus elementMeta (1)
  });

  it('fällt auf den DPR aus elementMeta zurück', () => {
    const h = hotspotForStep(baseStep({ x: 960, y: 0, width: 0, height: 0 }, 2), shot(3840, 2160));
    expect(h?.x).toBeCloseTo(0.5);
  });

  it('gibt null ohne Screenshot', () => {
    expect(hotspotForStep(baseStep({ x: 0, y: 0, width: 1, height: 1 }), undefined)).toBeNull();
  });
});
