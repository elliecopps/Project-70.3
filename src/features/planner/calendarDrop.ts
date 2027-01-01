export type CalendarDropBounds = {
  date: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

export function clipCalendarDropBounds(
  target: CalendarDropBounds,
  viewport: Pick<CalendarDropBounds, "left" | "top" | "width" | "height">,
): CalendarDropBounds | null {
  const left = Math.max(target.left, viewport.left);
  const top = Math.max(target.top, viewport.top);
  const right = Math.min(
    target.left + target.width,
    viewport.left + viewport.width,
  );
  const bottom = Math.min(
    target.top + target.height,
    viewport.top + viewport.height,
  );
  return right > left && bottom > top
    ? {
        date: target.date,
        left,
        top,
        width: right - left,
        height: bottom - top,
      }
    : null;
}

export function calendarDateAtPoint(
  bounds: readonly CalendarDropBounds[],
  x: number,
  y: number,
): string | null {
  return (
    bounds.find(
      (target) =>
        x >= target.left &&
        x <= target.left + target.width &&
        y >= target.top &&
        y <= target.top + target.height,
    )?.date ?? null
  );
}
