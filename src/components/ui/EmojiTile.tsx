import { cn } from '@/lib/cn';
import { healthKindEmoji } from '@/lib/healthEmoji';

const TONES = {
  neutral: 'bg-surface-muted',
  info: 'bg-primary-soft',
  warning: 'bg-[var(--pill-warning-bg)]',
  danger: 'bg-[var(--pill-danger-bg)]',
} as const;

/** The care-kind emoji in a 36 px tinted rounded square — the phone app's
 *  health row icon. Decorative: the kind is always also written out. */
export function EmojiTile({
  kind,
  tone = 'neutral',
  className,
}: {
  kind: string;
  tone?: keyof typeof TONES;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-[18px] leading-none', TONES[tone], className)}
    >
      {healthKindEmoji(kind)}
    </span>
  );
}
