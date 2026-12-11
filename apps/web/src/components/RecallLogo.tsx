import { cn } from '@/lib/utils';

export function RecallLogo({
  size = 'md',
  centered = false,
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  centered?: boolean;
  className?: string;
}) {
  const heightClass = size === 'sm' ? 'h-7' : size === 'lg' ? 'h-12' : 'h-9';

  return (
    <div
      className={cn(
        'inline-flex items-center select-none',
        centered && 'justify-center',
        className,
      )}
    >
      <img
        src="/recall-logo.png"
        alt="Recall"
        className={cn('w-auto object-contain', heightClass)}
      />
    </div>
  );
}
