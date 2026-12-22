'use client';

import type { DragEvent, MouseEvent } from 'react';
import { cn } from '@/lib/cn';
import { TYPE_ACCENT } from '@/services/calendar/eventTypeAccent';
import type { BoardItem } from '@/services/planning/planningBoard';

/** Two letters for a chip: the person's initials, else the activity's first two letters. */
export function chipLetters(item: Pick<BoardItem, 'initials' | 'activityLabel' | 'title'>): string {
  const source = item.initials ?? item.activityLabel ?? item.title;
  return source.replace(/\s+/g, '').slice(0, 2).toUpperCase() || '·';
}

/**
 * One agenda item on the board. Colour = the activity type, else the event
 * type. Done = filled, planned = outlined, not done = struck and faded,
 * cancelled = faded. No ranking or attention colour, ever.
 */
export function BoardChip({
  item,
  selected,
  draggable,
  label,
  onClick,
  onDragStart,
}: {
  item: BoardItem;
  selected: boolean;
  draggable: boolean;
  label: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
}) {
  const colour = item.colour ?? TYPE_ACCENT[item.type];
  const filled = item.status === 'done';
  return (
    <button
      type="button"
      draggable={draggable}
      onDragStart={onDragStart}
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={selected}
      data-status={item.status}
      className={cn(
        'tabular inline-flex h-7 min-w-9 items-center justify-center rounded-md border-2 px-1.5 text-[11px] font-semibold',
        filled ? 'text-white' : 'text-text-primary',
        item.status === 'not_done' && 'line-through opacity-60',
        item.status === 'cancelled' && 'opacity-40',
        selected && 'ring-2 ring-primary ring-offset-1 ring-offset-surface',
        draggable && 'cursor-grab active:cursor-grabbing',
      )}
      style={{ borderColor: colour, backgroundColor: filled ? colour : 'transparent' }}
    >
      {chipLetters(item)}
    </button>
  );
}
