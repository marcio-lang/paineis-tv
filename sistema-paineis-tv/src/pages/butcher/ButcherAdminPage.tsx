import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Plus, Search, Edit, Trash2, Upload, Download, FileText, DollarSign, Package } from 'lucide-react';
import { toast } from 'sonner';
import { Table } from '../../components/base/Table';
import { Modal } from '../../components/base/Modal';
import { Input } from '../../components/base/Input';
import { Button } from '../../components/base/Button';
import { ContainerLayout } from '../../components/layout/Layout';
import { useAuth } from '../../contexts/AuthContext';
import { butcherService } from '../../services/butcherService';
import type { ButcherProduct, CreateButcherProductData, UpdateButcherProductData } from '../../services/butcherService';
import { departmentService } from '../../services/departmentService';
import type { Department } from '../../services/departmentService';

const getErrorMessage = (error: any, fallback: string) =>
  error?.message || error?.response?.data?.error || fallback;

export const ButcherAdminPage: React.FC = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [products, setProducts] = useState<ButcherProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [departmentsLoading, setDepartmentsLoading] = useState<boolean>(false);
  const [departmentsError, setDepartmentsError] = useState<string | null>(null);
  const [filterDepartmentId, setFilterDepartmentId] = useState<string>('');

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  // Modais
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ButcherProduct | null>(null);
  const [createDepartmentId, setCreateDepartmentId] = useState<string>('');
  const [editDepartmentId, setEditDepartmentId] = useState<string>('');

  // Formulários
  const [createForm, setCreateForm] = useState<CreateButcherProductData>({
    name: '',
    price: 0,
    position: 1,
    is_active: true,
    codigo: '',
  });
  const [editForm, setEditForm] = useState<UpdateButcherProductData>({});

  const loadProducts = async () => {
    try {
      setLoading(true);
      const data = await butcherService.getProducts();
      setProducts(data);
    } catch (error) {
      console.error('Erro ao carregar produtos:', error);
      toast.error(getErrorMessage(error, 'Erro ao carregar produtos do açougue'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
    const loadDepartments = async () => {
      try {
        setDepartmentsLoading(true);
        setDepartmentsError(null);
        const data = await departmentService.getDepartments();
        setDepartments(Array.isArray(data) ? data : []);
      } catch (error) {
        setDepartmentsError('Erro ao carregar departamentos');
        console.error('Erro ao carregar departamentos:', error);
      } finally {
        setDepartmentsLoading(false);
      }
    };
    loadDepartments();
  }, []);

  // Mapear produtos -> departamento diretamente dos dados retornados pelo backend (evita N+1)
  const { productDeptIdById, productDeptNameById } = useMemo(() => {
    const idMap: Record<string, string> = {};
    const nameMap: Record<string, string> = {};
    for (const product of products) {
      if (product.department_id) {
        idMap[product.id] = product.department_id;
      }
      if (product.department_name) {
        nameMap[product.id] = product.department_name;
      }
    }
    return { productDeptIdById: idMap, productDeptNameById: nameMap };
  }, [products]);

  // Filtrar produtos via useMemo
  const filteredProducts = useMemo(() => {
    let base = products;
    if (searchTerm) {
      const normalized = searchTerm.toLowerCase();
      base = base.filter(
        product =>
          product.name.toLowerCase().includes(normalized) ||
          product.codigo.toLowerCase().includes(normalized)
      );
    }
    if (filterDepartmentId) {
      base = base.filter(p => (productDeptIdById[p.id] || '') === filterDepartmentId);
    }
    return base;
  }, [searchTerm, products, filterDepartmentId, productDeptIdById]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterDepartmentId]);

  // Criar produto
  const handleCreate = async () => {
    const errors = butcherService.validateProductData(createForm);
    if (errors.length > 0) {
      errors.forEach(error => toast.error(error));
      return;
    }

    try {
      const created = await butcherService.createProduct(createForm);
      toast.success('Produto criado com sucesso!');

      if (createDepartmentId) {
        try {
          const panels = await departmentService.getDepartmentPanels(createDepartmentId);
          const defaultPanel = (panels || []).find(p => p.is_default) || (panels || [])[0];
          if (defaultPanel) {
            await departmentService.addProductToPanel(defaultPanel.id, created.id);
            toast.success('Produto associado ao departamento selecionado');
          } else {
            toast.warning('Departamento sem painéis; produto criado sem associação');
          }
        } catch (assocErr) {
          console.error('Erro ao associar produto ao departamento:', assocErr);
          toast.error('Produto criado, mas falhou ao associar ao departamento');
        }
      }

      setShowCreateModal(false);
      setCreateForm({
        name: '',
        price: 0,
        position: 1,
        is_active: true,
        codigo: '',
      });
      setCreateDepartmentId('');
      loadProducts();
    } catch (error) {
      console.error('Erro ao criar produto:', error);
      toast.error(getErrorMessage(error, 'Erro ao criar produto'));
    }
  };

  // Editar produto
  const handleEdit = async () => {
    if (!selectedProduct) return;

    const errors = butcherService.validateProductData(editForm);
    if (errors.length > 0) {
      errors.forEach(error => toast.error(error));
      return;
    }

    try {
      const payload = {
        ...editForm,
        department_id: editDepartmentId,
      };

      await butcherService.updateProduct(selectedProduct.id, payload);
      toast.success('Produto atualizado com sucesso!');
      setShowEditModal(false);
      setSelectedProduct(null);
      setEditForm({});
      setEditDepartmentId('');
      loadProducts();
    } catch (error) {
      console.error('Erro ao atualizar produto:', error);
      toast.error(getErrorMessage(error, 'Erro ao atualizar produto'));
    }
  };

  // Deletar produto
  const handleDelete = async (product: ButcherProduct) => {
    if (!confirm(`Tem certeza que deseja deletar o produto "${product.name}"?`)) {
      return;
    }

    try {
      await butcherService.deleteProduct(product.id);
      toast.success('Produto deletado com sucesso!');
      loadProducts();
    } catch (error) {
      console.error('Erro ao deletar produto:', error);
      toast.error(getErrorMessage(error, 'Erro ao deletar produto'));
    }
  };

  // Exportar dados JSON
  const handleExport = async () => {
    try {
      const data = await butcherService.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `acougue-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Dados exportados em JSON com sucesso!');
    } catch (error) {
      console.error('Erro ao exportar dados:', error);
      toast.error(getErrorMessage(error, 'Erro ao exportar dados'));
    }
  };

  // Exportar dados TXT
  const handleExportTxt = async () => {
    try {
      const textContent = await butcherService.exportDataTxt();
      const blob = new Blob([textContent], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `acougue-produtos-${new Date().toISOString().split('T')[0]}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Dados exportados em TXT com sucesso!');
    } catch (error) {
      console.error('Erro ao exportar dados TXT:', error);
      toast.error(getErrorMessage(error, 'Erro ao exportar dados TXT'));
    }
  };

  // Importar dados
  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const fileName = file.name.toLowerCase();
    if (!fileName.endsWith('.json') && !fileName.endsWith('.txt')) {
      toast.error('Arquivo deve ser do tipo JSON ou TXT');
      event.target.value = '';
      return;
    }

    try {
      const text = await file.text();

      if (fileName.endsWith('.txt')) {
        const produtos = [];
        // Formato: XX[CODIGO_7_DIGITOS][PRECO_6_DIGITOS][XXX][NOME]
        const pattern = /^(\d{2})(\d{7})(\d{6})(\d{3})(.+)$/;
        const lines = text.split('\n');

        for (let i = 0; i < lines.length; i++) {
          const linha = lines[i].trim();
          if (!linha) continue;

          const match = linha.match(pattern);
          if (!match) continue;

          const codigo = parseInt(match[2], 10).toString();
          const preco = parseInt(match[3], 10) / 100;
          let nome = match[5].trim();

          nome = nome.replace(/\bkg\b/gi, '').trim();
          nome = nome.replace(/^\d+/, '').replace(/\d+$/, '').trim();
          nome = nome.replace(/\bPAO\b/g, 'PÃO');
          nome = nome.replace(/\bFRANCES\b/g, 'FRANCÊS');
          nome = nome.replace(/\bFILE\b/g, 'FILÉ');
          nome = nome.replace(/\bMUSCULO\b/g, 'MÚSCULO');
          nome = nome.replace(/\bCOXAO\b/g, 'COXÃO');

          const nomeFormatado = nome.toLowerCase().replace(/\b\w/g, l => l.toUpperCase());

          produtos.push({
            codigo,
            name: nomeFormatado,
            price: preco,
            position: produtos.length + 1,
            is_active: true,
          });
        }

        if (produtos.length === 0) {
          toast.error('Nenhum produto válido encontrado no arquivo TXT!');
          return;
        }

        await butcherService.importData({ produtos });
        toast.success(`${produtos.length} produtos importados com sucesso do arquivo TXT!`);
      } else {
        const data = JSON.parse(text);
        await butcherService.importData(data);
        toast.success('Dados importados com sucesso do arquivo JSON!');
      }

      loadProducts();
    } catch (error) {
      console.error('Erro ao importar dados:', error);
      toast.error(getErrorMessage(error, 'Erro ao importar dados'));
    } finally {
      event.target.value = '';
    }
  };

  // Limpar dados (exclusivo para administradores)
  const handleClearData = async () => {
    if (!confirm('Tem certeza que deseja limpar todos os dados? Esta ação não pode ser desfeita.')) {
      return;
    }

    try {
      await butcherService.clearData();
      toast.success('Dados limpos com sucesso!');
      loadProducts();
    } catch (error) {
      console.error('Erro ao limpar dados:', error);
      toast.error(getErrorMessage(error, 'Erro ao limpar dados'));
    }
  };

  // Abrir modal de edição sem cascata N+1
  const openEditModal = (product: ButcherProduct) => {
    setSelectedProduct(product);
    setEditForm({
      name: product.name,
      price: product.price,
      position: product.position,
      is_active: product.is_active,
      codigo: product.codigo,
    });
    setEditDepartmentId(product.department_id || productDeptIdById[product.id] || '');
    setShowEditModal(true);
  };

  const columns = [
    {
      key: 'position',
      label: 'Posição',
      render: (product: ButcherProduct) => (
        <span className="inline-flex items-center justify-center w-8 h-8 bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 rounded-full text-sm font-medium tabular-nums">
          {product.position}
        </span>
      ),
    },
    {
      key: 'codigo',
      label: 'Código',
      render: (product: ButcherProduct) => (
        <div className="font-mono text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded inline-block">
          {product.codigo}
        </div>
      ),
    },
    {
      key: 'name',
      label: 'Nome do Produto',
      render: (product: ButcherProduct) => (
        <div className="font-medium text-gray-900 dark:text-white">{product.name}</div>
      ),
    },
    {
      key: 'department',
      label: 'Departamento',
      render: (product: ButcherProduct) => (
        <div className="text-gray-700 dark:text-gray-300">{productDeptNameById[product.id] || '—'}</div>
      ),
    },
    {
      key: 'price',
      label: 'Preço',
      render: (product: ButcherProduct) => (
        <div className="font-medium text-green-600 dark:text-green-400 tabular-nums">
          {butcherService.formatPrice(product.price)}
        </div>
      ),
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (product: ButcherProduct) => (
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
            product.is_active
              ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-300'
          }`}
        >
          {product.is_active ? 'Ativo' : 'Inativo'}
        </span>
      ),
    },
    {
      key: 'created_at',
      label: 'Criado em',
      render: (product: ButcherProduct) => (
        <span className="text-gray-600 dark:text-gray-400 tabular-nums">
          {new Date(product.created_at).toLocaleDateString('pt-BR')}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Ações',
      render: (product: ButcherProduct) => (
        <div className="flex space-x-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openEditModal(product)}
            className="text-yellow-600 hover:text-yellow-700 dark:text-yellow-400 dark:hover:text-yellow-300"
            aria-label={`Editar ${product.name}`}
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleDelete(product)}
            className="text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
            aria-label={`Excluir ${product.name}`}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  const stats = butcherService.getProductStats(filteredProducts);

  const paginatedProducts = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredProducts.slice(startIndex, startIndex + pageSize);
  }, [filteredProducts, currentPage, pageSize]);

  const selectClassName =
    'w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent';

  return (
    <ContainerLayout animation="fade">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Produtos</h1>
            <p className="text-gray-600 dark:text-gray-400">
              Gerencie produtos e configurações dos painéis
            </p>
          </div>
          <div className="flex space-x-3">
            <Button onClick={() => setShowCreateModal(true)}>
              <Plus className="h-4 w-4" />
              <span>Novo Produto</span>
            </Button>
          </div>
        </div>

        {/* Estatísticas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-6 rounded-lg shadow-sm">
            <div className="flex items-center">
              <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                <Package className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Total de Produtos</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums">{stats.total}</p>
              </div>
            </div>
          </div>
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-6 rounded-lg shadow-sm">
            <div className="flex items-center">
              <div className="p-2 bg-green-100 dark:bg-green-900/30 rounded-lg">
                <DollarSign className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Produtos Ativos</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums">{stats.active}</p>
              </div>
            </div>
          </div>
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-6 rounded-lg shadow-sm">
            <div className="flex items-center">
              <div className="p-2 bg-gray-100 dark:bg-gray-700 rounded-lg">
                <Package className="h-6 w-6 text-gray-600 dark:text-gray-300" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Produtos Inativos</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums">{stats.inactive}</p>
              </div>
            </div>
          </div>
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-6 rounded-lg shadow-sm">
            <div className="flex items-center">
              <div className="p-2 bg-yellow-100 dark:bg-yellow-900/30 rounded-lg">
                <DollarSign className="h-6 w-6 text-yellow-600 dark:text-yellow-400" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Preço Médio</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                  {butcherService.formatPrice(stats.averagePrice)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Ações Rápidas */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-6 rounded-lg shadow-sm">
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Ações Rápidas</h3>
          <div className="flex flex-wrap items-end gap-3">
            <Button variant="outline" onClick={handleExport}>
              <Download className="h-4 w-4" />
              <span>Exportar JSON</span>
            </Button>
            <Button variant="outline" onClick={handleExportTxt}>
              <FileText className="h-4 w-4" />
              <span>Exportar TXT</span>
            </Button>
            <div className="relative">
              <input
                ref={fileInputRef}
                type="file"
                id="import-file"
                className="hidden"
                accept=".json,.txt"
                onChange={handleImport}
              />
              <Button
                variant="outline"
                type="button"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                <span>Importar Dados</span>
              </Button>
            </div>
            {isAdmin && (
              <Button
                variant="outline"
                onClick={handleClearData}
                className="text-red-600 dark:text-red-400 border-red-300 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-900/20"
              >
                <Trash2 className="h-4 w-4" />
                <span>Limpar Dados</span>
              </Button>
            )}
            <div className="ml-auto w-full sm:w-64">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Filtrar por Departamento
              </label>
              <select
                value={filterDepartmentId}
                onChange={(e) => setFilterDepartmentId(e.target.value)}
                className={selectClassName}
              >
                <option value="">Todos os departamentos</option>
                {departments.map(dep => (
                  <option key={dep.id} value={dep.id}>
                    {dep.name}
                  </option>
                ))}
              </select>
              {departmentsError && (
                <p className="text-xs text-red-600 dark:text-red-400 mt-1">{departmentsError}</p>
              )}
            </div>
          </div>
        </div>

        {/* Busca */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-6 rounded-lg shadow-sm">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
            <input
              type="text"
              placeholder="Buscar por nome ou código..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2 w-full border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Tabela */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-sm">
          <Table
            data={paginatedProducts}
            columns={columns}
            loading={loading}
            emptyMessage="Nenhum produto encontrado"
            pagination={{
              current: currentPage,
              pageSize: pageSize,
              total: filteredProducts.length,
              onChange: (page) => setCurrentPage(page),
            }}
          />
        </div>

        {/* Modal de Criação */}
        <Modal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          title="Criar Novo Produto"
        >
          <div className="space-y-4">
            <Input
              label="Código do Produto"
              value={createForm.codigo}
              onChange={(e) => setCreateForm({ ...createForm, codigo: e.target.value })}
              placeholder="Digite o código do produto (10 dígitos)"
              maxLength={10}
            />

            <Input
              label="Nome do Produto"
              value={createForm.name}
              onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
              placeholder="Digite o nome do produto"
            />

            <Input
              label="Preço (R$)"
              type="number"
              step="0.01"
              min="0"
              value={createForm.price}
              onChange={(e) => setCreateForm({ ...createForm, price: parseFloat(e.target.value) || 0 })}
              placeholder="0.00"
            />

            <Input
              label="Posição (1-100)"
              type="number"
              min="1"
              max="100"
              value={createForm.position}
              onChange={(e) => setCreateForm({ ...createForm, position: parseInt(e.target.value, 10) || 1 })}
              placeholder="Digite a posição no grid"
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Departamento
              </label>
              <select
                value={createDepartmentId}
                onChange={(e) => setCreateDepartmentId(e.target.value)}
                className={selectClassName}
              >
                <option value="">
                  {departmentsLoading ? 'Carregando...' : 'Selecione um departamento'}
                </option>
                {departments.map(dep => (
                  <option key={dep.id} value={dep.id}>
                    {dep.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="create_is_active"
                checked={createForm.is_active}
                onChange={(e) => setCreateForm({ ...createForm, is_active: e.target.checked })}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-gray-600 rounded"
              />
              <label htmlFor="create_is_active" className="ml-2 block text-sm text-gray-900 dark:text-gray-200">
                Produto ativo
              </label>
            </div>

            <div className="flex justify-end space-x-3 pt-4">
              <Button variant="outline" onClick={() => setShowCreateModal(false)}>
                Cancelar
              </Button>
              <Button onClick={handleCreate}>Criar Produto</Button>
            </div>
          </div>
        </Modal>

        {/* Modal de Edição */}
        <Modal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          title="Editar Produto"
        >
          <div className="space-y-4">
            <Input
              label="Código do Produto"
              value={editForm.codigo || ''}
              onChange={(e) => setEditForm({ ...editForm, codigo: e.target.value })}
              placeholder="Digite o código do produto (10 dígitos)"
              maxLength={10}
            />

            <Input
              label="Nome do Produto"
              value={editForm.name || ''}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              placeholder="Digite o nome do produto"
            />

            <Input
              label="Preço (R$)"
              type="number"
              step="0.01"
              min="0"
              value={editForm.price || 0}
              onChange={(e) => setEditForm({ ...editForm, price: parseFloat(e.target.value) || 0 })}
              placeholder="0.00"
            />

            <Input
              label="Posição (1-100)"
              type="number"
              min="1"
              max="100"
              value={editForm.position || 1}
              onChange={(e) => setEditForm({ ...editForm, position: parseInt(e.target.value, 10) || 1 })}
              placeholder="Digite a posição no grid"
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Departamento
              </label>
              <select
                value={editDepartmentId}
                onChange={(e) => setEditDepartmentId(e.target.value)}
                className={selectClassName}
              >
                <option value="">
                  {departmentsLoading ? 'Carregando...' : 'Selecione um departamento'}
                </option>
                {departments.map(dep => (
                  <option key={dep.id} value={dep.id}>
                    {dep.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="edit_is_active"
                checked={editForm.is_active ?? true}
                onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-gray-600 rounded"
              />
              <label htmlFor="edit_is_active" className="ml-2 block text-sm text-gray-900 dark:text-gray-200">
                Produto ativo
              </label>
            </div>

            <div className="flex justify-end space-x-3 pt-4">
              <Button variant="outline" onClick={() => setShowEditModal(false)}>
                Cancelar
              </Button>
              <Button onClick={handleEdit}>Salvar Alterações</Button>
            </div>
          </div>
        </Modal>
      </div>
    </ContainerLayout>
  );
};

export default ButcherAdminPage;
