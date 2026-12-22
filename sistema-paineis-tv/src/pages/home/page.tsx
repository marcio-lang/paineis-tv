import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Building2,
  Download,
  Monitor,
  RefreshCw,
  ShoppingCart,
  Users,
  Zap,
} from 'lucide-react';
import { ContainerLayout } from '../../components/layout/Layout';
import { Button } from '../../components/base/Button';
import { Card } from '../../components/base/Card';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { useDashboardStats } from '../../hooks/useDashboardStats';
import { useAuth } from '../../contexts/AuthContext';
import { syncStatusService } from '../../services/syncStatusService';
import type { SyncLogEntry } from '../../services/syncStatusService';

export default function HomePage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const { stats, isLoading: statsLoading, refreshStats } = useDashboardStats();

  const [syncLoading, setSyncLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [latestSync, setLatestSync] = useState<SyncLogEntry | null>(null);
  const [syncHistory, setSyncHistory] = useState<SyncLogEntry[]>([]);
  const syncAbortRef = useRef<AbortController | null>(null);

  const loadSyncStatus = useCallback(async (options?: { silent?: boolean }) => {
    syncAbortRef.current?.abort();
    const controller = new AbortController();
    syncAbortRef.current = controller;

    if (!options?.silent) {
      setSyncLoading(true);
      setSyncError(null);
    }

    try {
      const response = await syncStatusService.getStatus({ signal: controller.signal });
      if (controller.signal.aborted) return;
      setLatestSync(response?.latest_sync || null);
      setSyncHistory(Array.isArray(response?.history) ? response.history : []);
      setSyncError(null);
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const message =
        error instanceof Error ? error.message : 'Erro ao carregar sincronização';
      setSyncError(message);
    } finally {
      if (!controller.signal.aborted) {
        setSyncLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadSyncStatus();
    const interval = window.setInterval(() => {
      loadSyncStatus({ silent: true });
    }, 60000);

    return () => {
      syncAbortRef.current?.abort();
      window.clearInterval(interval);
    };
  }, [loadSyncStatus]);

  const handleRefreshAll = () => {
    refreshStats();
    loadSyncStatus();
  };

  const handleExportCsv = () => {
    const rows: string[][] = [
      ['Indicador', 'Ativos', 'Total', 'Observacao'],
      [
        'Painéis TV',
        String(stats.panels.active),
        String(stats.panels.total),
        'Painéis com ações vinculadas',
      ],
      [
        'Ações Promocionais',
        String(stats.actions.active),
        String(stats.actions.total),
        'Ações dentro da vigência',
      ],
      [
        'Usuários',
        stats.users.restricted ? 'Restrito' : String(stats.users.active),
        stats.users.restricted ? 'Restrito' : String(stats.users.total),
        stats.users.restricted ? 'Acesso exclusivo para administradores' : 'Contas ativas',
      ],
      [
        'Produtos Açougue',
        String(stats.butcher.active),
        String(stats.butcher.total),
        'Produtos ativos no catálogo',
      ],
      [
        'Departamentos',
        String(stats.departments.active),
        String(stats.departments.total),
        'Departamentos ativos',
      ],
      [],
      ['Última Sincronização', 'Produtos Atualizados', 'Departamentos', 'Origem'],
      [
        latestSync ? formatSyncDate(latestSync.data) : 'Não disponível',
        latestSync ? String(latestSync.produtos_atualizados) : '0',
        latestSync ? latestSync.departamentos.join(' | ') : '',
        latestSync?.source || '',
      ],
    ];

    const csvContent =
      '\uFEFF' +
      rows
        .map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';'))
        .join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dashboard-resumo-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const statsData = [
    {
      title: 'Painéis Ativos',
      value: stats.panels.active.toLocaleString('pt-BR'),
      icon: Monitor,
      color: 'blue' as const,
      href: '/paineis',
      description: `${stats.panels.active} com ações de ${stats.panels.total} cadastrados`,
      loading: stats.panels.loading,
      error: stats.panels.error,
      restricted: false,
    },
    {
      title: 'Ações Vigentes',
      value: stats.actions.active.toLocaleString('pt-BR'),
      icon: Zap,
      color: 'green' as const,
      href: '/acoes',
      description: `${stats.actions.active} ativas de ${stats.actions.total} cadastradas`,
      loading: stats.actions.loading,
      error: stats.actions.error,
      restricted: false,
    },
    {
      title: 'Usuários Ativos',
      value: stats.users.restricted ? '—' : stats.users.active.toLocaleString('pt-BR'),
      icon: Users,
      color: 'purple' as const,
      href: isAdmin ? '/usuarios' : undefined,
      description: stats.users.restricted
        ? 'Visível apenas para administradores'
        : `${stats.users.active} ativos de ${stats.users.total} cadastrados`,
      loading: stats.users.loading,
      error: stats.users.error,
      restricted: Boolean(stats.users.restricted),
    },
    {
      title: 'Produtos Açougue',
      value: stats.butcher.active.toLocaleString('pt-BR'),
      icon: ShoppingCart,
      color: 'orange' as const,
      href: '/acougue-admin',
      description: `${stats.butcher.active} ativos de ${stats.butcher.total} cadastrados`,
      loading: stats.butcher.loading,
      error: stats.butcher.error,
      restricted: false,
    },
  ];

  const quickActions = [
    {
      title: 'Gerenciar Painéis',
      description: 'Criar e configurar painéis de TV',
      icon: Monitor,
      href: '/paineis',
      color: 'blue' as const,
    },
    {
      title: 'Nova Ação',
      description: 'Cadastrar ação promocional',
      icon: Zap,
      href: '/acoes',
      color: 'green' as const,
    },
    {
      title: 'Departamentos',
      description: `${stats.departments.active} ativos de ${stats.departments.total}`,
      icon: Building2,
      href: '/departamentos',
      color: 'indigo' as const,
    },
    {
      title: 'Produtos',
      description: 'Gerenciar catálogo e preços',
      icon: ShoppingCart,
      href: '/acougue-admin',
      color: 'orange' as const,
    },
    ...(isAdmin
      ? [
          {
            title: 'Gerenciar Usuários',
            description: 'Administrar contas e permissões',
            icon: Users,
            href: '/usuarios',
            color: 'purple' as const,
          },
        ]
      : []),
  ];

  const statColorClasses = {
    blue: 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400',
    green: 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400',
    purple: 'bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400',
    orange: 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400',
  };

  const actionColorClasses = {
    blue: 'from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700',
    green: 'from-green-500 to-green-600 hover:from-green-600 hover:to-green-700',
    purple: 'from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700',
    orange: 'from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700',
    indigo: 'from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700',
  };

  const isRefreshing = statsLoading || syncLoading;

  return (
    <ContainerLayout animation="fade">
      <div className="space-y-6 sm:space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">
              Dashboard
            </h1>
            <p className="text-gray-600 dark:text-gray-400 mt-1">
              Visão geral em tempo real do sistema de painéis TV
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={handleRefreshAll}
              disabled={isRefreshing}
              className="whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </Button>
            <Button
              onClick={handleExportCsv}
              disabled={statsLoading}
              className="whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Exportar CSV</span>
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {statsData.map((stat) => {
            const Icon = stat.icon;
            const cardContent = (
              <Card
                hover={Boolean(stat.href)}
                interactive={Boolean(stat.href)}
                className="group h-full"
              >
                <div className="flex items-center justify-between mb-4">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center ${statColorClasses[stat.color]} ${
                      stat.href ? 'group-hover:scale-105 transition-transform duration-200' : ''
                    }`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  {stat.restricted && (
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                      Restrito
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-1">
                  {stat.title}
                </h3>
                {stat.loading ? (
                  <div className="animate-pulse">
                    <div className="h-8 w-20 bg-gray-200 dark:bg-gray-700 rounded mb-2" />
                  </div>
                ) : stat.error ? (
                  <div className="mb-1">
                    <p className="text-lg font-semibold text-red-600 dark:text-red-400">
                      Falha ao carregar
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        refreshStats();
                      }}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline mt-0.5"
                    >
                      Tentar novamente
                    </button>
                  </div>
                ) : (
                  <p className="text-3xl font-bold text-gray-900 dark:text-white mb-1 tabular-nums">
                    {stat.value}
                  </p>
                )}
                <p className="text-xs text-gray-500 dark:text-gray-400">{stat.description}</p>
              </Card>
            );

            return stat.href ? (
              <Link
                key={stat.title}
                to={stat.href}
                className="block focus:outline-none focus:ring-2 focus:ring-blue-500 rounded-lg"
              >
                {cardContent}
              </Link>
            ) : (
              <div key={stat.title}>{cardContent}</div>
            );
          })}
        </div>

        {/* Sincronização de Preços */}
        <Card>
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Sincronização de Preços
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                Última importação e departamentos impactados pela atualização
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => loadSyncStatus()}
              disabled={syncLoading}
            >
              <RefreshCw className={`w-4 h-4 ${syncLoading ? 'animate-spin' : ''}`} />
              <span>Atualizar status</span>
            </Button>
          </div>

          {syncLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <LoadingSkeleton className="h-20" />
              <LoadingSkeleton className="h-20" />
              <LoadingSkeleton className="h-20" />
            </div>
          ) : syncError ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-300">
              <span>{syncError}</span>
              <Button variant="outline" size="sm" onClick={() => loadSyncStatus()}>
                Tentar novamente
              </Button>
            </div>
          ) : latestSync ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl bg-gray-50 dark:bg-gray-700/40 p-4">
                  <p className="text-sm text-gray-500 dark:text-gray-400">Última atualização</p>
                  <p className="text-lg font-semibold text-gray-900 dark:text-white mt-1 tabular-nums">
                    {formatSyncDate(latestSync.data)}
                  </p>
                </div>
                <div className="rounded-xl bg-gray-50 dark:bg-gray-700/40 p-4">
                  <p className="text-sm text-gray-500 dark:text-gray-400">Produtos atualizados</p>
                  <p className="text-lg font-semibold text-gray-900 dark:text-white mt-1 tabular-nums">
                    {latestSync.produtos_atualizados.toLocaleString('pt-BR')}
                  </p>
                </div>
                <div className="rounded-xl bg-gray-50 dark:bg-gray-700/40 p-4">
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Departamentos impactados
                  </p>
                  <p className="text-lg font-semibold text-gray-900 dark:text-white mt-1 tabular-nums">
                    {latestSync.departamentos.length}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                  Departamentos
                </p>
                {latestSync.departamentos.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {latestSync.departamentos.map((department) => (
                      <span
                        key={department}
                        className="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
                      >
                        {department}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Nenhum departamento identificado na última sincronização.
                  </p>
                )}
              </div>

              {syncHistory.length > 1 && (
                <div className="pt-4 border-t border-gray-200 dark:border-gray-700">
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                    Histórico recente
                  </p>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="text-left text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                          <th className="py-2 pr-4 font-medium">Data</th>
                          <th className="py-2 pr-4 font-medium">Produtos</th>
                          <th className="py-2 pr-4 font-medium">Departamentos</th>
                          <th className="py-2 font-medium">Origem</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                        {syncHistory.slice(0, 5).map((entry) => (
                          <tr key={entry.id} className="text-gray-700 dark:text-gray-300">
                            <td className="py-2 pr-4 whitespace-nowrap tabular-nums">
                              {formatSyncDate(entry.data)}
                            </td>
                            <td className="py-2 pr-4 whitespace-nowrap tabular-nums">
                              {entry.produtos_atualizados.toLocaleString('pt-BR')}
                            </td>
                            <td className="py-2 pr-4">
                              {entry.departamentos.length > 0
                                ? entry.departamentos.join(', ')
                                : '—'}
                            </td>
                            <td className="py-2 whitespace-nowrap text-gray-500 dark:text-gray-400">
                              {entry.source || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Nenhum histórico de sincronização disponível.
            </p>
          )}
        </Card>

        {/* Quick Actions */}
        <Card>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Ações Rápidas
            </h2>
            <Activity className="w-5 h-5 text-gray-400" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.href}
                  to={action.href}
                  className={`
                    group relative overflow-hidden rounded-xl p-5 text-white transition-all duration-200 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500
                    bg-gradient-to-br ${actionColorClasses[action.color]}
                  `}
                >
                  <div className="relative z-10">
                    <Icon className="w-7 h-7 mb-3 group-hover:scale-105 transition-transform duration-200" />
                    <h3 className="font-semibold text-base mb-1">{action.title}</h3>
                    <p className="text-white/85 text-sm">{action.description}</p>
                  </div>
                  <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
                </Link>
              );
            })}
          </div>
        </Card>
      </div>
    </ContainerLayout>
  );
}

function formatSyncDate(value?: string) {
  if (!value) {
    return 'Não disponível';
  }

  const normalized = value.includes('T') ? value : value.replace(' ', 'T');
  const date = new Date(normalized);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
