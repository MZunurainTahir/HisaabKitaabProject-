import { createContext, useCallback, useContext, useRef, useState } from 'react';

const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

/** Success / error messages that disappear by themselves (optionally with an Undo button). */
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const show = useCallback((message, { kind = 'success', action } = {}) => {
    clearTimeout(timer.current);
    setToast({ message, kind, action });
    timer.current = setTimeout(() => setToast(null), action ? 6000 : 3500);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div className={`toast toast-${toast.kind}`}>
            <span>{toast.message}</span>
            {toast.action && (
              <button type="button" className="toast-action" onClick={() => { toast.action.run(); setToast(null); }}>{toast.action.label}</button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
