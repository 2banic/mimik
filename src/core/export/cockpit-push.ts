import type { Guide, Screenshot, Step } from '@/core/guides/types';

/**
 * Push einer Mimik-Aufnahme an die Cockpit-Lernplattform (Klickpfad-Rekorder).
 *
 * Fork-Ergänzung (nur additiv): Mimik nimmt einen Klickpfad live auf; dieser
 * Push schickt pro Schritt Screenshot + normalisierten Hotspot an die
 * Cockpit-Producer-Route `POST /api/lernplattform/producer/mimik-inbox` (Capture-Tray,
 * #72). Sie puffert die Screenshots entkoppelt (1 Screenshot = 1 Capture, KEIN
 * Count-Match); die Zuordnung zu Positionen passiert im Cockpit-Editor per Drag&Drop.
 *
 * Zwei Kniffel liegen bewusst HIER (der Fork kennt rect + DPR + Screenshot-Maße):
 *  1. Hotspot-Normalisierung CSS-px → 0..1 relativ zum Screenshot (via DPR).
 *  2. JPEG→PNG-Konvertierung (Mimik capturet JPEG, die Cockpit-Route will PNG).
 */

export interface CockpitConfig {
  /** Basis-URL, z.B. https://cockpit.prohotel-edv.de */
  url: string;
  /** Import-Token (MIMIK_IMPORT_TOKEN oder PRODUCER_API_TOKEN) */
  token: string;
  /** Ziel-Skript, z.B. "1.1.1" */
  scriptNumber: string;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Hotspot {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/**
 * Normalisiert die Klick-Box auf 0..1 relativ zum Screenshot.
 *
 * `rect` kommt aus `getBoundingClientRect()` → CSS-px, viewport-relativ.
 * Mimik screenshotet den vollen sichtbaren Tab in Device-px (`captureVisibleTab`),
 * also `screenshotBreite ≈ CSS-Viewport-Breite × devicePixelRatio`. Umrechnung
 * daher über die CSS-Viewport-Maße (`shot / dpr`). Gibt `null`, wenn Maße
 * unbrauchbar sind (kein Screenshot, dpr ≤ 0) — der Import lässt den Hotspot dann leer.
 */
export function normalizeHotspot(
  rect: Rect | undefined,
  dpr: number,
  shotWidth: number,
  shotHeight: number,
): Hotspot | null {
  if (!rect || !(dpr > 0) || !(shotWidth > 0) || !(shotHeight > 0)) return null;
  const cssViewportW = shotWidth / dpr;
  const cssViewportH = shotHeight / dpr;
  return {
    x: clamp01(rect.x / cssViewportW),
    y: clamp01(rect.y / cssViewportH),
    w: clamp01(rect.width / cssViewportW),
    h: clamp01(rect.height / cssViewportH),
  };
}

/** Hotspot eines Steps aus seinem Screenshot ableiten (DPR aus dem Screenshot bevorzugt). */
export function hotspotForStep(step: Step, shot: Screenshot | undefined): Hotspot | null {
  if (!shot) return null;
  const dpr = shot.pixelRatio ?? step.elementMeta?.devicePixelRatio ?? 1;
  return normalizeHotspot(step.elementMeta?.rect, dpr, shot.width, shot.height);
}

/** Konvertiert einen Screenshot-Blob nach PNG (Mimik capturet JPEG; die Route will PNG). */
export async function blobToPng(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/png') return blob;
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D-Context nicht verfügbar');
    ctx.drawImage(bitmap, 0, 0);
    return await canvas.convertToBlob({ type: 'image/png' });
  } finally {
    bitmap.close();
  }
}

export interface CockpitPushResult {
  ok: boolean;
  status: number;
  body: unknown;
  /** Anzahl gesendeter Schritte (nur Schritte mit Screenshot werden zu Positionen). */
  sent: number;
}

/**
 * Baut das Multipart-Payload und pusht es an Cockpit. Nur Schritte MIT Screenshot
 * werden zu Positionen (reine Navigations-Steps ohne Bild fallen raus). Reihenfolge
 * = `step.index`. Die screenshots-Map ist mit `step.id` gekeyt (wie im HTML-Export).
 */
export async function pushGuideToCockpit(
  guide: Guide,
  steps: Step[],
  screenshots: Map<string, Screenshot>,
  config: CockpitConfig,
): Promise<CockpitPushResult> {
  const ordered = [...steps].sort((a, b) => a.index - b.index);
  const form = new FormData();
  form.set('scriptNumber', config.scriptNumber);

  const metaSteps: { hotspot: Hotspot | null }[] = [];
  let n = 0;
  for (const step of ordered) {
    const shot = screenshots.get(step.id);
    if (!shot) continue;
    const png = await blobToPng(shot.blob);
    form.set(`screenshot_${n}`, new File([png], `step-${n}.png`, { type: 'image/png' }));
    metaSteps.push({ hotspot: hotspotForStep(step, shot) });
    n++;
  }
  form.set('meta', JSON.stringify({ title: guide.title, steps: metaSteps }));

  const base = config.url.replace(/\/+$/, '');
  const res = await fetch(`${base}/api/lernplattform/producer/mimik-inbox`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.token}` },
    body: form,
  });

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* leere/kaputte Antwort → body bleibt null */
  }
  return { ok: res.ok, status: res.status, body, sent: n };
}
