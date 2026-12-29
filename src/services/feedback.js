// Barramento leve e sem dependências para Toasts e Modal de Confirmação

let nextId = 1;
const toastListeners = new Set();
const confirmListeners = new Set();

function emitToast(type, message, duration = 4500) {
  const texto = String(message || '').trim();
  if (!texto) return;
  const item = { id: nextId++, type, message: texto, duration };
  toastListeners.forEach((fn) => fn(item));
}

export const toast = {
  success: (msg, duration) => emitToast('success', msg, duration),
  error: (msg, duration = 6000) => emitToast('error', msg, duration),
  warning: (msg, duration = 5000) => emitToast('warning', msg, duration),
  info: (msg, duration) => emitToast('info', msg, duration),
};

export function subscribeToast(listener) {
  toastListeners.add(listener);
  return () => toastListeners.delete(listener);
}

export function confirmarAcao(options) {
  const config =
    typeof options === 'string'
      ? { title: 'Confirmar ação', message: options }
      : options || {};

  return new Promise((resolve) => {
    if (confirmListeners.size === 0) {
      resolve(window.confirm(config.message || config.title || 'Deseja continuar?'));
      return;
    }
    const payload = {
      title: config.title || 'Confirmar ação',
      message: config.message || '',
      confirmText: config.confirmText || 'Confirmar',
      cancelText: config.cancelText || 'Cancelar',
      variant: config.variant || 'danger', // 'danger' | 'warning' | 'primary'
      resolve,
    };
    confirmListeners.forEach((fn) => fn(payload));
  });
}

export function subscribeConfirm(listener) {
  confirmListeners.add(listener);
  return () => confirmListeners.delete(listener);
}
