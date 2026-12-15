import type React from 'react';

interface CreateTemplateFileDropHandlersParams {
  setFileDragOver: React.Dispatch<React.SetStateAction<boolean>>;
  onDropImageFile: (file: File) => void;
}

/** Cria handlers de arrastar-e-soltar para adicionar camadas de imagem no editor. */
export function createTemplateFileDropHandlers({
  setFileDragOver,
  onDropImageFile,
}: CreateTemplateFileDropHandlersParams) {
  return {
    onDragEnter: (event: React.DragEvent<HTMLFormElement>) => {
      if (!Array.from(event.dataTransfer.types).includes('Files')) return;
      event.preventDefault();
      setFileDragOver(true);
    },
    onDragOver: (event: React.DragEvent<HTMLFormElement>) => {
      if (!Array.from(event.dataTransfer.types).includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave: (event: React.DragEvent<HTMLFormElement>) => {
      if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) {
        return;
      }
      setFileDragOver(false);
    },
    onDrop: (event: React.DragEvent<HTMLFormElement>) => {
      if (
        !Array.from(event.dataTransfer.types).includes('Files') &&
        event.dataTransfer.files.length === 0
      ) {
        return;
      }
      event.preventDefault();
      setFileDragOver(false);
      const file = event.dataTransfer.files[0];
      if (file) onDropImageFile(file);
    },
  };
}

interface HandleTemplateEditorKeyDownParams {
  event: React.KeyboardEvent<HTMLFormElement>;
  busy: boolean;
  selectionMode: unknown;
  active: { id: string; type: string } | null;
  canRemoveActive: (layer: any) => boolean;
  onMoveHistory: (direction: 'undo' | 'redo') => void;
  onRemoveGrouping: (groupId: string) => void;
  onRemoveLayer: (layer: any) => void;
}

/** Processa atalhos de desfazer/refazer (Ctrl/Cmd+Z/Y) e exclusão (Delete) no editor. */
export function handleTemplateEditorKeyDown({
  event,
  busy,
  selectionMode,
  active,
  canRemoveActive,
  onMoveHistory,
  onRemoveGrouping,
  onRemoveLayer,
}: HandleTemplateEditorKeyDownParams) {
  const target = event.target as HTMLElement;
  if (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !target.isContentEditable &&
    !target.closest('input, textarea, select, [contenteditable], [role="textbox"]')
  ) {
    const key = event.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      if (!busy) onMoveHistory(key === 'y' || event.shiftKey ? 'redo' : 'undo');
      return;
    }
  }
  if (
    event.key !== 'Delete' ||
    busy ||
    selectionMode ||
    !active ||
    (active.type !== 'group' && !canRemoveActive(active)) ||
    (!target.closest('.ct-artboard') &&
      !target.closest('.ct-select-layer[aria-pressed="true"]'))
  ) {
    return;
  }
  event.preventDefault();
  if (active.type === 'group') onRemoveGrouping(active.id);
  else onRemoveLayer(active);
}
