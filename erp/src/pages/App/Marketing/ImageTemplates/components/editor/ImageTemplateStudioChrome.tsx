import type React from 'react';
import { type ImageTemplateDesign } from '../../../../../../../../shared-utils/catalogImageTemplate';
import type { TestArtifactIdentity } from '../../../../../../../../shared-utils/testing/testArtifactPolicy';
import { setTestArtifactMode } from '../../../../../../../../shared-utils/testing/testArtifactContext';
import type { ImageTemplateSummary } from '../../imageTemplateService';

interface ImageTemplateEditorHeaderProps {
  title: string;
  design: ImageTemplateDesign;
  record: ImageTemplateSummary | null;
  busy: boolean;
  canMarkTest: boolean | undefined;
  testContext: TestArtifactIdentity | null;
  onLeave: () => void;
  onCommitDesign: (next: ImageTemplateDesign) => void;
}

/** Cabeçalho superior do estúdio de modelos de imagem. */
export function ImageTemplateEditorHeader({
  title,
  design,
  record,
  busy,
  canMarkTest,
  testContext,
  onLeave,
  onCommitDesign,
}: ImageTemplateEditorHeaderProps) {
  return (
    <header className="ct-header">
      <nav aria-label="Localização">
        <button type="button" className="ct-link" disabled={busy} onClick={onLeave}>
          Modelos de imagem
        </button>
        <i className="bi bi-chevron-right" aria-hidden="true" />
        <h1>{title}</h1>
      </nav>
      <p>Crie e edite modelos de imagem para os produtos do ERP.</p>
      {canMarkTest && (
        <label className="ct-checkbox">
          <input
            type="checkbox"
            checked={!!design.testArtifact}
            disabled={busy || !!record}
            onChange={(event) =>
              onCommitDesign(
                setTestArtifactMode({ design }, 'design', event.target.checked, testContext).design
              )
            }
          />
          Modelo de teste desta execução
        </label>
      )}
      {design.testArtifact && (
        <small className="ct-muted">
          Modelo identificado como teste e vinculado ao operador desta execução.
        </small>
      )}
    </header>
  );
}

interface ImageTemplateEditorFooterProps {
  error: string;
  message: string;
  busy: boolean;
  exportDisabled: boolean;
  exporting: boolean;
  isSubmitting: boolean;
  onLeave: () => void;
  onDownload: () => void;
}

/** Rodapé com feedback de validação/salvamento, exportação PNG e envio do modelo. */
export function ImageTemplateEditorFooter({
  error,
  message,
  busy,
  exportDisabled,
  exporting,
  isSubmitting,
  onLeave,
  onDownload,
}: ImageTemplateEditorFooterProps) {
  return (
    <footer className="ct-editor-footer">
      <div className="ct-editor-feedback">
        {error ? (
          <span role="alert" className="ct-error">
            {error}
          </span>
        ) : (
          message && <span role="status">{message}</span>
        )}
      </div>
      <button className="ct-button" type="button" disabled={busy} onClick={onLeave}>
        Voltar
      </button>
      <button
        className="ct-button"
        type="button"
        disabled={exportDisabled}
        onClick={onDownload}
      >
        <i className="bi bi-download" aria-hidden="true" />
        {exporting ? 'Gerando PNG…' : 'Baixar PNG'}
      </button>
      <button className="ct-button ct-primary" type="submit" disabled={busy}>
        {isSubmitting ? 'Salvando…' : 'Salvar'}
      </button>
    </footer>
  );
}
