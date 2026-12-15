import { toast } from 'react-toastify';

const CHATGPT_PROJECT_URL =
  'https://chatgpt.com/g/g-p-6a9d93e0c74c8191ade047ff2bc6c334-criador-de-post/project';

/**
 * Opens the ChatGPT post creator project in a background tab and preserves focus on the ERP tab.
 */
export function openChatGptProjectInBackground(): void {
  const isMac =
    typeof navigator !== 'undefined' && /Mac/i.test(navigator.userAgent || navigator.platform);
  const link = document.createElement('a');
  link.href = CHATGPT_PROJECT_URL;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    view: window,
    ctrlKey: !isMac,
    metaKey: isMac,
    button: 0,
  });

  if (!link.dispatchEvent(event)) {
    const win = window.open(CHATGPT_PROJECT_URL, '_blank');
    if (win) {
      try {
        win.blur();
      } catch {
        /* ignore popup focus errors */
      }
    }
  }

  window.focus();
  setTimeout(() => window.focus(), 50);
  setTimeout(() => window.focus(), 200);

  toast.info(
    'Projeto ChatGPT aberto em segundo plano! Você continua aqui para copiar as imagens e o prompt.',
    { autoClose: 3500 }
  );
}
