interface FullscreenDocument extends Document {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

/**
 * Verifica se a Fullscreen API (padrão ou prefixada WebKit) está disponível e habilitada.
 */
export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  const root = document.documentElement as FullscreenElement | null;
  if (!root) return false;
  const enabled = doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled ?? true;
  const hasRequest =
    typeof root.requestFullscreen === 'function' ||
    typeof root.webkitRequestFullscreen === 'function';
  return Boolean(enabled && hasRequest);
}

/**
 * Indica se o documento está atualmente em modo tela cheia.
 */
export function isFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/**
 * Solicita entrada em tela cheia no elemento raiz, falhando silenciosamente quando bloqueado.
 */
export async function enterFullscreen(): Promise<boolean> {
  if (!isFullscreenSupported() || isFullscreen()) {
    return isFullscreen();
  }
  const root = document.documentElement as FullscreenElement;
  try {
    if (typeof root.requestFullscreen === 'function') {
      try {
        await root.requestFullscreen({ navigationUI: 'hide' });
      } catch {
        await root.requestFullscreen();
      }
      return true;
    }
    if (typeof root.webkitRequestFullscreen === 'function') {
      await root.webkitRequestFullscreen();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Sai do modo tela cheia caso esteja ativo.
 */
export async function exitFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined' || !isFullscreen()) {
    return false;
  }
  const doc = document as FullscreenDocument;
  try {
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
      return true;
    }
    if (typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Alterna entre entrar e sair do modo tela cheia.
 */
export async function toggleFullscreen(): Promise<boolean> {
  if (isFullscreen()) {
    await exitFullscreen();
    return false;
  }
  return enterFullscreen();
}

/**
 * Inscreve um ouvinte para mudanças de estado de tela cheia (incluindo Esc nativo).
 */
export function onFullscreenChange(listener: (active: boolean) => void): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }
  const handler = (): void => {
    listener(isFullscreen());
  };
  document.addEventListener('fullscreenchange', handler);
  document.addEventListener('webkitfullscreenchange', handler);
  return () => {
    document.removeEventListener('fullscreenchange', handler);
    document.removeEventListener('webkitfullscreenchange', handler);
  };
}
