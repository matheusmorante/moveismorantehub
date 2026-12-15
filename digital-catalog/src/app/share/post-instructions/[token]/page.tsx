import { Metadata } from 'next';
import Link from 'next/link';
import { loadSharePostInstructionsData } from './_components/loadSharePostInstructionsData';
import {
  PostInstructionsAssetsAndImagesSection,
  ShareTokenUnavailableView,
} from './_components/PostInstructionsAssetsAndImagesSection';
import { PostInstructionsDetailsAndPromptSection } from './_components/PostInstructionsDetailsAndPromptSection';

export const metadata: Metadata = {
  title: 'Móveis Morante — Instruções de Criação de Post (IA)',
  description:
    'Especificação técnica e prompt estruturado para criação de post visual para IA externa (ChatGPT / Gemini).',
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    nocache: true,
  },
};

interface PageProps {
  params: Promise<{
    token: string;
  }>;
}

export default async function SharePostInstructionsPage({ params }: PageProps) {
  const { token } = await params;
  const data = await loadSharePostInstructionsData(token);

  if (!data) {
    return <ShareTokenUnavailableView />;
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[11px] px-2.5 py-0.5 rounded-full font-bold">
                MÓVEIS MORANTE — ESPECIFICAÇÃO DE POST PARA IA
              </span>
            </div>
            <h1 className="text-2xl font-black text-white">{data.productName}</h1>
            <p className="text-xs text-slate-400 mt-1">
              Link de compartilhamento de contexto para ChatGPT / Gemini (Token v4)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/share/post-instructions/${token}/json`}
              target="_blank"
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold px-4 py-2 rounded-xl transition-colors"
            >
              📄 Baixar JSON Spec
            </Link>
          </div>
        </header>

        <PostInstructionsAssetsAndImagesSection data={data} />
        <PostInstructionsDetailsAndPromptSection data={data} />
      </div>
    </main>
  );
}
