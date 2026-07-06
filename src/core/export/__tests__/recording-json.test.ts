import { describe, expect, it } from 'vitest';
import { buildRecordingJson, exportGuideAsRecordingJson } from '@/core/export/recording-json';
import type { ElementMeta, Guide, Step } from '@/core/guides/types';

function makeGuide(overrides: Partial<Guide> = {}): Guide {
  return {
    id: 'guide-1',
    title: 'Rechnungskonto anlegen',
    createdAt: new Date('2025-06-01T00:00:00Z').getTime(),
    updatedAt: new Date('2025-06-01T00:00:00Z').getTime(),
    stepIds: [],
    starred: false,
    deletedAt: null,
    ...overrides,
  };
}

function makeMeta(overrides: Partial<ElementMeta> = {}): ElementMeta {
  return {
    tag: 'input',
    cssSelector: 'vaadin-text-field input',
    textContent: null,
    ariaLabel: 'Code',
    placeholder: 'Code',
    altText: null,
    name: null,
    role: 'textbox',
    href: null,
    inputType: 'text',
    dataTestId: null,
    rect: { x: 520, y: 220, width: 160, height: 28 },
    devicePixelRatio: 2,
    ...overrides,
  };
}

function makeStep(overrides: Partial<Step> = {}): Step {
  return {
    id: 'step-1',
    guideId: 'guide-1',
    index: 0,
    description: 'Type into Code field',
    action: 'type',
    url: 'https://bastis-test-de.asacloud.eu/Hotel/HotelSettings/Rechnungskonten',
    timestamp: Date.now(),
    ...overrides,
  };
}

describe('exportGuideAsRecordingJson', () => {
  it('exportiert genau die vom Übersetzer gelesenen Felder (Vertrag)', () => {
    const guide = makeGuide();
    const steps = [makeStep({ index: 0, inputValue: '8500', elementMeta: makeMeta() })];
    const json = buildRecordingJson(guide, steps);

    expect(json.schemaVersion).toBe(1);
    expect(json.title).toBe('Rechnungskonto anlegen');
    expect(json.steps).toHaveLength(1);

    const s = json.steps[0];
    // Vertrag mit klickpfad_translator.Step.from_json:
    expect(Object.keys(s).sort()).toEqual(['action', 'elementMeta', 'index', 'inputValue', 'url']);
    expect(s.url).toContain('/Hotel/HotelSettings/Rechnungskonten');
    expect(s.action).toBe('type');
    expect(s.inputValue).toBe('8500');
    expect(s.elementMeta?.ariaLabel).toBe('Code');
  });

  it('sortiert Steps nach index (nicht Aufnahmereihenfolge im Array)', () => {
    const steps = [makeStep({ id: 'b', index: 2 }), makeStep({ id: 'a', index: 0 }), makeStep({ id: 'c', index: 1 })];
    const json = buildRecordingJson(makeGuide(), steps);
    expect(json.steps.map((s) => s.index)).toEqual([0, 1, 2]);
  });

  it('setzt fehlendes inputValue/elementMeta auf null (nicht undefined) — JSON-stabil', () => {
    const json = buildRecordingJson(makeGuide(), [makeStep({ action: 'navigate' })]);
    expect(json.steps[0].inputValue).toBeNull();
    expect(json.steps[0].elementMeta).toBeNull();
  });

  it('exportGuideAsRecordingJson liefert gültiges, parsebares JSON', () => {
    const text = exportGuideAsRecordingJson(makeGuide(), [makeStep({ inputValue: 'x', elementMeta: makeMeta() })]);
    const parsed = JSON.parse(text);
    expect(parsed.exportedFrom).toBe('mimik');
    expect(parsed.steps[0].inputValue).toBe('x');
  });
});
