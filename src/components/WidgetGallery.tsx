import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Calendar,
  CheckSquare,
  Clock,
  CloudSun,
  FileText,
  Headphones,
  Plus,
  Search,
  Timer,
  X,
} from 'lucide-react';
import { WIDGET_CATALOG } from '../data/catalog';
import { useAnimatedPresence } from '../lib/useAnimatedPresence';
import { DesktopWidget, WidgetType } from '../types';

interface WidgetGalleryProps {
  open: boolean;
  onClose: () => void;
  activeWidgets: DesktopWidget[];
  isEditing: boolean;
  onToggleEdit: () => void;
  onAddWidget: (type: WidgetType) => void;
  onRemoveWidget: (id: string) => void;
}

const ICONS: Record<WidgetType, React.ReactNode> = {
  clock: <Clock size={18} />,
  calendar: <Calendar size={18} />,
  weather: <CloudSun size={18} />,
  tasks: <CheckSquare size={18} />,
  focus: <Timer size={18} />,
  notes: <FileText size={18} />,
  bookmarks: <Bookmark size={18} />,
  ambient: <Headphones size={18} />,
  search: <Search size={18} />,
};

export function WidgetGallery({
  open,
  onClose,
  activeWidgets,
  isEditing,
  onToggleEdit,
  onAddWidget,
  onRemoveWidget,
}: WidgetGalleryProps) {
  const [query, setQuery] = useState('');
  const { rendered, exiting } = useAnimatedPresence(open, 160);

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WIDGET_CATALOG;
    return WIDGET_CATALOG.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
    );
  }, [query]);

  if (!rendered) return null;

  return (
    <div
      className="fixed inset-0 z-[1150] flex items-center justify-center p-4"
      onMouseDown={onClose}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 bg-black/25 backdrop-blur-[2px] ${
          exiting ? 'animate-os-backdrop-out' : 'animate-os-backdrop-in'
        }`}
      />
      <div
        role="dialog"
        aria-label="Widget Gallery"
        onMouseDown={(e) => e.stopPropagation()}
        className={`os-glass-popover relative z-10 flex max-h-[82vh] w-full max-w-[660px] flex-col overflow-hidden rounded-2xl text-[var(--os-text)] ${
          exiting ? 'animate-os-modal-out' : 'animate-os-modal-in'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[var(--os-divider)] px-5 py-4">
          <div>
            <h2 className="font-display text-[17px] font-semibold">
              Desktop Widgets
            </h2>
            <p className="text-[12.5px] text-[var(--os-text-muted)]">
              Add widgets to your desktop, then drag or resize them in edit mode.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleEdit}
              className="rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-3 py-1.5 text-[12px] font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap"
            >
              {isEditing ? 'Lock Layout' : 'Arrange Widgets'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Widget Gallery"
              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/8 dark:hover:bg-white/12"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Widget search bar */}
        <div className="border-b border-[var(--os-divider)] px-5 py-3">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-3 py-2">
            <Search size={15} className="shrink-0 text-[var(--os-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search widgets (e.g. weather, clock, search)…"
              aria-label="Search widgets"
              className="w-full min-w-0 bg-transparent text-[13px] outline-none placeholder:text-[var(--os-text-muted)]"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear widget search"
                onClick={() => setQuery('')}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--os-text-muted)] hover:bg-black/8 hover:text-[var(--os-text)] dark:hover:bg-white/12"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="os-scroll flex-1 overflow-y-auto p-5">
          {filteredCatalog.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[var(--os-text-muted)]">
              No widgets match "{query.trim()}".
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredCatalog.map((item) => {
              const count = activeWidgets.filter((w) => w.type === item.type).length;
              return (
                <div
                  key={item.type}
                  className="flex items-start gap-3.5 rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-3.5"
                >
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: 'var(--os-accent)' }}
                  >
                    {ICONS[item.type]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-[13.5px] font-semibold">
                        {item.name}
                      </h3>
                      {count > 0 && (
                        <span className="text-[11px] text-[var(--os-text-muted)]">
                          · {count} active
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[12px] leading-snug text-[var(--os-text-muted)]">
                      {item.description}
                    </p>
                    <button
                      type="button"
                      onClick={() => onAddWidget(item.type)}
                      className="mt-2.5 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] font-medium text-white transition-opacity hover:opacity-90"
                      style={{ backgroundColor: 'var(--os-accent)' }}
                    >
                      <Plus size={12} />
                      Add Widget
                    </button>
                  </div>
                </div>
              );
            })}
            </div>
          )}

          {activeWidgets.length > 0 && (
            <div className="mt-6 border-t border-[var(--os-divider)] pt-4">
              <h3 className="font-display mb-2.5 text-[13px] font-semibold text-[var(--os-text-muted)]">
                Currently on Desktop
              </h3>
              <div className="flex flex-wrap gap-2">
                {activeWidgets.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center gap-2 rounded-lg border border-[var(--os-divider)] bg-[var(--os-glass-surface)] px-2.5 py-1.5 text-[12px]"
                  >
                    <span className="font-medium">{w.title}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${w.title}`}
                      onClick={() => onRemoveWidget(w.id)}
                      className="text-[var(--os-text-muted)] hover:text-rose-500"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
