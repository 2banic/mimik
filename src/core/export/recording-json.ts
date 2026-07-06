import type { Guide, Step } from '@/core/guides/types';

/**
 * Export einer Aufnahme als "Zeuge"-JSON für den Automations-Übersetzer
 * (asa-onboarding-portal `spike-api-reverse/klickpfad_translator.py`, Spike #33).
 *
 * Bewusst KEIN Klick-Replay: exportiert nur die für die Automations-Spec
 * relevante url-/Intent-Landkarte — pro Step `url`, `action`, `inputValue` und
 * die `elementMeta` (textContent/ariaLabel/role/name/placeholder + rect/dpr).
 * KEINE Screenshot-Bytes (die braucht der Übersetzer nicht; die Lernplattform
 * bekommt die Bilder über den separaten Cockpit-Push).
 *
 * Das Schema ist 1:1 auf die Eingabe von `klickpfad_translator.Step.from_json`
 * abgestimmt: `{ title, steps: [{ index, action, url, inputValue, elementMeta }] }`.
 */

export interface RecordingJsonStep {
  index: number;
  action: string;
  url: string;
  inputValue: string | null;
  elementMeta: Step['elementMeta'] | null;
}

export interface RecordingJson {
  schemaVersion: 1;
  exportedFrom: 'mimik';
  title: string;
  guide: { id: string; title: string };
  steps: RecordingJsonStep[];
}

/** Baut das Zeuge-Objekt (Steps nach `index` sortiert). Pure — für Tests direkt nutzbar. */
export function buildRecordingJson(guide: Guide, steps: Step[]): RecordingJson {
  const ordered = [...steps].sort((a, b) => a.index - b.index);
  return {
    schemaVersion: 1,
    exportedFrom: 'mimik',
    title: guide.title,
    guide: { id: guide.id, title: guide.title },
    steps: ordered.map((s) => ({
      index: s.index,
      action: s.action,
      url: s.url,
      inputValue: s.inputValue ?? null,
      elementMeta: s.elementMeta ?? null,
    })),
  };
}

/** Serialisiert die Aufnahme als hübsch formatiertes JSON (Download-Inhalt). */
export function exportGuideAsRecordingJson(guide: Guide, steps: Step[]): string {
  return JSON.stringify(buildRecordingJson(guide, steps), null, 2);
}
