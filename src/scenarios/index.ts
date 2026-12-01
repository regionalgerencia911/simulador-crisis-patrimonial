import type { Scenario } from '../engine/types';
import { esc01 } from './esc01-privacion-libertad';
import { esc02 } from './esc02-asalto-unidad';
import { esc04 } from './esc04-acoso-sexual';
import { esc05 } from './esc05-extorsion-domicilio';
import { esc13 } from './esc13-extorsion-telefonica';
import { SPECS, type ScenarioSpec } from './specs';

export const BUILTIN_SCENARIOS: Scenario[] = [esc01, esc02, esc04, esc05, esc13];
export const SCENARIO_SPECS: ScenarioSpec[] = SPECS;

export type CatalogItem = (Scenario & { source: 'builtin' | 'custom' }) | (ScenarioSpec & { source: 'spec' });

export function buildCatalog(custom: Scenario[] = [], disabled: string[] = []): CatalogItem[] {
  const items: CatalogItem[] = [
    ...BUILTIN_SCENARIOS.map((s) => ({ ...s, source: 'builtin' as const })),
    ...custom.map((s) => ({ ...s, source: 'custom' as const })),
    ...SPECS.map((s) => ({ ...s, source: 'spec' as const })),
  ];
  return items
    .map((s) => (disabled.includes(s.id) && s.playable ? { ...s, playable: false as never } : s))
    .sort((a, b) => a.code.localeCompare(b.code));
}

export function findScenario(id: string, custom: Scenario[] = []): Scenario | undefined {
  return [...BUILTIN_SCENARIOS, ...custom].find((s) => s.id === id);
}
