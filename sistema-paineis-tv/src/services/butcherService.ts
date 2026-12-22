import { api } from './api';

export interface ButcherProduct {
  id: string;
  codigo: string;
  name: string;
  price: number;
  position: number;
  is_active: boolean;
  department_id?: string | null;
  department_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ButcherConfig {
  polling_interval: number;
  title?: string;
  footer_text?: string;
}

export interface CreateButcherProductData {
  codigo: string;
  name: string;
  price: number;
  position?: number;
  is_active?: boolean;
  department_id?: string;
}

export interface UpdateButcherProductData {
  codigo?: string;
  name?: string;
  price?: number;
  position?: number;
  is_active?: boolean;
  department_id?: string;
}

class ButcherService {
  // CRUD de Produtos
  async getProducts(): Promise<ButcherProduct[]> {
    const response = await api.get('/acougue/produtos');
    return Array.isArray(response) ? response : [];
  }

  async getActiveProducts(): Promise<ButcherProduct[]> {
    const response = await api.get('/acougue/produtos/ativos');
    return Array.isArray(response) ? response : [];
  }

  async createProduct(data: CreateButcherProductData): Promise<ButcherProduct> {
    return api.post('/acougue/produtos', data);
  }

  async updateProduct(id: string, data: UpdateButcherProductData): Promise<ButcherProduct> {
    return api.put(`/acougue/produtos/${id}`, data);
  }

  async deleteProduct(id: string): Promise<void> {
    await api.delete(`/acougue/produtos/${id}`);
  }

  // Configurações
  async getConfig(): Promise<ButcherConfig> {
    return api.get('/acougue/config');
  }

  async updateConfig(data: Partial<ButcherConfig>): Promise<ButcherConfig> {
    return api.post('/acougue/config', data);
  }

  // Import/Export
  async exportData(): Promise<any> {
    return api.get('/acougue/export');
  }

  async exportDataTxt(): Promise<string> {
    const products = await this.getProducts();
    let textContent = '';

    products.forEach(produto => {
      const precoStr = produto.price.toFixed(2);
      const precoLimpo = precoStr.replace('.', '');
      const precoFormatado = precoLimpo.padStart(4, '0') + '00';
      const nomeFormatado = produto.name.toUpperCase();
      const codigo = produto.codigo.padStart(10, '0');
      textContent += `${codigo}${precoFormatado}${nomeFormatado}kg\n`;
    });

    return textContent;
  }

  async importData(data: any): Promise<{ message: string; imported_count: number }> {
    return api.post('/acougue/import-processed', data);
  }

  async clearData(): Promise<{ message: string }> {
    return api.delete('/acougue/produtos/clear-all');
  }

  // Validações
  validateProductData(data: CreateButcherProductData | UpdateButcherProductData): string[] {
    const errors: string[] = [];

    if ('name' in data && (!data.name || data.name.trim().length < 2)) {
      errors.push('Nome deve ter pelo menos 2 caracteres');
    }

    if ('price' in data && (data.price === undefined || data.price < 0)) {
      errors.push('Preço deve ser um valor positivo');
    }

    if ('position' in data && (data.position === undefined || data.position < 1 || data.position > 100)) {
      errors.push('Posição deve ser entre 1 e 100');
    }

    return errors;
  }

  // Formatação
  formatPrice(price: number): string {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(price);
  }

  // Organização de produtos por posição
  organizeByPosition(products: ButcherProduct[]): ButcherProduct[] {
    return products
      .filter(product => product.is_active)
      .sort((a, b) => a.position - b.position);
  }

  // Obter posições disponíveis
  getAvailablePositions(products: ButcherProduct[]): number[] {
    const usedPositions = products
      .filter(p => p.is_active)
      .map(p => p.position);

    const allPositions = Array.from({ length: 100 }, (_, i) => i + 1);
    return allPositions.filter(pos => !usedPositions.includes(pos)).slice(0, 24);
  }

  // Estatísticas
  getProductStats(products: ButcherProduct[]) {
    const safeProducts = products || [];
    const active = safeProducts.filter(p => p.is_active);
    const inactive = safeProducts.filter(p => !p.is_active);
    const totalValue = active.reduce((sum, p) => sum + p.price, 0);
    const averagePrice = active.length > 0 ? totalValue / active.length : 0;

    return {
      total: safeProducts.length,
      active: active.length,
      inactive: inactive.length,
      totalValue,
      averagePrice,
      occupiedPositions: active.length,
      availablePositions: 24 - active.length,
    };
  }
}

export const butcherService = new ButcherService();
