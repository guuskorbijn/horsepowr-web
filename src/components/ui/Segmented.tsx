'use client';

import Link from 'next/link';
import { cn } from '@/lib/cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

/**
 * The one segmented control (same as the phone app's `Segmented`): a sunken
 * pill track with a white raised thumb on the active option. Use it for a
 * view switch (Day · Week · Board), never for filters (chips) or actions.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the group. */
  label: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(TRACK, className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(ITEM, active ? ACTIVE : IDLE)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const TRACK = 'inline-flex rounded-pill bg-surface-muted p-1';
const ITEM =
  'flex h-9 min-w-[72px] items-center justify-center rounded-pill px-4 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-200';
const ACTIVE = 'bg-surface text-text-primary shadow-[var(--shadow-card)]';
const IDLE = 'text-text-secondary hover:text-text-primary';

/** The same control when each option is a URL (view switches kept in the query). */
export function SegmentedNav<T extends string>({
  options,
  value,
  label,
  className,
}: {
  options: readonly (SegmentedOption<T> & { href: string })[];
  value: T;
  label: string;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn(TRACK, className)}>
      {options.map((o) => (
        <Link
          key={o.value}
          href={o.href}
          aria-current={o.value === value ? 'page' : undefined}
          className={cn(ITEM, o.value === value ? ACTIVE : IDLE)}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}
