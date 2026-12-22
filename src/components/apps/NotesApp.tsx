import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { NoteItem } from '../../types';

interface NotesAppProps {
  notes: NoteItem[];
  onCreateNote: () => string;
  onUpdateNote: (id: string, patch: Partial<Pick<NoteItem, 'title' | 'content'>>) => void;
  onDeleteNote: (id: string) => void;
}

export function NotesApp({
  notes,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: NotesAppProps) {
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
    );
  }, [notes, query]);

  const activeNote =
    notes.find((n) => n.id === selectedId) ?? filtered[0] ?? null;

  const handleNew = () => {
    const id = onCreateNote();
    setSelectedId(id);
  };

  const wordCount = activeNote
    ? activeNote.content.trim().split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <div className="flex h-full min-h-0">
      {/* Notes list sidebar */}
      <aside className="flex w-56 shrink-0 flex-col border-r border-[var(--os-divider)] bg-[var(--os-glass-surface)]">
        <div className="flex items-center gap-1.5 border-b border-[var(--os-divider)] p-2.5">
          <div className="flex flex-1 items-center gap-1.5 rounded-lg bg-black/5 px-2 py-1 dark:bg-white/8">
            <Search size={12.5} className="shrink-0 text-[var(--os-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="w-full min-w-0 bg-transparent text-[12px] outline-none placeholder:text-[var(--os-text-muted)]"
            />
          </div>
          <button
            type="button"
            onClick={handleNew}
            aria-label="New note"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
            style={{ backgroundColor: 'var(--os-accent)' }}
          >
            <Plus size={14} />
          </button>
        </div>

        <div className="os-scroll flex-1 overflow-y-auto p-1.5 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="px-2 py-6 text-center text-[12px] text-[var(--os-text-muted)]">
              No notes match.
            </div>
          ) : (
            filtered.map((note) => {
              const selected = activeNote?.id === note.id;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setSelectedId(note.id)}
                  className={`w-full rounded-lg px-2.5 py-2 text-left transition-colors ${
                    selected
                      ? 'bg-[var(--os-accent)] text-white'
                      : 'hover:bg-black/5 dark:hover:bg-white/8'
                  }`}
                >
                  <div className="text-[12.5px] font-semibold truncate">
                    {note.title || 'Untitled Note'}
                  </div>
                  <div
                    className={`mt-0.5 text-[11px] truncate ${
                      selected ? 'text-white/80' : 'text-[var(--os-text-muted)]'
                    }`}
                  >
                    {note.content.replace(/\n/g, ' ') || 'Empty note'}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Editor */}
      <div className="flex flex-1 min-w-0 flex-col">
        {activeNote ? (
          <>
            <div className="flex items-center justify-between gap-2 border-b border-[var(--os-divider)] px-5 py-2.5 text-[11.5px] text-[var(--os-text-muted)]">
              <span className="font-mono-num">
                Updated{' '}
                {new Date(activeNote.updatedAt).toLocaleString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })}{' '}
                · {wordCount} words
              </span>
              <button
                type="button"
                aria-label="Delete note"
                onClick={() => {
                  onDeleteNote(activeNote.id);
                  setSelectedId(null);
                }}
                className="flex h-6 w-6 items-center justify-center rounded hover:bg-rose-500/15 hover:text-rose-500"
              >
                <Trash2 size={13} />
              </button>
            </div>

            <div className="os-scroll flex flex-1 flex-col gap-2 overflow-y-auto p-5">
              <input
                type="text"
                data-gramm="false"
                data-gramm_editor="false"
                data-enable-grammarly="false"
                value={activeNote.title}
                onChange={(e) =>
                  onUpdateNote(activeNote.id, { title: e.target.value })
                }
                placeholder="Note title"
                className="font-display w-full bg-transparent text-[20px] font-semibold outline-none placeholder:text-[var(--os-text-muted)]"
              />
              <textarea
                data-gramm="false"
                data-gramm_editor="false"
                data-enable-grammarly="false"
                value={activeNote.content}
                onChange={(e) =>
                  onUpdateNote(activeNote.id, { content: e.target.value })
                }
                placeholder="Start typing…"
                className="w-full flex-1 resize-none bg-transparent text-[14px] leading-relaxed outline-none placeholder:text-[var(--os-text-muted)]"
              />
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-[var(--os-text-muted)]">
            <p className="text-[13px]">Select a note or create a new one.</p>
            <button
              type="button"
              onClick={handleNew}
              className="rounded-lg px-3.5 py-1.5 text-[12px] font-medium text-white"
              style={{ backgroundColor: 'var(--os-accent)' }}
            >
              New Note
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
