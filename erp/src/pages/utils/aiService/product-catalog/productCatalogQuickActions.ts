import { callOpenAIDirect } from '../aiDirectClient';
import { extractDescriptionText, parseJsonSafe } from './productCatalogTextHelpers';

/** Gera textos curtos, títulos de marketplace, cores, nomes de combo e faixas de preço com IA. */
export const productCatalogQuickActions = {
  async generateDescription(productData: {
    productName: string;
    category: string;
    unitPrice: number;
    promptTemplate?: string;
  }): Promise<{ description: string }> {
    if (!productData.productName) throw new Error('Nome do produto é obrigatório');
    const prompt = `Gere uma descrição profissional para venda do produto abaixo para o catálogo da loja:
Produto: ${productData.productName}
Categoria: ${productData.category || 'Móveis'}
Preço: R$ ${productData.unitPrice || 0}
${productData.promptTemplate ? `Diretriz: ${productData.promptTemplate}` : ''}
Retorne apenas o texto da descrição, sem títulos markdown ou saudações.`;

    try {
      const textResponse = await callOpenAIDirect(prompt, false, {
        tier: 'lite',
        moduleSource: 'products',
        operation: 'catalog_generate_description',
      });
      return { description: extractDescriptionText(textResponse) };
    } catch (error) {
      console.warn('[aiProductCatalogService.generateDescription] Falha ao gerar descrição:', error);
      return { description: '' };
    }
  },

  async generateMarketplaceTitle(data: {
    description: string;
    material?: string;
    differential?: string;
  }): Promise<{ title: string }> {
    if (!data.description) throw new Error('Título base/descrição é obrigatório');
    const prompt = `Você é um especialista em SEO e títulos para e-commerce e catálogo de móveis.
Gere um título atraente, claro e otimizado (em LETRAS MAIÚSCULAS) para o seguinte item:
Produto / Descrição: ${data.description}
Material: ${data.material || 'Não informado'}
Diferencial: ${data.differential || 'Não informado'}

Retorne APENAS um objeto JSON no formato exato: {"title": "TITULO DO PRODUTO AQUI EM MAIUSCULAS"}
Nenhum texto fora do JSON.`;

    try {
      const textResponse = await callOpenAIDirect(prompt, true, {
        tier: 'lite',
        moduleSource: 'products',
        operation: 'catalog_marketplace_title',
      });
      const parsed = parseJsonSafe(textResponse, { title: data.description });
      return { title: String(parsed.title || data.description).toUpperCase() };
    } catch {
      return { title: data.description.toUpperCase() };
    }
  },

  async extractProductColor(description: string): Promise<string | null> {
    if (!description || !description.trim()) return null;

    const prompt = `Você é um especialista em catálogo de móveis e decodificação de títulos de notas fiscais.
Sua tarefa é extrair a COR ou ACABAMENTO do móvel a partir da descrição abaixo.

DESCRIÇÃO DO PRODUTO:
"${description}"

REGRAS:
1. Extraia o nome exato da cor, estampa ou combinação de cores e tecidos (ex: "Cinamomo/Off White", "Cinamomo/off/veludo bege", "Marfim", "Nature/Preto", "Freijó", "Branco Brilho", "Grafite").
2. Remova medidas (ex: 120CM, 1.80m), códigos numéricos de modelo ou referências (ex: 16930.1-230, 4CAD, C/GRADE).
3. Se o produto não tiver cor identificável, retorne "color": null.
4. Retorne APENAS um objeto JSON no formato exato: {"color": "Nome da Cor ou null"}
Nenhum texto adicional fora do JSON.`;

    try {
      const textResponse = await callOpenAIDirect(prompt, true, {
        tier: 'lite',
        moduleSource: 'products',
        operation: 'catalog_extract_color',
      });
      const parsed = parseJsonSafe<{ color: string | null }>(textResponse, { color: null });
      if (parsed.color && typeof parsed.color === 'string' && parsed.color.trim()) {
        return parsed.color.trim();
      }
      return null;
    } catch (error) {
      console.warn('[aiProductCatalogService.extractProductColor] Falha na chamada OpenAI:', error);
      return null;
    }
  },

  async generateProductDescription(data: {
    title: string;
    material?: string;
    dimensions?: string;
    brand?: string;
    line?: string;
    mainDifferential?: string;
    colors?: string;
    notIncluded?: string;
    type: 'whatsapp' | 'ecommerce';
  }): Promise<{ description: string }> {
    const isWhatsapp = data.type === 'whatsapp';
    const prompt = `Você é um redator de vendas para Móveis Morante.
Escreva uma descrição atraente do produto para envio via ${isWhatsapp ? 'WhatsApp' : 'Catálogo Online'}.
Produto: ${data.title}
Material: ${data.material || 'Não informado'}
Dimensões: ${data.dimensions || 'Não informado'}
Marca/Fornecedor: ${data.brand || 'Não informado'}
Linha: ${data.line || 'Não informado'}
Diferencial: ${data.mainDifferential || 'Não informado'}
Cores: ${data.colors || 'Não informado'}
Não Acompanha: ${data.notIncluded || 'Não informado'}

Formate com parágrafos curtos, emojis elegantes e liste características e medidas.
Retorne apenas o texto da descrição.`;

    try {
      const textResponse = await callOpenAIDirect(prompt, false, {
        tier: 'lite',
        moduleSource: 'products',
        operation: 'catalog_product_description',
      });
      return { description: extractDescriptionText(textResponse) };
    } catch (error) {
      console.warn(
        '[aiProductCatalogService.generateProductDescription] Falha ao gerar descrição:',
        error
      );
      return { description: '' };
    }
  },

  async generateComboName(items: string): Promise<{ name: string }> {
    const prompt = `Crie um nome comercial chamativo para um conjunto/combo composto pelos itens: ${items}.
Retorne APENAS o JSON: {"name": "NOME DO COMBO"}`;

    try {
      const textResponse = await callOpenAIDirect(prompt, true, {
        tier: 'lite',
        moduleSource: 'products',
        operation: 'catalog_combo_name',
      });
      const parsed = parseJsonSafe(textResponse, { name: `COMBO ${items.toUpperCase()}` });
      return { name: parsed.name };
    } catch {
      return { name: `COMBO ${items.toUpperCase()}` };
    }
  },

  async suggestPrices(data: {
    description: string;
    costPrice: number;
    material?: string;
    differential?: string;
  }) {
    if (!data.description || !data.costPrice) {
      throw new Error('Título e Preço de Custo são obrigatórios');
    }
    const prompt = `Você é um consultor financeiro de precificação para varejo de móveis no Brasil.
Com base no custo de R$ ${data.costPrice} do produto "${data.description}" (Material: ${data.material || 'Geral'}), sugira 3 faixas de preço de venda (competitivo/baixo, padrão/médio, premium/alto).
Retorne APENAS um JSON no formato:
{
  "low": { "price": número, "margin": porcentagem_numérica },
  "medium": { "price": número, "margin": porcentagem_numérica },
  "high": { "price": número, "margin": porcentagem_numérica }
}`;

    const c = data.costPrice;
    const defaultFallback = {
      low: { price: Number((c * 1.3).toFixed(2)), margin: 30 },
      medium: { price: Number((c * 1.5).toFixed(2)), margin: 50 },
      high: { price: Number((c * 1.8).toFixed(2)), margin: 80 },
    };

    try {
      const textResponse = await callOpenAIDirect(prompt, true, {
        tier: 'lite',
        moduleSource: 'products',
        operation: 'catalog_suggest_prices',
      });
      return parseJsonSafe(textResponse, defaultFallback);
    } catch {
      return defaultFallback;
    }
  },
};
