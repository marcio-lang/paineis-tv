import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';

interface StatBucket {
  total: number;
  active: number;
  loading: boolean;
  error: string | null;
  restricted?: boolean;
}

export interface DashboardStats {
  panels: StatBucket;
  actions: StatBucket;
  users: StatBucket;
  butcher: StatBucket;
  departments: StatBucket;
}

interface DashboardSummaryResponse {
  panels: { total: number; active: number };
  actions: { total: number; active: number };
  users: { total: number; active: number; restricted?: boolean };
  butcher: { total: number; active: number };
  departments: { total: number; active: number };
}

const createInitialBucket = (): StatBucket => ({
  total: 0,
  active: 0,
  loading: true,
  error: null,
});

export const useDashboardStats = () => {
  const abortControllerRef = useRef<AbortController | null>(null);
  const [stats, setStats] = useState<DashboardStats>({
    panels: createInitialBucket(),
    actions: createInitialBucket(),
    users: createInitialBucket(),
    butcher: createInitialBucket(),
    departments: createInitialBucket(),
  });

  const fetchSummary = useCallback(async (options?: { silent?: boolean }) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (!options?.silent) {
      setStats(prev => ({
        panels: { ...prev.panels, loading: true, error: null },
        actions: { ...prev.actions, loading: true, error: null },
        users: { ...prev.users, loading: true, error: null },
        butcher: { ...prev.butcher, loading: true, error: null },
        departments: { ...prev.departments, loading: true, error: null },
      }));
    }

    try {
      const data = await api.get<DashboardSummaryResponse>('/dashboard/summary', {
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      setStats({
        panels: {
          total: data?.panels?.total ?? 0,
          active: data?.panels?.active ?? 0,
          loading: false,
          error: null,
        },
        actions: {
          total: data?.actions?.total ?? 0,
          active: data?.actions?.active ?? 0,
          loading: false,
          error: null,
        },
        users: {
          total: data?.users?.total ?? 0,
          active: data?.users?.active ?? 0,
          restricted: Boolean(data?.users?.restricted),
          loading: false,
          error: null,
        },
        butcher: {
          total: data?.butcher?.total ?? 0,
          active: data?.butcher?.active ?? 0,
          loading: false,
          error: null,
        },
        departments: {
          total: data?.departments?.total ?? 0,
          active: data?.departments?.active ?? 0,
          loading: false,
          error: null,
        },
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }

      const message =
        error instanceof Error ? error.message : 'Erro ao carregar estatísticas';

      setStats(prev => ({
        panels: { ...prev.panels, loading: false, error: message },
        actions: { ...prev.actions, loading: false, error: message },
        users: { ...prev.users, loading: false, error: message },
        butcher: { ...prev.butcher, loading: false, error: message },
        departments: { ...prev.departments, loading: false, error: message },
      }));
    }
  }, []);

  const refreshStats = useCallback(() => {
    return fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchSummary();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [fetchSummary]);

  const isLoading =
    stats.panels.loading ||
    stats.actions.loading ||
    stats.users.loading ||
    stats.butcher.loading ||
    stats.departments.loading;

  const hasError =
    stats.panels.error ||
    stats.actions.error ||
    stats.users.error ||
    stats.butcher.error ||
    stats.departments.error;

  return {
    stats,
    isLoading,
    hasError,
    refreshStats,
  };
};
