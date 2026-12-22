import { DesktopWidget, WidgetSize } from '../types';

export interface LayoutRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const WIDGET_SIZE_DIMS: Record<WidgetSize, { w: number; h: number }> = {
  sm: { w: 196, h: 158 },
  md: { w: 244, h: 164 },
  lg: { w: 320, h: 164 },
};

export const ICON_DIMS = { w: 80, h: 88 };
export const LAYOUT_GRID = 16;

export interface SnapResult {
  x: number;
  y: number;
}

/**
 * Snaps a dragged item silently to matching sibling edges first, then clean
 * spacing gutters, then its drag origin row/column, and finally the 16px grid.
 */
export function snapPositionToSiblings(
  rawX: number,
  rawY: number,
  w: number,
  h: number,
  originX: number,
  originY: number,
  others: LayoutRect[],
  bounds: LayoutBounds,
  snapToGrid: boolean,
  spacing = 12,
  threshold = 12
): SnapResult {
  const clampX = (v: number) =>
    Math.max(bounds.minX, Math.min(Math.max(bounds.minX, bounds.maxX), v));
  const clampY = (v: number) =>
    Math.max(bounds.minY, Math.min(Math.max(bounds.minY, bounds.maxY), v));

  if (!snapToGrid) {
    return { x: clampX(rawX), y: clampY(rawY) };
  }

  type Candidate = { pos: number; dist: number; priority: number };
  const xCandidates: Candidate[] = [];
  const yCandidates: Candidate[] = [];

  const considerX = (pos: number, priority: number, maxDist = threshold) => {
    const dist = Math.abs(rawX - pos);
    if (dist <= maxDist) {
      xCandidates.push({ pos: clampX(pos), dist, priority });
    }
  };
  const considerY = (pos: number, priority: number, maxDist = threshold) => {
    const dist = Math.abs(rawY - pos);
    if (dist <= maxDist) {
      yCandidates.push({ pos: clampY(pos), dist, priority });
    }
  };

  for (const obs of others) {
    // Priority 0: exact edge alignments with same-kind siblings (fixes 2-4px offsets effortlessly)
    considerX(obs.x, 0, threshold);
    considerX(obs.x + obs.w - w, 0, threshold);
    considerY(obs.y, 0, threshold);
    considerY(obs.y + obs.h - h, 0, threshold);

    // Priority 1: clean spacing gutters beside neighbors
    considerX(obs.x + obs.w + spacing, 1, 10);
    considerX(obs.x - w - spacing, 1, 10);
    considerY(obs.y + obs.h + spacing, 1, 10);
    considerY(obs.y - h - spacing, 1, 10);
  }

  // Priority 2: keep drag straight along origin row/column when no sibling is nearby
  considerX(originX, 2, 10);
  considerY(originY, 2, 10);

  const pickBest = (list: Candidate[]) => {
    if (list.length === 0) return null;
    list.sort((a, b) => a.priority - b.priority || a.dist - b.dist);
    return list[0];
  };

  const bestX = pickBest(xCandidates);
  const bestY = pickBest(yCandidates);

  return {
    x: bestX ? bestX.pos : clampX(Math.round(rawX / LAYOUT_GRID) * LAYOUT_GRID),
    y: bestY ? bestY.pos : clampY(Math.round(rawY / LAYOUT_GRID) * LAYOUT_GRID),
  };
}

export function rectsOverlap(a: LayoutRect, b: LayoutRect, gap = 0): boolean {
  return (
    a.x < b.x + b.w + gap &&
    a.x + a.w + gap > b.x &&
    a.y < b.y + b.h + gap &&
    a.y + a.h + gap > b.y
  );
}

function hasSignificantOverlap(
  a: LayoutRect,
  b: LayoutRect,
  minOverlap: number
): boolean {
  const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return overlapX >= minOverlap && overlapY >= minOverlap;
}

export function clampToBounds(
  x: number,
  y: number,
  bounds: LayoutBounds
): { x: number; y: number } {
  return {
    x: Math.max(bounds.minX, Math.min(Math.max(bounds.minX, bounds.maxX), x)),
    y: Math.max(bounds.minY, Math.min(Math.max(bounds.minY, bounds.maxY), y)),
  };
}

export function getWidgetRect(
  widget: DesktopWidget,
  sizeOverride?: WidgetSize
): LayoutRect {
  const size = sizeOverride ?? widget.size;
  const fallback = WIDGET_SIZE_DIMS[size];
  if (!sizeOverride && typeof document !== 'undefined') {
    const el = document.querySelector<HTMLElement>(
      `[data-widget-id="${CSS.escape(widget.id)}"]`
    );
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        return {
          x: widget.x,
          y: widget.y,
          w: Math.max(fallback.w, Math.round(r.width)),
          h: Math.max(fallback.h, Math.round(r.height)),
        };
      }
    }
  }
  return { x: widget.x, y: widget.y, w: fallback.w, h: fallback.h };
}

function isFree(
  rect: LayoutRect,
  obstacles: LayoutRect[],
  bounds: LayoutBounds,
  gap: number
): boolean {
  if (
    rect.x < bounds.minX ||
    rect.y < bounds.minY ||
    rect.x > Math.max(bounds.minX, bounds.maxX) ||
    rect.y > Math.max(bounds.minY, bounds.maxY)
  ) {
    return false;
  }
  return !obstacles.some((obs) => rectsOverlap(rect, obs, gap));
}

export function findNearestFreePosition(
  targetX: number,
  targetY: number,
  w: number,
  h: number,
  obstacles: LayoutRect[],
  bounds: LayoutBounds,
  gap = 12,
  snapToGrid = false
): { x: number; y: number } {
  const snap = (v: number) =>
    snapToGrid ? Math.round(v / LAYOUT_GRID) * LAYOUT_GRID : Math.round(v);

  const base = clampToBounds(snap(targetX), snap(targetY), bounds);
  if (isFree({ x: base.x, y: base.y, w, h }, obstacles, bounds, gap)) {
    return base;
  }

  // Also test exact un-snapped clamped position
  const rawClamped = clampToBounds(targetX, targetY, bounds);
  if (isFree({ x: rawClamped.x, y: rawClamped.y, w, h }, obstacles, bounds, gap)) {
    return rawClamped;
  }

  const candidates: { x: number; y: number }[] = [];

  const pushCandidate = (cx: number, cy: number) => {
    const clamped = clampToBounds(cx, cy, bounds);
    candidates.push(clamped);
    if (snapToGrid) {
      candidates.push(clampToBounds(snap(clamped.x), snap(clamped.y), bounds));
    }
  };

  // 1. Edge-hugging candidates along every overlapping obstacle
  for (const obs of obstacles) {
    if (!rectsOverlap({ x: rawClamped.x, y: rawClamped.y, w, h }, obs, gap)) {
      continue;
    }
    const leftX = obs.x - w - gap;
    const rightX = obs.x + obs.w + gap;
    const topY = obs.y - h - gap;
    const bottomY = obs.y + obs.h + gap;

    pushCandidate(leftX, rawClamped.y);
    pushCandidate(rightX, rawClamped.y);
    pushCandidate(rawClamped.x, topY);
    pushCandidate(rawClamped.x, bottomY);

    // Corners around obstacle (useful when wedged between two widgets)
    pushCandidate(leftX, topY);
    pushCandidate(leftX, bottomY);
    pushCandidate(rightX, topY);
    pushCandidate(rightX, bottomY);
  }

  let best: { x: number; y: number } | null = null;
  let bestDist = Infinity;

  for (const c of candidates) {
    if (!isFree({ x: c.x, y: c.y, w, h }, obstacles, bounds, gap)) continue;
    const dist = Math.hypot(c.x - targetX, c.y - targetY);
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }

  if (best) return best;

  // 2. Fallback outward spiral scan in 24px increments so tight clusters still resolve
  const step = 24;
  for (let radius = step; radius <= 800; radius += step) {
    for (let dx = -radius; dx <= radius; dx += step) {
      for (const dy of [-radius, radius]) {
        const c = clampToBounds(rawClamped.x + dx, rawClamped.y + dy, bounds);
        if (isFree({ x: c.x, y: c.y, w, h }, obstacles, bounds, gap)) {
          const dist = Math.hypot(c.x - targetX, c.y - targetY);
          if (dist < bestDist) {
            bestDist = dist;
            best = c;
          }
        }
      }
    }
    for (let dy = -radius + step; dy < radius; dy += step) {
      for (const dx of [-radius, radius]) {
        const c = clampToBounds(rawClamped.x + dx, rawClamped.y + dy, bounds);
        if (isFree({ x: c.x, y: c.y, w, h }, obstacles, bounds, gap)) {
          const dist = Math.hypot(c.x - targetX, c.y - targetY);
          if (dist < bestDist) {
            bestDist = dist;
            best = c;
          }
        }
      }
    }
    if (best) return best;
  }

  return rawClamped;
}

export interface MovableItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'widget' | 'icon';
}

function tryPushHorizontal(
  item: MovableItem,
  dir: 'left' | 'right',
  occupied: LayoutRect[],
  bounds: LayoutBounds,
  pushGap: number,
  snapToGrid: boolean
): { x: number; y: number } | null {
  const snap = (v: number) =>
    snapToGrid ? Math.round(v / LAYOUT_GRID) * LAYOUT_GRID : Math.round(v);

  let tryX = item.x;
  const minX = bounds.minX;
  const maxX = Math.max(bounds.minX, bounds.maxX);
  const tryY = Math.max(bounds.minY, Math.min(Math.max(bounds.minY, bounds.maxY), item.y));

  for (let step = 0; step < 12; step++) {
    const candidate: LayoutRect = { x: tryX, y: tryY, w: item.w, h: item.h };
    // Only collide on actual overlap so items can sit snugly side-by-side
    const hit = occupied.find((obs) => rectsOverlap(candidate, obs, 0));
    if (!hit) {
      if (step === 0) {
        return tryX >= minX && tryX <= maxX ? { x: tryX, y: tryY } : null;
      }
      const snappedX = snapToGrid
        ? dir === 'right'
          ? Math.ceil(tryX / LAYOUT_GRID) * LAYOUT_GRID
          : Math.floor(tryX / LAYOUT_GRID) * LAYOUT_GRID
        : snap(tryX);
      const snappedRect: LayoutRect = { x: snappedX, y: tryY, w: item.w, h: item.h };
      if (
        snappedX >= minX &&
        snappedX <= maxX &&
        !occupied.some((obs) => rectsOverlap(snappedRect, obs, 0))
      ) {
        return { x: snappedX, y: tryY };
      }
      if (tryX >= minX && tryX <= maxX) {
        return { x: tryX, y: tryY };
      }
      return null;
    }
    const nextX = dir === 'right' ? hit.x + hit.w + pushGap : hit.x - item.w - pushGap;
    if (nextX < minX || nextX > maxX) return null;
    tryX = nextX;
  }

  return null;
}

function findDirectionalSpot(
  item: MovableItem,
  occupied: LayoutRect[],
  bounds: LayoutBounds,
  pushGap: number,
  snapToGrid: boolean,
  preferDirection: 'left' | 'right'
): { x: number; y: number } {
  const snap = (v: number) =>
    snapToGrid ? Math.round(v / LAYOUT_GRID) * LAYOUT_GRID : Math.round(v);

  // 1. Try preferred direction first (move right -> push others left; move left -> push others right)
  const primary = tryPushHorizontal(item, preferDirection, occupied, bounds, pushGap, snapToGrid);
  if (primary) return primary;

  // 2. If preferred edge is full, try the opposite horizontal direction
  const opposite: 'left' | 'right' = preferDirection === 'right' ? 'left' : 'right';
  const secondary = tryPushHorizontal(item, opposite, occupied, bounds, pushGap, snapToGrid);
  if (secondary) return secondary;

  // 3. Wrap cleanly to the next row below the blockers
  const blockers = occupied.filter((obs) =>
    rectsOverlap({ x: item.x, y: item.y, w: item.w, h: item.h }, obs, 0)
  );
  if (blockers.length > 0) {
    const belowY = Math.max(...blockers.map((b) => b.y + b.h + pushGap));
    const maxX = Math.max(bounds.minX, bounds.maxX);
    const maxY = Math.max(bounds.minY, bounds.maxY);
    if (belowY <= maxY) {
      for (const startX of [item.x, bounds.minX]) {
        const clampedX = Math.max(bounds.minX, Math.min(maxX, snap(startX)));
        if (isFree({ x: clampedX, y: belowY, w: item.w, h: item.h }, occupied, bounds, 0)) {
          return { x: clampedX, y: belowY };
        }
      }
    }
  }

  // 4. Final fallback: nearest completely open position inside bounds (0px trigger gap)
  return findNearestFreePosition(
    item.x,
    item.y,
    item.w,
    item.h,
    occupied,
    bounds,
    0,
    snapToGrid
  );
}

/**
 * Locks `anchorRect` where the user is dragging/dropping an item and locks every
 * item that does NOT meaningfully touch `anchorRect` in place. Only items that
 * actually touch/overlap the dragged widget are pushed aside in `preferDirection`
 * ('left' when dragging right, 'right' when dragging left), so far widgets never
 * get chain-pushed.
 */
export function reflowItemsPreferRight(
  anchorRect: LayoutRect,
  others: MovableItem[],
  vw: number,
  vh: number,
  snapToGrid = false,
  preferDirection: 'left' | 'right' = 'right'
): Record<string, { x: number; y: number }> {
  const occupied: LayoutRect[] = [anchorRect];
  const moved: Record<string, { x: number; y: number }> = {};

  // Partition into items actually touching the dragged item vs untouched/far items.
  // Untouched items stay firmly locked in place and never get chain-pushed.
  const touching: MovableItem[] = [];
  for (const item of others) {
    const minTrigger = item.kind === 'widget' ? 20 : 10;
    const currentRect: LayoutRect = { x: item.x, y: item.y, w: item.w, h: item.h };
    if (hasSignificantOverlap(currentRect, anchorRect, minTrigger)) {
      touching.push(item);
    } else {
      occupied.push(currentRect);
    }
  }

  // Process widgets before icons and sort along the push direction
  touching.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'widget' ? -1 : 1;
    if (Math.abs(a.y - b.y) > 40) return a.y - b.y;
    return preferDirection === 'left' ? b.x - a.x : a.x - b.x;
  });

  for (const item of touching) {
    const pushGap = item.kind === 'widget' ? 12 : 8;
    const bounds: LayoutBounds =
      item.kind === 'widget'
        ? {
            minX: 12,
            minY: 38,
            maxX: Math.max(12, vw - item.w - 12),
            maxY: Math.max(38, vh - item.h - 84),
          }
        : {
            minX: 8,
            minY: 36,
            maxX: Math.max(8, vw - item.w - 8),
            maxY: Math.max(36, vh - 104),
          };

    const next = findDirectionalSpot(
      item,
      occupied,
      bounds,
      pushGap,
      snapToGrid,
      preferDirection
    );
    occupied.push({ x: next.x, y: next.y, w: item.w, h: item.h });
    if (next.x !== item.x || next.y !== item.y) {
      moved[item.id] = next;
    }
  }

  return moved;
}
