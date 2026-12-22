import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
} from 'lucide-react';
import { TaskItem } from '../types';

interface CalendarPopoverProps {
  use24HourClock: boolean;
  accentColor: string;
  tasks: TaskItem[];
  onAddTask: (text: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function CalendarPopover({
  use24HourClock,
  accentColor,
  tasks,
  onAddTask,
  onToggleTask,
  onDeleteTask,
}: CalendarPopoverProps) {
  const [now, setNow] = useState(() => new Date());
  const [viewDate, setViewDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [newTask, setNewTask] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isViewingCurrentMonth =
    viewDate.getFullYear() === now.getFullYear() &&
    viewDate.getMonth() === now.getMonth();

  const monthLabel = viewDate.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const weekdayLabel = now.toLocaleDateString(undefined, { weekday: 'long' });
  const dayLabel = now.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
  });
  const liveTime = now.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: !use24HourClock,
  });

  const selectedLabel = isSameDay(selectedDate, now)
    ? 'Today'
    : selectedDate.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year:
          selectedDate.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
      });

  const cells = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDayIdx = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const list: { date: Date; inMonth: boolean }[] = [];

    for (let i = firstDayIdx - 1; i >= 0; i--) {
      list.push({
        date: new Date(year, month - 1, daysInPrevMonth - i),
        inMonth: false,
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      list.push({
        date: new Date(year, month, d),
        inMonth: true,
      });
    }
    const trailing = list.length % 7 === 0 ? 0 : 7 - (list.length % 7);
    for (let d = 1; d <= trailing; d++) {
      list.push({
        date: new Date(year, month + 1, d),
        inMonth: false,
      });
    }

    return list;
  }, [viewDate]);

  const openTasks = tasks.filter((t) => !t.done);

  const shiftMonth = (delta: number) => {
    setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const jumpToToday = () => {
    const today = new Date();
    setViewDate(today);
    setSelectedDate(today);
  };

  const handleSubmitTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTask.trim();
    if (!trimmed) return;
    onAddTask(trimmed);
    setNewTask('');
  };

  return (
    <div
      role="dialog"
      aria-label="Calendar and Reminders"
      className="os-glass-popover animate-os-popover absolute top-8 right-0 w-[304px] max-w-[calc(100vw-20px)] rounded-2xl p-3.5 text-[var(--os-text)]"
    >
      {/* Top macOS-style date + live clock */}
      <div className="mb-3 flex items-end justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--os-text-muted)]">
            {weekdayLabel}
          </div>
          <div className="font-display text-[20px] leading-tight font-semibold tracking-tight truncate">
            {dayLabel}
          </div>
        </div>
        <div className="font-mono-num text-[12.5px] font-medium text-[var(--os-text-muted)] whitespace-nowrap pb-0.5">
          {liveTime}
        </div>
      </div>

      {/* Month Calendar Card */}
      <div className="mb-3 rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-2.5">
        <div className="mb-2 flex items-center justify-between gap-1 px-0.5">
          <button
            type="button"
            onClick={jumpToToday}
            title="Jump to today"
            className="font-display text-[13px] font-semibold tracking-tight hover:opacity-80 transition-opacity truncate"
          >
            {monthLabel}
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            {!isViewingCurrentMonth && (
              <button
                type="button"
                onClick={jumpToToday}
                className="mr-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold transition-colors hover:bg-black/8 dark:hover:bg-white/10"
                style={{ color: accentColor }}
              >
                Today
              </button>
            )}
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-black/8 dark:hover:bg-white/12"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-black/8 dark:hover:bg-white/12"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* Weekday headers */}
        <div className="mb-1 grid grid-cols-7 text-center">
          {WEEKDAYS.map((day, i) => (
            <span
              key={`${day}-${i}`}
              className="text-[10.5px] font-semibold text-[var(--os-text-muted)]"
            >
              {day}
            </span>
          ))}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7 gap-y-0.5 text-center">
          {cells.map(({ date, inMonth }) => {
            const today = isSameDay(date, now);
            const selected = isSameDay(date, selectedDate);

            return (
              <button
                key={date.toISOString()}
                type="button"
                onClick={() => {
                  setSelectedDate(date);
                  if (!inMonth) {
                    setViewDate(new Date(date.getFullYear(), date.getMonth(), 1));
                  }
                }}
                style={
                  today
                    ? { backgroundColor: accentColor, color: '#ffffff' }
                    : selected
                    ? { boxShadow: `inset 0 0 0 1.5px ${accentColor}` }
                    : undefined
                }
                className={`font-mono-num mx-auto flex h-7 w-7 items-center justify-center rounded-full text-[11.5px] font-medium transition-colors ${
                  today
                    ? 'font-semibold shadow-sm'
                    : inMonth
                    ? 'text-[var(--os-text)] hover:bg-black/8 dark:hover:bg-white/12'
                    : 'text-[var(--os-text-subtle)] opacity-55 hover:bg-black/5 dark:hover:bg-white/8'
                }`}
              >
                {date.getDate()}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Reminders / Schedule Section */}
      <div className="rounded-xl border border-[var(--os-divider)] bg-[var(--os-glass-surface)] p-2.5">
        <div className="mb-2 flex items-center justify-between px-0.5">
          <span className="font-display text-[12px] font-semibold">
            {selectedLabel}
          </span>
          <span className="font-mono-num text-[10.5px] text-[var(--os-text-muted)]">
            {openTasks.length === 0 ? 'All clear' : `${openTasks.length} left`}
          </span>
        </div>

        <div className="os-scroll max-h-[120px] space-y-1 overflow-y-auto pr-0.5">
          {tasks.length === 0 ? (
            <div className="py-2 text-center text-[11.5px] text-[var(--os-text-muted)]">
              No reminders yet
            </div>
          ) : (
            tasks.slice(0, 6).map((task) => (
              <div
                key={task.id}
                className="group flex items-center gap-2 rounded-md px-1 py-1 text-[12px] hover:bg-black/5 dark:hover:bg-white/8"
              >
                <button
                  type="button"
                  onClick={() => onToggleTask(task.id)}
                  aria-label={task.done ? 'Mark incomplete' : 'Mark complete'}
                  style={
                    task.done
                      ? { backgroundColor: accentColor, borderColor: accentColor }
                      : undefined
                  }
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-[var(--os-text-muted)]/60 transition-colors"
                >
                  {task.done && <Check size={9} strokeWidth={3} className="text-white" />}
                </button>
                <span
                  onClick={() => onToggleTask(task.id)}
                  className={`flex-1 truncate cursor-pointer ${
                    task.done ? 'line-through opacity-50' : ''
                  }`}
                >
                  {task.text}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteTask(task.id)}
                  aria-label="Delete reminder"
                  className="opacity-0 group-hover:opacity-70 hover:!opacity-100 text-[var(--os-text-muted)] hover:text-rose-500 transition-opacity"
                >
                  <Trash2 size={11.5} />
                </button>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleSubmitTask}
          className="mt-2 flex items-center gap-1.5 border-t border-[var(--os-divider)] pt-2"
        >
          <input
            type="text"
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            placeholder="New reminder…"
            aria-label="New reminder"
            data-gramm="false"
            data-gramm_editor="false"
            data-enable-grammarly="false"
            className="min-w-0 flex-1 bg-transparent px-1 text-[12px] outline-none placeholder:text-[var(--os-text-muted)]"
          />
          <button
            type="submit"
            disabled={!newTask.trim()}
            aria-label="Add reminder"
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[var(--os-text-muted)] transition-colors hover:bg-black/8 hover:text-[var(--os-text)] disabled:opacity-35 dark:hover:bg-white/12"
          >
            <Plus size={13} strokeWidth={2.3} />
          </button>
        </form>
      </div>
    </div>
  );
}
