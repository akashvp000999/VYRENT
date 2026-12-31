interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[100] max-w-[calc(100vw-32px)] px-4 py-2 rounded-full bg-[#1C1C1E]/95 backdrop-blur border border-[#323236] text-white text-xs font-medium text-center shadow-xl pointer-events-none"
    >
      {message}
    </div>
  );
}
