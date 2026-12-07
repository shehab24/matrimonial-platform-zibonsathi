'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export type Point = { date: string; value: number }; // date: YYYY-MM-DD (Dhaka)
type Kind = 'currency' | 'count';

const fmtValue = (v: number, kind: Kind) =>
  kind === 'currency' ? `৳${Math.round(v).toLocaleString('bn-BD')}` : Math.round(v).toLocaleString('bn-BD');
const fmtAxis = (v: number, kind: Kind) => {
  const short = v >= 100000 ? `${(v / 100000).toLocaleString('bn-BD', { maximumFractionDigits: 1 })} লাখ`
    : v >= 1000 ? `${(v / 1000).toLocaleString('bn-BD', { maximumFractionDigits: 1 })}k` : v.toLocaleString('bn-BD');
  return kind === 'currency' ? `৳${short}` : short;
};
const fmtDay = (d: string, long = false) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('bn-BD', long ? { weekday: 'short', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });

/** A round axis maximum and its 4 even steps */
function niceScale(max: number) {
  if (max <= 0) return { top: 4, ticks: [0, 1, 2, 3, 4] };
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw)!;
  const stepInt = Math.max(1, step);
  return { top: stepInt * 4, ticks: [0, 1, 2, 3, 4].map(i => i * stepInt) };
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

const H = 220;
const M = { top: 10, right: 8, bottom: 26, left: 52 };

function Frame({ width, top, ticks, kind, data, children }: {
  width: number; top: number; ticks: number[]; kind: Kind; data: Point[]; children: React.ReactNode;
}) {
  const innerW = width - M.left - M.right;
  const innerH = H - M.top - M.bottom;
  const step = innerW / data.length;
  // About five date labels, always including the last day
  const every = Math.max(1, Math.ceil(data.length / 5));
  return (
    <svg width={width} height={H} role="presentation" className="block overflow-visible">
      <g transform={`translate(${M.left},${M.top})`}>
        {ticks.map(t => {
          const y = innerH - (t / top) * innerH;
          return (
            <g key={t}>
              <line x1={0} x2={innerW} y1={y} y2={y} stroke="var(--chart-grid)" strokeWidth={1} strokeDasharray={t === 0 ? undefined : '3 3'} />
              <text x={-8} y={y} dy="0.32em" textAnchor="end" className="fill-gray-500 text-[11px]">{fmtAxis(t, kind)}</text>
            </g>
          );
        })}
        {data.map((d, i) =>
          (data.length - 1 - i) % every === 0 ? (
            <text key={d.date} x={step * i + step / 2} y={innerH + 18} textAnchor="middle" className="fill-gray-500 text-[11px]">{fmtDay(d.date)}</text>
          ) : null
        )}
        {children}
      </g>
    </svg>
  );
}

function Tooltip({ x, point, kind, label, width }: { x: number; point: Point; kind: Kind; label: string; width: number }) {
  // Keep the tooltip inside the chart
  const left = Math.min(Math.max(x, 70), width - 70);
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg"
      style={{ left }}
    >
      <p className="text-gray-500">{fmtDay(point.date, true)}</p>
      <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-gray-900">
        <span className="h-2 w-2 rounded-full" style={{ background: 'var(--chart-primary)' }} />
        {label}: {fmtValue(point.value, kind)}
      </p>
    </div>
  );
}

/** Screen-reader table with the same numbers as the chart */
function DataTable({ data, kind, label }: { data: Point[]; kind: Kind; label: string }) {
  return (
    <table className="sr-only">
      <caption>{label}</caption>
      <thead><tr><th>তারিখ</th><th>{label}</th></tr></thead>
      <tbody>{data.map(d => <tr key={d.date}><td>{fmtDay(d.date, true)}</td><td>{fmtValue(d.value, kind)}</td></tr>)}</tbody>
    </table>
  );
}

/** Daily bars: thin, rounded at the data end, 2px+ apart; hovering a day's column shows its value */
export function DailyBarChart({ data, kind, label }: { data: Point[]; kind: Kind; label: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const { top, ticks } = niceScale(Math.max(...data.map(d => d.value), 0));
  const innerW = Math.max(0, width - M.left - M.right);
  const innerH = H - M.top - M.bottom;
  const step = innerW / data.length;
  const barW = Math.max(2, Math.min(18, step - 2, step * 0.7));

  return (
    <div ref={ref} className="relative" onMouseLeave={() => setHover(null)}>
      {width > 0 && (
        <Frame width={width} top={top} ticks={ticks} kind={kind} data={data}>
          {data.map((d, i) => {
            const h = (d.value / top) * innerH;
            const x = step * i + (step - barW) / 2;
            const y = innerH - h;
            const r = Math.min(4, barW / 2, h);
            return (
              <g key={d.date} onMouseEnter={() => setHover(i)}>
                {hover === i && <rect x={step * i} y={0} width={step} height={innerH} className="fill-gray-100" />}
                {h > 0 && (
                  <path
                    d={`M${x},${innerH} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${innerH} Z`}
                    fill="var(--chart-primary)"
                    opacity={hover === null || hover === i ? 1 : 0.55}
                  />
                )}
                {/* Hit target: the whole column, not just the bar */}
                <rect x={step * i} y={0} width={step} height={innerH} fill="transparent" />
              </g>
            );
          })}
        </Frame>
      )}
      {hover !== null && width > 0 && (
        <Tooltip x={M.left + step * hover + step / 2} point={data[hover]} kind={kind} label={label} width={width} />
      )}
      <DataTable data={data} kind={kind} label={label} />
    </div>
  );
}

/** Daily line with a light area under it; a crosshair follows the pointer to the nearest day */
export function DailyLineChart({ data, kind, label }: { data: Point[]; kind: Kind; label: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const { top, ticks } = niceScale(Math.max(...data.map(d => d.value), 0));
  const innerW = Math.max(0, width - M.left - M.right);
  const innerH = H - M.top - M.bottom;
  const step = innerW / data.length;
  const pts = data.map((d, i) => [step * i + step / 2, innerH - (d.value / top) * innerH] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join(' ');
  const area = pts.length ? `${line} L${pts[pts.length - 1][0]},${innerH} L${pts[0][0]},${innerH} Z` : '';

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - box.left) / step);
    setHover(Math.min(data.length - 1, Math.max(0, i)));
  };

  return (
    <div ref={ref} className="relative" onMouseLeave={() => setHover(null)}>
      {width > 0 && (
        <Frame width={width} top={top} ticks={ticks} kind={kind} data={data}>
          <defs>
            <linearGradient id="admin-area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-primary)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--chart-primary)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#admin-area)" />
          <path d={line} fill="none" stroke="var(--chart-primary)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {hover !== null && (
            <>
              <line x1={pts[hover][0]} x2={pts[hover][0]} y1={0} y2={innerH} stroke="var(--chart-grid)" strokeWidth={1} />
              <circle cx={pts[hover][0]} cy={pts[hover][1]} r={5} fill="var(--chart-primary)" stroke="var(--chart-surface)" strokeWidth={2} />
            </>
          )}
          <rect x={0} y={0} width={innerW} height={innerH} fill="transparent" onMouseMove={onMove} />
        </Frame>
      )}
      {hover !== null && width > 0 && (
        <Tooltip x={M.left + pts[hover][0]} point={data[hover]} kind={kind} label={label} width={width} />
      )}
      <DataTable data={data} kind={kind} label={label} />
    </div>
  );
}

/** One bar split in two (e.g. grooms vs brides), always labelled with names, counts and shares */
export function SplitBar({ parts }: { parts: [{ label: string; value: number }, { label: string; value: number }] }) {
  const total = parts[0].value + parts[1].value;
  const colors = ['var(--chart-cat-1)', 'var(--chart-cat-2)'];
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);
  return (
    <div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full bg-gray-100">
        {total > 0 && parts.map((p, i) => p.value > 0 && (
          <div key={p.label} title={`${p.label}: ${p.value.toLocaleString('bn-BD')}`}
            className={cn('h-full', i === 0 ? 'rounded-l-full' : 'rounded-r-full')}
            style={{ width: `${(p.value / total) * 100}%`, background: colors[i] }} />
        ))}
      </div>
      <div className="mt-3 flex justify-between gap-4 text-sm">
        {parts.map((p, i) => (
          <div key={p.label} className={cn('flex items-center gap-2', i === 1 && 'flex-row-reverse text-right')}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colors[i] }} />
            <span className="text-gray-600">{p.label}</span>
            <span className="font-semibold text-gray-900">{p.value.toLocaleString('bn-BD')}</span>
            <span className="text-gray-500">({pct(p.value).toLocaleString('bn-BD')}%)</span>
          </div>
        ))}
      </div>
    </div>
  );
}
