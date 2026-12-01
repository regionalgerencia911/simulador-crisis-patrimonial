import { useCallback, useEffect, useState } from 'react';
import type { Scenario } from '../engine/types';
import { buildCatalog, findScenario, type CatalogItem } from '../scenarios';
import { repo } from './config';
import type { AppSettings } from './models';
import { DEFAULT_APP_SETTINGS } from './repo';

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const run = useCallback(() => {
    setLoading(true);
    fn()
      .then((d) => {
        setData(d);
        setError(undefined);
      })
      .catch((e) => setError(e?.message ?? String(e)))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(run, [run]);
  return { data, error, loading, reload: run };
}

export interface CatalogData {
  catalog: CatalogItem[];
  custom: Scenario[];
  settings: AppSettings;
  find(id: string): Scenario | undefined;
}

export function useCatalog() {
  return useAsync<CatalogData>(async () => {
    const [customRows, settings] = await Promise.all([repo.listCustomScenarios(), repo.getSettings().catch(() => DEFAULT_APP_SETTINGS)]);
    const custom = customRows.filter((c) => c.active).map((c) => c.scenario);
    return { catalog: buildCatalog(custom, settings.disabledScenarios), custom, settings, find: (id) => findScenario(id, custom) };
  });
}

export const fmtDuration = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
export const fmtDate = (iso: string) => new Date(iso).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
