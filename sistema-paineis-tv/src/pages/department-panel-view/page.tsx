import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { departmentService } from '../../services/departmentService';
import type { DepartmentPanel } from '../../services/departmentService';
import { StandardTVPanel } from '../../components/tv/StandardTVPanel';
import type { ButcherProduct } from '../../services/butcherService';

const DepartmentPanelViewPage: React.FC = () => {
  const { departmentId, panelId } = useParams<{ departmentId: string; panelId: string }>();
  const [panel, setPanel] = useState<DepartmentPanel | null>(null);
  const [department, setDepartment] = useState<any>(null);
  const [products, setProducts] = useState<ButcherProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  const inFlightRef = useRef(false);
  const hasLoadedRef = useRef(false);

  const pollingSeconds = Math.max(5, Number(panel?.polling_interval ?? 30) || 30);

  const loadPanelData = useCallback(async (silent = false) => {
    if (!departmentId || !panelId || inFlightRef.current) return;
    inFlightRef.current = true;

    if (!silent && !hasLoadedRef.current) {
      setLoading(true);
    }

    try {
      const viewData = await departmentService.viewDepartmentPanel(departmentId, panelId);

      if (!viewData?.panel || !viewData?.department) {
        if (!hasLoadedRef.current) {
          setError('Painel ou departamento não encontrado');
        }
        return;
      }

      hasLoadedRef.current = true;
      setPanel(viewData.panel);
      setDepartment(viewData.department);

      const backendProducts = (viewData.products || []) as any[];
      const formatted = backendProducts.map((p: any) => ({
        id: p.id,
        name: p.nome ?? p.name ?? 'Produto sem nome',
        price: p.preco ?? p.price ?? 0,
        position: p.posicao ?? p.position ?? 1,
        is_active: p.ativo ?? p.is_active ?? true,
        codigo: p.codigo,
      })) as ButcherProduct[];

      setProducts(formatted);
      setError(null);
      setIsOffline(false);
    } catch (err) {
      console.error('Erro ao carregar dados do painel:', err);
      if (hasLoadedRef.current) {
        setIsOffline(true);
      } else {
        setError('Erro ao carregar dados do painel');
      }
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [departmentId, panelId]);

  useEffect(() => {
    hasLoadedRef.current = false;
    loadPanelData(false);
  }, [loadPanelData]);

  useEffect(() => {
    if (!departmentId || !panelId) return;

    const interval = window.setInterval(() => {
      loadPanelData(true);
    }, pollingSeconds * 1000);

    return () => window.clearInterval(interval);
  }, [departmentId, panelId, pollingSeconds, loadPanelData]);

  if (loading && !panel) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-800 to-gray-900 flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <div className="animate-spin rounded-full h-14 w-14 border-4 border-white border-t-transparent" />
          <div className="text-white text-2xl font-bold">Carregando painel...</div>
        </div>
      </div>
    );
  }

  if (error || !panel || !department) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-900 via-red-800 to-red-900 flex items-center justify-center">
        <div className="text-white text-2xl">{error || 'Painel ou departamento não encontrado'}</div>
      </div>
    );
  }

  const formattedProducts = products.map(p => ({
    id: p.id,
    name: p.name,
    price: p.price,
    position: p.position,
    is_active: p.is_active,
    codigo: p.codigo,
  }));

  const panelConfig = {
    title: panel.title || panel.name,
    subtitle: panel.subtitle || panel.description,
    footer_text: panel.footer_text,
    polling_interval: panel.polling_interval,
  };

  return (
    <>
      {isOffline && (
        <div className="fixed top-3 right-3 z-50 rounded-full bg-amber-600/90 text-white text-xs font-medium px-3 py-1 shadow-lg">
          Sem conexão — tentando reconectar...
        </div>
      )}
      <StandardTVPanel
        products={formattedProducts}
        config={panelConfig}
        department={department}
        loading={false}
      />
    </>
  );
};

export default DepartmentPanelViewPage;
