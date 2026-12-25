interface LoadingSpinnerProps {
  label?: string;
  minHeight?: string;
}

export default function LoadingSpinner({
  label = 'Loading...',
  minHeight = 'min-h-[55vh]',
}: LoadingSpinnerProps) {
  return (
    <div className={`flex flex-col items-center justify-center ${minHeight} gap-3`}>
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-slate-200 border-t-[#ff6b00]" />
      {label && <p className="text-sm font-medium text-slate-500">{label}</p>}
    </div>
  );
}
