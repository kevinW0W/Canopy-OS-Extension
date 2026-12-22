import React, { useEffect, useState } from 'react';

type Op = '+' | '-' | '*' | '/' | null;

export function CalculatorApp() {
  const [display, setDisplay] = useState('0');
  const [stored, setStored] = useState<number | null>(null);
  const [op, setOp] = useState<Op>(null);
  const [awaitingNext, setAwaitingNext] = useState(false);

  const compute = (a: number, b: number, operator: Op): number => {
    switch (operator) {
      case '+':
        return a + b;
      case '-':
        return a - b;
      case '*':
        return a * b;
      case '/':
        return b === 0 ? NaN : a / b;
      default:
        return b;
    }
  };

  const formatNum = (val: number): string => {
    if (!Number.isFinite(val)) return 'Error';
    const rounded = Math.round(val * 1e10) / 1e10;
    return String(rounded).slice(0, 14);
  };

  const inputDigit = (digit: string) => {
    if (awaitingNext || display === 'Error') {
      setDisplay(digit);
      setAwaitingNext(false);
      return;
    }
    setDisplay((prev) => (prev === '0' ? digit : (prev + digit).slice(0, 14)));
  };

  const inputDecimal = () => {
    if (awaitingNext || display === 'Error') {
      setDisplay('0.');
      setAwaitingNext(false);
      return;
    }
    if (!display.includes('.')) setDisplay((prev) => prev + '.');
  };

  const chooseOp = (nextOp: Exclude<Op, null>) => {
    const current = Number(display);
    if (Number.isNaN(current)) return;
    if (stored === null) {
      setStored(current);
    } else if (op && !awaitingNext) {
      const result = compute(stored, current, op);
      setStored(result);
      setDisplay(formatNum(result));
    }
    setOp(nextOp);
    setAwaitingNext(true);
  };

  const evaluate = () => {
    if (op === null || stored === null) return;
    const current = Number(display);
    const result = compute(stored, current, op);
    setDisplay(formatNum(result));
    setStored(null);
    setOp(null);
    setAwaitingNext(true);
  };

  const clearAll = () => {
    setDisplay('0');
    setStored(null);
    setOp(null);
    setAwaitingNext(false);
  };

  const toggleSign = () => {
    if (display === '0' || display === 'Error') return;
    setDisplay((prev) => (prev.startsWith('-') ? prev.slice(1) : '-' + prev));
  };

  const percent = () => {
    const n = Number(display);
    if (Number.isNaN(n)) return;
    setDisplay(formatNum(n / 100));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') {
        return;
      }
      if (/^[0-9]$/.test(e.key)) inputDigit(e.key);
      else if (e.key === '.') inputDecimal();
      else if (e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') {
        chooseOp(e.key);
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        evaluate();
      } else if (e.key === 'Backspace') {
        setDisplay((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      } else if (e.key === 'Escape') {
        clearAll();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const opSymbol = op === '*' ? '×' : op === '/' ? '÷' : op === '-' ? '−' : op;

  return (
    <div className="flex h-full flex-col bg-neutral-950 p-3.5 text-white">
      <div className="flex flex-1 flex-col items-end justify-end px-2 pb-3 min-h-[82px]">
        <div className="font-mono-num h-5 text-[13px] text-neutral-400">
          {stored !== null && op ? `${formatNum(stored)} ${opSymbol}` : ''}
        </div>
        <div className="font-mono-num w-full truncate text-right text-[40px] font-light leading-none tracking-tight">
          {display}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <CalcKey label="AC" tone="util" onClick={clearAll} />
        <CalcKey label="±" tone="util" onClick={toggleSign} />
        <CalcKey label="%" tone="util" onClick={percent} />
        <CalcKey label="÷" tone="op" active={op === '/' && awaitingNext} onClick={() => chooseOp('/')} />

        <CalcKey label="7" onClick={() => inputDigit('7')} />
        <CalcKey label="8" onClick={() => inputDigit('8')} />
        <CalcKey label="9" onClick={() => inputDigit('9')} />
        <CalcKey label="×" tone="op" active={op === '*' && awaitingNext} onClick={() => chooseOp('*')} />

        <CalcKey label="4" onClick={() => inputDigit('4')} />
        <CalcKey label="5" onClick={() => inputDigit('5')} />
        <CalcKey label="6" onClick={() => inputDigit('6')} />
        <CalcKey label="−" tone="op" active={op === '-' && awaitingNext} onClick={() => chooseOp('-')} />

        <CalcKey label="1" onClick={() => inputDigit('1')} />
        <CalcKey label="2" onClick={() => inputDigit('2')} />
        <CalcKey label="3" onClick={() => inputDigit('3')} />
        <CalcKey label="+" tone="op" active={op === '+' && awaitingNext} onClick={() => chooseOp('+')} />

        <button
          type="button"
          onClick={() => inputDigit('0')}
          className="font-mono-num col-span-2 flex h-12 items-center justify-start rounded-full bg-neutral-800 pl-6 text-[18px] font-medium transition-colors hover:bg-neutral-700 active:scale-95"
        >
          0
        </button>
        <CalcKey label="." onClick={inputDecimal} />
        <CalcKey label="=" tone="op" onClick={evaluate} />
      </div>
    </div>
  );
}

function CalcKey({
  label,
  tone = 'num',
  active = false,
  onClick,
}: {
  label: string;
  tone?: 'num' | 'util' | 'op';
  active?: boolean;
  onClick: () => void;
}) {
  const styles =
    tone === 'util'
      ? 'bg-neutral-400 text-neutral-950 hover:bg-neutral-300'
      : tone === 'op'
      ? active
        ? 'bg-white text-amber-600'
        : 'bg-amber-500 text-white hover:bg-amber-400'
      : 'bg-neutral-800 text-white hover:bg-neutral-700';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`font-mono-num flex h-12 items-center justify-center rounded-full text-[18px] font-medium transition-transform active:scale-95 ${styles}`}
    >
      {label}
    </button>
  );
}
