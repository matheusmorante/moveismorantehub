import { callOpenAIDirect } from '../aiDirectClient';
import {
  extractDescriptionText,
  sanitizeGeneratedProductDescription,
} from './productCatalogTextHelpers';

/** Reúne geração e aperfeiçoamento completo de descrições comerciais estruturadas para catálogo. */
export const productCatalogDescriptionService = {
  async improveProductDescription(data: {
    currentDescription: string;
    title: string;
    material?: string;
    brand?: string;
    line?: string;
    model?: string;
    modelOrLine?: string;
    width?: string | number;
    height?: string | number;
    depth?: string | number;
    weight?: string | number;
    technicalValues?: Record<string, any>;
  }): Promise<{ improvedDescription: string }> {
    const technicalInfoText =
      data.technicalValues && Object.keys(data.technicalValues).length > 0
        ? Object.entries(data.technicalValues)
            .filter(([key, val]) => {
              if (val === undefined || val === null || String(val).trim() === '') return false;
              // Cor NUNCA deve ser incluída na descrição do produto (pertence às variações)
              if (key.trim().toLowerCase() === 'cor') return false;
              return true;
            })
            .map(([key, val]) => {
              const lowerKey = key.trim().toLowerCase();
              if (
                lowerKey === 'modelo/linha' ||
                lowerKey === 'linha/modelo' ||
                lowerKey === 'modelo / linha' ||
                lowerKey === 'linha / modelo'
              ) {
                return `- Linha e/ou Modelo informado: ${val}`;
              }
              return `- ${key}: ${val}`;
            })
            .join('\n')
        : '';

    const prompt = `Você é um redator expert em e-commerce de móveis e decoração no Brasil, com habilidade de criar textos que convertem visitantes em compradores.

═══════════════════════════════════════
REGRA ABSOLUTA — NUNCA INVENTE NADA:
• Use SOMENTE as informações fornecidas nos campos abaixo, incluindo TODAS as Informações Técnicas fornecidas.
• NÃO adicione características, materiais, funcionalidades ou especificações que NÃO estejam explicitamente nos dados fornecidos.
• Se um campo estiver como "Não informado" ou "Não informada", IGNORE esse campo — não mencione e não deduza nada sobre ele.
• Seu papel é REESCREVER com linguagem melhor e rica, incorporando harmoniosamente todas as especificações técnicas, não CRIAR informações novas.
═══════════════════════════════════════

DIRETRIZ MANDATÓRIA — MODELO E LINHA:
• NUNCA escreva o termo "Modelo/Linha" ou "Linha/Modelo" com barra "/" na descrição gerada ou na lista de características. A barra "/" é estritamente proibida.
• Um produto pode ter somente a Linha, somente o Modelo, ou ter ambos (Linha e Modelo):
  - Se houver apenas a Linha: apresente como "Linha: [Nome da Linha]".
  - Se houver apenas o Modelo: apresente como "Modelo: [Nome do Modelo]".
  - Se houver ambos (Linha e Modelo): apresente ambos separadamente ("Linha: [Nome da Linha]" e "Modelo: [Nome do Modelo]").
  - Se o dado fornecido for um valor único informado para Modelo/Linha (ex: "Paris", "Dallas", "Supreme"): analise pelo contexto se corresponde a uma Linha (coleção de móveis) ou a um Modelo do produto e apresente como "Linha: [Valor]" ou "Modelo: [Valor]". Caso represente ambos, apresente de forma elegante sem nenhuma barra "/".

DIRETRIZ MANDATÓRIA — COR:
• A característica "Cor" NUNCA deve ser apresentada na descrição nem na lista de características. As cores pertencem às variações do produto no e-commerce e cada variação terá sua própria cor selecionável pelo cliente. Portanto, NUNCA inclua "Cor:" na lista de características e não mencione cores específicas no texto comercial.

COMO INTERPRETAR O NOME DO PRODUTO (MUITO IMPORTANTE):
• O nome do produto geralmente segue o padrão: [Tipo] [Linha/Modelo] [Complemento].
• Exemplos de nomes e como interpretá-los:
  - "Balcão Copa para Pia" → Tipo: Balcão | Linha/Modelo: Copa | Uso: para pia (ambiente: cozinha)
  - "Guarda Roupa Sidney 6 Portas" → Tipo: Guarda Roupa | Linha/Modelo: Sidney | Especificações: 6 Portas
  - "Cômoda Arizona 4 Gavetas" → Tipo: Cômoda | Linha/Modelo: Arizona | Especificações: 4 Gavetas
• Palavras como "Copa", "Sidney", "Arizona", "Dallas" são NOMES DE LINHA OU MODELO, não ambientes.
• O ambiente real é inferido pelo tipo e uso do produto (pia → cozinha, guarda roupa → quarto, etc.).
• NUNCA use o nome da linha como se fosse um ambiente.

ESTRUTURA OBRIGATÓRIA DA RESPOSTA:
1. PRIMEIRO PARÁGRAFO — deve ser chamativo, envolvente e persuasivo:
   • Comece diretamente pelo nome completo do produto.
   • Destaque o diferencial principal que está nos dados e nas informações técnicas (ex: quantidade de portas, tipo de porta, gavetas, material, etc.).
   • Use linguagem que crie desejo e conexão emocional com o cliente.
   • Seja específico usando apenas o que está nos dados — sem invenções.
2. Uma linha vazia.
3. A linha "Características:" (obrigatória caso haja características ou informações técnicas informadas).
4. Lista das características — inclua detalhadamente as Informações Técnicas informadas (ex: Tipo de Porta, Quantidade de portas, Quantidade de gavetas, Material, Tecido, etc.), sem asteriscos e sem hífens no início de cada linha.
   • Apresente "Linha: ..." e/ou "Modelo: ..." conforme aplicável (NUNCA com barra "/").
   • NUNCA inclua a característica "Cor: ...".
5. Uma linha vazia (somente se houver dimensões informadas).
6. A linha "Dimensões:" seguida de Altura, Largura, Profundidade e Peso — somente os campos que foram informados.

DADOS DO PRODUTO (use SOMENTE estes):
- Nome/Título: ${data.title}
- Descrição atual: ${data.currentDescription || 'Não informada'}
- Material: ${data.material || 'Não informado'}
- Marca/Fornecedor: ${data.brand || 'Não informado'}
${data.line ? `- Linha: ${data.line}` : ''}
${data.model ? `- Modelo: ${data.model}` : ''}
${!data.line && !data.model && data.modelOrLine ? `- Linha e/ou Modelo: ${data.modelOrLine}` : ''}
- Altura: ${data.height ? data.height + ' cm' : 'Não informada'}
- Largura: ${data.width ? data.width + ' cm' : 'Não informada'}
- Profundidade: ${data.depth ? data.depth + ' cm' : 'Não informada'}
- Peso: ${data.weight ? data.weight + ' kg' : 'Não informado'}
${technicalInfoText ? `\nINFORMAÇÕES TÉCNICAS ADICIONAIS:\n${technicalInfoText}\n` : ''}

REGRAS FINAIS:
- Retorne apenas o texto da descrição, sem blocos markdown (\`\`\`), sem saudações, sem notas explicativas.
- Se os dados forem insuficientes para criar uma lista de características, omita essa seção.
- NUNCA escreva informações que não estejam nos dados acima.`;

    try {
      const textResponse = await callOpenAIDirect(prompt, false, {
        tier: 'lite',
        moduleSource: 'products',
        operation: 'catalog_improve_description',
      });
      if (!textResponse.trim()) {
        throw new Error(
          'A IA retornou uma resposta vazia. Verifique se o produto tem título e descrição preenchidos.'
        );
      }
      return {
        improvedDescription: sanitizeGeneratedProductDescription(
          extractDescriptionText(textResponse)
        ).trim(),
      };
    } catch (error: any) {
      console.error('Erro ao aperfeiçoar descrição com IA:', error);
      throw new Error(error.message || 'Falha ao gerar nova descrição.', { cause: error });
    }
  },

  async generateDescriptionFromInformativeText(data: {
    productName: string;
    informativeText: string;
    brand?: string;
    model?: string;
    categoryName?: string;
  }): Promise<{ description: string }> {
    const prompt = `Você é um redator expert em e-commerce de móveis e decoração no Brasil, especializado em textos persuasivos de alta conversão.
Sua missão é gerar uma descrição comercial elegante, atraente e vendedora para o produto a partir das informações e anotações brutas fornecidas abaixo.

══════════════════════════════════════════════════════════════════
DADOS BASE DO PRODUTO:
- Nome do Produto: ${data.productName}
- Marca / Fabricante: ${data.brand || 'Não informada'}
- Modelo e/ou Linha: ${data.model || 'Não informado'}
- Categoria: ${data.categoryName || 'Móveis'}

TEXTO INFORMATIVO / ANOTAÇÕES BRUTAS:
"${data.informativeText}"
══════════════════════════════════════════════════════════════════

ESTRUTURA OBRIGATÓRIA DA RESPOSTA:
1. PRIMEIRO PARÁGRAFO: Envolvente e persuasivo, apresentando o produto pelo nome e destacando seus diferenciais e conforto/beleza no ambiente.
2. Uma linha vazia.
3. A linha "Características:" (obrigatória caso haja detalhes, materiais ou funções nas anotações).
4. Lista das características identificadas (materiais, estrutura, portas, gavetas, acabamento, etc.), sem asteriscos e sem hífens no início de cada linha.
5. Uma linha vazia (caso haja medidas informadas).
6. A linha "Dimensões:" seguida de Altura, Largura, Profundidade e Peso (apenas o que foi informado no texto).

REGRAS:
- Retorne apenas o texto da descrição gerada, sem blocos markdown (\`\`\`), sem saudações e sem comentários fora da descrição.
- Use exclusivamente dados presentes no texto informativo ou inferíveis do tipo de móvel sem inventar especificações técnicas inexistentes.
- NUNCA use o termo com barra "Modelo/Linha" ou "Linha/Modelo". Se houver linha, use "Linha: [Nome]"; se houver modelo, use "Modelo: [Nome]"; se houver ambos, apresente separadamente.
- NUNCA inclua a característica "Cor" na descrição nem na lista de características (as cores são definidas pelas variações do produto no catálogo).`;

    try {
      const textResponse = await callOpenAIDirect(prompt, false, {
        tier: 'lite',
        moduleSource: 'products',
        operation: 'catalog_generate_description_informative',
      });
      if (!textResponse.trim()) {
        throw new Error('A IA retornou uma resposta vazia. Tente novamente com mais detalhes.');
      }
      return {
        description: sanitizeGeneratedProductDescription(
          extractDescriptionText(textResponse)
        ).trim(),
      };
    } catch (error: any) {
      console.error('[aiProductCatalogService.generateDescriptionFromInformativeText] Erro:', error);
      throw new Error(
        error.message || 'Falha ao gerar descrição a partir do texto informativo.',
        { cause: error }
      );
    }
  },
};
