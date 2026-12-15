import type { SharePostInstructionsData } from './loadSharePostInstructionsData';

interface PostInstructionsDetailsAndPromptSectionProps {
  data: SharePostInstructionsData;
}

/** Renderiza dados comerciais do produto, campanhas ativas e bloco completo de prompt para IA. */
export function PostInstructionsDetailsAndPromptSection({
  data,
}: PostInstructionsDetailsAndPromptSectionProps) {
  const {
    productName,
    productPrice,
    productOldPrice,
    productCatalogUrl,
    activeCampaigns,
    allModels,
    officialBadgeUrl,
    promptConstants,
  } = data;

  return (
    <>
      <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h2 className="text-sm font-black text-indigo-400 uppercase tracking-wider">
          2. Dados Fiscais e Comerciais do Produto
        </h2>
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80">
            <span className="text-slate-500 font-bold block mb-1">Nome do Produto</span>
            <span className="text-slate-200 font-bold text-sm">{productName}</span>
          </div>
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80">
            <span className="text-slate-500 font-bold block mb-1">Preço Atual / De-Por</span>
            <span className="text-emerald-400 font-black text-sm">
              R$ {Number(productPrice).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
            {productOldPrice > productPrice && (
              <span className="text-slate-500 line-through text-xs ml-2">
                R$ {Number(productOldPrice).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            )}
          </div>
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 sm:col-span-2">
            <span className="text-slate-500 font-bold block mb-1">
              Página Oficial do Produto (Catálogo)
            </span>
            <a
              href={productCatalogUrl}
              target="_blank"
              rel="noreferrer"
              className="text-indigo-400 hover:underline font-mono text-xs break-all"
            >
              {productCatalogUrl}
            </a>
          </div>
        </div>
      </section>

      <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h2 className="text-sm font-black text-indigo-400 uppercase tracking-wider">
          3. Campanhas Disponíveis ({activeCampaigns.length})
        </h2>
        <div className="space-y-4">
          {activeCampaigns.map((camp) => {
            const campModels = allModels.filter((model) => model.campaign_id === camp.id);
            return (
              <div
                key={camp.id}
                className="bg-slate-950 p-5 rounded-xl border border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <h3 className="font-bold text-slate-100">{camp.name}</h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    ID: {camp.slug || camp.id}
                  </span>
                </div>

                {camp.instructions && (
                  <p className="text-xs text-slate-300 bg-slate-900/50 p-3 rounded-lg border border-slate-800/50">
                    <strong className="text-slate-400 block mb-1">Instruções Gerais:</strong>
                    {camp.instructions}
                  </p>
                )}

                <div className="space-y-2 pt-2">
                  <span className="text-[11px] font-bold text-slate-400 block">
                    Elementos Visuais ({campModels.length}):
                  </span>
                  <div className="grid sm:grid-cols-2 gap-2 text-xs">
                    {campModels.map((model) => (
                      <div
                        key={model.id}
                        className="bg-slate-900 p-3 rounded-lg border border-slate-800/60 space-y-1"
                      >
                        <span className="font-bold text-indigo-300 text-[11px] block">
                          {model.element_type}
                        </span>
                        <p className="text-slate-300 text-[11px] line-clamp-3">
                          {model.prompt || model.instructions}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
        <h2 className="text-sm font-black text-amber-400 uppercase tracking-wider">
          4. Prompt Estruturado Pronto para ChatGPT / Gemini
        </h2>
        <p className="text-xs text-slate-400">
          Copie o bloco abaixo e cole diretamente na sua IA externa preferida (ChatGPT, Gemini ou
          Midjourney/DALL-E) para gerar a imagem final.
        </p>

        <pre className="bg-slate-950 p-5 rounded-xl border border-slate-800 text-xs font-mono text-emerald-400 whitespace-pre-wrap overflow-x-auto select-all max-h-96">
          {`==================================================
MÓVEIS MORANTE — INSTRUÇÕES DE CRIAÇÃO DE POST
==================================================

${promptConstants.absoluteFidelityRule}

PRODUTO: ${productName}
URL DO CATÁLOGO: ${productCatalogUrl}
PREÇO: R$ ${Number(productPrice).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}

${promptConstants.renderedImagesSection}

==================================================
ASSETS OFICIAIS (NÃO RECRIAR / NÃO REDESENHAR)
==================================================
${promptConstants.officialAssetMasterRule}

${promptConstants.officialLogoStrictInstructions}
${officialBadgeUrl ? `\n--------------------------------------------------\n\n${promptConstants.officialBadgeStrictInstructions}` : ''}

REGRAS GERAIS DE MARCA:
- Respeitar paleta visual e ambientação realista de alta qualidade.
- Não distorcer dimensões e proporções do produto.
- Manter iluminação natural e aconchegante.
- As fotos fornecidas em IMAGENS OFICIAIS DO PRODUTO são a fonte visual de verdade.
- Assets oficiais (logo, selos) são arquivos gráficos prontos: NUNCA redesenhe, recrie ou estilize.
- Se a IA não puder inserir o asset fielmente, deixe o espaço reservado em vez de inventar uma marca.

CAMPANHAS DISPONÍVEIS:
${activeCampaigns.map((campaign) => `- ${campaign.name}: ${campaign.instructions || 'Sem instruções adicionais'}`).join('\n')}
`}
        </pre>
      </section>
    </>
  );
}
