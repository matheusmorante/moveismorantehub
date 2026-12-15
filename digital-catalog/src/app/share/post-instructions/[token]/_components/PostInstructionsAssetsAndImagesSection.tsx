import type { SharePostInstructionsData } from './loadSharePostInstructionsData';

interface PostInstructionsAssetsAndImagesSectionProps {
  data: SharePostInstructionsData;
}

/** Estado exibido quando o token de compartilhamento foi revogado ou é inválido. */
export function ShareTokenUnavailableView() {
  return (
    <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6 font-sans">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center shadow-xl">
        <div className="w-16 h-16 bg-red-500/10 border border-red-500/30 text-red-400 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-black">
          ✕
        </div>
        <h1 className="text-xl font-black text-slate-100 mb-2">Instruções Indisponíveis</h1>
        <p className="text-sm text-slate-400 mb-6">
          Este link de instruções para IA foi revogado ou expirou. Solicite um novo link ao
          operador do sistema ERP.
        </p>
      </div>
    </main>
  );
}

/** Renderiza regra de fidelidade, assets oficiais (logo/selo) e imagens oficiais do produto. */
export function PostInstructionsAssetsAndImagesSection({
  data,
}: PostInstructionsAssetsAndImagesSectionProps) {
  const { officialLogoUrl, officialBadgeUrl, officialBadgeName, validation, productImages } = data;

  return (
    <>
      <section className="bg-red-950/40 border border-red-900/60 rounded-2xl p-6 space-y-2">
        <div className="flex items-center gap-2 text-red-400 font-black text-sm uppercase tracking-wider">
          <span>🛡️</span>
          <span>Regra de Fidelidade Absoluta (Anti-Alucinação)</span>
        </div>
        <p className="text-xs text-red-200/90 leading-relaxed">
          As fotos abaixo são a fonte visual de verdade. A IA <strong>NÃO</strong> deve redesenhar
          o móvel, inventar modelo semelhante, alterar número de portas, puxadores, gavetas, pés ou
          combinar peças de variações diferentes. Apenas o cenário/ambientação de fundo pode ser
          gerado pela IA.
        </p>
      </section>

      <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-emerald-400 uppercase tracking-wider">
            Assets Oficiais da Marca (Não Recriar / Preservar Fielmente)
          </h2>
          <span className="text-[10px] font-bold text-slate-400 bg-slate-800 px-2.5 py-0.5 rounded-full">
            Arquivos gráficos prontos
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex items-center gap-3">
            <div className="w-16 h-16 rounded-lg border border-slate-700 bg-slate-900 flex items-center justify-center p-1 shrink-0 overflow-hidden shadow">
              <img
                src={officialLogoUrl}
                alt="Logo Oficial Móveis Morante"
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded border border-emerald-500/30">
                Logo Oficial
              </span>
              <p className="text-xs font-bold text-white mt-1">Móveis Morante</p>
              <a
                href={officialLogoUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[10px] font-mono text-indigo-400 hover:underline block truncate mt-0.5"
                title={officialLogoUrl}
              >
                {officialLogoUrl}
              </a>
            </div>
          </div>

          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex items-center gap-3">
            {officialBadgeUrl ? (
              <>
                <div className="w-16 h-16 rounded-lg border border-purple-800/60 bg-purple-950/30 flex items-center justify-center p-1 shrink-0 overflow-hidden shadow">
                  <img
                    src={officialBadgeUrl}
                    alt={officialBadgeName}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-purple-300 bg-purple-500/20 px-2 py-0.5 rounded border border-purple-500/30">
                    Selo Oficial
                  </span>
                  <p className="text-xs font-bold text-white mt-1 truncate">
                    {officialBadgeName}
                  </p>
                  <a
                    href={officialBadgeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] font-mono text-purple-400 hover:underline block truncate mt-0.5"
                    title={officialBadgeUrl}
                  >
                    {officialBadgeUrl}
                  </a>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3 w-full">
                <div className="w-16 h-16 rounded-lg border border-dashed border-slate-800 bg-slate-900/40 flex items-center justify-center text-slate-500 text-xs shrink-0">
                  —
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                    Selo de Oportunidade
                  </span>
                  <p className="text-xs font-semibold text-slate-300 mt-1">
                    Nenhum (produto sem oportunidade)
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Nenhum badge deve ser gerado ou inserido pela IA.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-indigo-400 uppercase tracking-wider">
            1. Imagens Oficiais do Produto
          </h2>
          {validation.valid ? (
            <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2.5 py-0.5 rounded-full">
              Fonte visual validada
            </span>
          ) : (
            <span className="text-[10px] font-bold text-amber-400 bg-amber-950/60 border border-amber-800/60 px-2.5 py-0.5 rounded-full">
              Foto principal ausente
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 bg-indigo-500/20 px-2 py-0.5 rounded w-fit">
              Principal (Dominante)
            </span>
            {productImages.primary ? (
              <img
                src={productImages.primary.url}
                alt="Principal"
                className="w-full aspect-square object-cover rounded-lg border-2 border-indigo-500 shadow-md"
              />
            ) : (
              <div className="w-full aspect-square rounded-lg border border-dashed border-red-500/50 flex items-center justify-center text-xs text-red-400">
                Sem foto principal
              </div>
            )}
            <p className="text-xs font-semibold text-slate-200 truncate mt-1">
              {productImages.primary?.variationName || productImages.primaryVariation?.name}
            </p>
          </div>

          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded w-fit">
              Visão Aberta / Interna
            </span>
            {productImages.openView ? (
              <img
                src={productImages.openView.url}
                alt="Visão Aberta"
                className="w-full aspect-square object-cover rounded-lg border-2 border-amber-500 shadow-md"
              />
            ) : (
              <div className="w-full aspect-square rounded-lg border border-dashed border-slate-800 flex items-center justify-center text-xs text-slate-500">
                Não aplicável / Opcional
              </div>
            )}
            <p className="text-xs text-slate-400 truncate mt-1">
              {productImages.openView ? 'Estrutura e divisões internas' : 'Sem foto interna'}
            </p>
          </div>

          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-300 bg-purple-500/20 px-2 py-0.5 rounded w-fit">
              Variações ({productImages.variations?.length || 0})
            </span>
            {productImages.variations && productImages.variations.length > 0 ? (
              <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-1 scrollbar-thin scrollbar-thumb-slate-700">
                {productImages.variations.map((variation, index) => (
                  <div key={`${variation.variationId}-${index}`} className="text-center">
                    <img
                      src={variation.url}
                      alt={variation.variationName}
                      className="w-full aspect-square object-cover rounded border border-slate-700 hover:border-purple-400 transition"
                    />
                    <span className="block text-[9px] text-slate-300 truncate mt-1">
                      {variation.variationName}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="w-full aspect-square rounded-lg border border-dashed border-slate-800 flex items-center justify-center text-xs text-slate-500">
                Sem variações adicionais
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
