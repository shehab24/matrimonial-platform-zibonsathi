'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { ChevronDown, Layers, MapPin, GraduationCap, Briefcase, User, LayoutGrid, Search, RotateCcw, SlidersHorizontal, X, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DIVISIONS, EDUCATION_OPTIONS, OCCUPATION_OPTIONS, MAZHAB_OPTIONS, FAMILY_STATUS_OPTIONS, MARITAL_STATUSES } from '@/lib/constants';

export const AGE_MIN = 18;
export const AGE_MAX = 60;

export interface BrowseFilterState {
  biodataNo: string;
  gender: string;
  maritalStatus: string[];
  ageMin: string;
  ageMax: string;
  division: string[];
  district: string;
  education: string[];
  occupation: string[];
  mazhab: string[];
  familyStatus: string[];
}

type ListKey = 'maritalStatus' | 'division' | 'education' | 'occupation' | 'mazhab' | 'familyStatus';
const LIST_KEYS: ListKey[] = ['maritalStatus', 'division', 'education', 'occupation', 'mazhab', 'familyStatus'];
const TEXT_KEYS = ['biodataNo', 'gender', 'ageMin', 'ageMax', 'district'] as const;

export const EMPTY_FILTERS: BrowseFilterState = {
  biodataNo: '', gender: '', maritalStatus: [], ageMin: '', ageMax: '',
  division: [], district: '', education: [], occupation: [], mazhab: [], familyStatus: [],
};

// Filters live in the URL so results can be shared, bookmarked and navigated with Back.
// Multi-select values are comma-joined, which also keeps the home page's single-value links working.
export function filtersFromParams(params: URLSearchParams): BrowseFilterState {
  const f = { ...EMPTY_FILTERS };
  for (const k of TEXT_KEYS) f[k] = params.get(k) ?? '';
  for (const k of LIST_KEYS) f[k] = (params.get(k) ?? '').split(',').filter(Boolean);
  return f;
}

export function filtersToParams(f: BrowseFilterState): URLSearchParams {
  const params = new URLSearchParams();
  for (const k of TEXT_KEYS) if (f[k].trim()) params.set(k, f[k].trim());
  for (const k of LIST_KEYS) if (f[k].length) params.set(k, f[k].join(','));
  return params;
}

export function countActiveFilters(f: BrowseFilterState): number {
  return TEXT_KEYS.filter(k => k !== 'ageMax' && f[k].trim()).length
    + (f.ageMax && !f.ageMin ? 1 : 0)
    + LIST_KEYS.reduce((n, k) => n + f[k].length, 0);
}

type SectionId = 'primary' | 'address' | 'education' | 'profession' | 'personal' | 'others';

interface BiodataFiltersProps {
  value: BrowseFilterState;
  onChange: (f: BrowseFilterState) => void;
  onApply: () => void;
  onReset: () => void;
  onClose?: () => void;
  className?: string;
}

export function BiodataFilters({ value, onChange, onApply, onReset, onClose, className }: BiodataFiltersProps) {
  const t = useTranslations('browse');
  const tc = useTranslations('common');
  const tm = useTranslations('maritalStatus');
  const td = useTranslations('divisions');
  const to = useTranslations('options');
  const format = useFormatter();
  const [open, setOpen] = useState<Record<SectionId, boolean>>({
    primary: true, address: true, education: true, profession: false, personal: false, others: false,
  });
  const activeCount = countActiveFilters(value);

  const set = <K extends keyof BrowseFilterState>(key: K, v: BrowseFilterState[K]) => onChange({ ...value, [key]: v });
  const toggle = (key: ListKey, item: string) =>
    set(key, value[key].includes(item) ? value[key].filter(v => v !== item) : [...value[key], item]);
  const toggleSection = (id: SectionId) => setOpen(o => ({ ...o, [id]: !o[id] }));

  const checks = (key: ListKey, items: readonly string[], label: (v: string) => string) => (
    <div className="flex flex-wrap gap-2">
      {items.map(item => (
        <ChipOption key={item} checked={value[key].includes(item)} onChange={() => toggle(key, item)}>
          {label(item)}
        </ChipOption>
      ))}
    </div>
  );
  const picked = (...keys: ListKey[]) => keys.reduce((n, k) => n + value[k].length, 0);

  // Empty bounds mean "no limit", shown as the slider's ends (18 and 60+)
  const ageLo = Number(value.ageMin) || AGE_MIN;
  const ageHi = Number(value.ageMax) || AGE_MAX;
  const setAges = (lo: number, hi: number) => onChange({
    ...value,
    ageMin: lo <= AGE_MIN ? '' : String(lo),
    ageMax: hi >= AGE_MAX ? '' : String(hi),
  });
  const ageLabel = (a: number) => format.number(a) + (a === AGE_MAX ? '+' : '');
  const ages = Array.from({ length: AGE_MAX - AGE_MIN + 1 }, (_, i) => AGE_MIN + i);

  return (
    <div className={cn('flex flex-col bg-white', className)}>
      <div className="relative flex items-center gap-3 overflow-hidden bg-gradient-to-br from-green-700 via-green-700 to-emerald-600 px-4 py-4 text-white">
        <span className="pointer-events-none absolute -right-6 -top-10 h-28 w-28 rounded-full bg-white/10" aria-hidden />
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
          <SlidersHorizontal className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold tracking-tight">{t('allFilters')}</h2>
          <p className="text-[12px] text-green-50/80">
            {activeCount > 0 ? t('filtersActive', { count: activeCount }) : t('filtersHint')}
          </p>
        </div>
        {activeCount > 0 && !onClose && (
          <button type="button" onClick={onReset} className="relative rounded-lg px-2 py-1 text-[12px] font-medium text-white/90 hover:bg-white/10 hover:text-white">
            {t('clearAll')}
          </button>
        )}
        {onClose && (
          <button type="button" onClick={onClose} aria-label={t('closeFilters')} className="relative rounded-full p-1.5 text-white/90 hover:bg-white/15">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={e => { e.preventDefault(); onApply(); }}
      >
        <div className="flex-1 overflow-y-auto overscroll-contain [scrollbar-color:var(--color-gray-300)_transparent] [scrollbar-width:thin]">
          <Section title={t('sectionPrimary')} icon={Layers} open={open.primary} count={picked('maritalStatus') + (value.gender ? 1 : 0) + (value.biodataNo ? 1 : 0) + (value.ageMin || value.ageMax ? 1 : 0)} onToggle={() => toggleSection('primary')}>
            <Field label={t('biodataNo')}>
              <TextInput icon={Search} value={value.biodataNo} onChange={v => set('biodataNo', v)} placeholder={t('biodataNoPlaceholder')} />
            </Field>
            <Field label={t('lookingFor')}>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-gray-100 p-1" role="radiogroup">
                {([['', t('anyGender')], ['MALE', tc('groom')], ['FEMALE', tc('bride')]] as const).map(([g, label]) => (
                  <button
                    key={g || 'any'}
                    type="button"
                    role="radio"
                    aria-checked={value.gender === g}
                    onClick={() => set('gender', g)}
                    className={cn(
                      'h-9 rounded-lg text-[14px] font-medium transition-all',
                      value.gender === g ? 'bg-white text-green-800 shadow-sm ring-1 ring-gray-200' : 'text-gray-500 hover:text-gray-800'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label={t('maritalStatus')}>
              {checks('maritalStatus', MARITAL_STATUSES, v => tm(v))}
            </Field>
            <Field label={t('ageRange')}>
              <div className="flex items-center justify-center gap-3">
                <AgePill
                  label={t('min')}
                  value={ageLo}
                  options={ages.filter(a => a < ageHi)}
                  format={ageLabel}
                  unit={t('yearUnit')}
                  onChange={a => setAges(a, ageHi)}
                />
                <span className="text-[13px] font-medium text-gray-500">{t('to')}</span>
                <AgePill
                  label={t('max')}
                  value={ageHi}
                  options={ages.filter(a => a > ageLo)}
                  format={ageLabel}
                  unit={t('yearUnit')}
                  onChange={a => setAges(ageLo, a)}
                />
              </div>
              <DualRange min={AGE_MIN} max={AGE_MAX} lo={ageLo} hi={ageHi} onChange={setAges} labels={[t('min'), t('max')]} />
            </Field>
          </Section>

          <Section title={t('sectionAddress')} icon={MapPin} open={open.address} count={picked('division') + (value.district ? 1 : 0)} onToggle={() => toggleSection('address')}>
            <Field label={t('division')}>
              {checks('division', DIVISIONS, v => td(v))}
            </Field>
            <Field label={t('district')}>
              <TextInput icon={MapPin} value={value.district} onChange={v => set('district', v)} placeholder={t('districtPlaceholder')} />
            </Field>
          </Section>

          <Section title={t('sectionEducation')} icon={GraduationCap} open={open.education} count={picked('education')} onToggle={() => toggleSection('education')}>
            {checks('education', EDUCATION_OPTIONS, v => to(v))}
          </Section>

          <Section title={t('sectionProfession')} icon={Briefcase} open={open.profession} count={picked('occupation')} onToggle={() => toggleSection('profession')}>
            {checks('occupation', OCCUPATION_OPTIONS, v => to(v))}
          </Section>

          <Section title={t('sectionPersonal')} icon={User} open={open.personal} count={picked('mazhab')} onToggle={() => toggleSection('personal')}>
            <Field label={t('mazhab')}>
              {checks('mazhab', MAZHAB_OPTIONS, v => to(v))}
            </Field>
          </Section>

          <Section title={t('sectionOthers')} icon={LayoutGrid} open={open.others} count={picked('familyStatus')} onToggle={() => toggleSection('others')} last>
            <Field label={t('familyStatus')}>
              {checks('familyStatus', FAMILY_STATUS_OPTIONS, v => to(v))}
            </Field>
          </Section>
        </div>

        <div className="flex shrink-0 gap-2.5 border-t border-gray-100 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(16,24,40,0.04)]">
          <button
            type="button"
            onClick={onReset}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-gray-200 text-[14px] font-semibold text-gray-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
          >
            <RotateCcw className="h-4 w-4" />
            {t('clearFilters')}
          </button>
          <button
            type="submit"
            className="flex h-11 flex-[1.6] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-green-700 to-emerald-600 text-[14px] font-semibold text-white shadow-md shadow-green-900/20 transition-all hover:from-green-800 hover:to-emerald-700 active:scale-[0.98]"
          >
            <Search className="h-4 w-4" />
            {t('searchBiodata')}
          </button>
        </div>
      </form>
    </div>
  );
}

function Section({ title, icon: Icon, open, onToggle, count = 0, last, children }: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  open: boolean;
  onToggle: () => void;
  count?: number;
  last?: boolean;
  children: React.ReactNode;
}) {
  const format = useFormatter();
  return (
    <div className={cn(!last && 'border-b border-gray-100')}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-gray-50/80"
      >
        <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors', open || count ? 'bg-green-700 text-white' : 'bg-green-50 text-green-700')}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="flex-1 text-[15px] font-semibold tracking-tight text-gray-900">{title}</span>
        {count > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-green-100 px-1.5 text-[11px] font-bold text-green-800">{format.number(count)}</span>
        )}
        <ChevronDown className={cn('h-4 w-4 text-gray-400 transition-transform duration-200', open && 'rotate-180')} />
      </button>
      {open && <div className="space-y-5 px-4 pb-5 pt-1 animate-in fade-in slide-in-from-top-1 duration-200">{children}</div>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <p className="text-[12px] font-semibold uppercase tracking-wide text-gray-400">{label}</p>
      {children}
    </div>
  );
}

function TextInput({ value, onChange, placeholder, icon: Icon }: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="relative">
      {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />}
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(
          'h-11 w-full rounded-xl border border-gray-200 bg-gray-50/60 pr-3.5 text-[14px] text-gray-900 placeholder:text-gray-400 outline-none transition-all focus:border-green-700 focus:bg-white focus:ring-4 focus:ring-green-700/10',
          Icon ? 'pl-10' : 'pl-3.5'
        )}
      />
    </div>
  );
}

/** A pill that toggles one option of a multi-select filter */
function ChipOption({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onChange}
      aria-pressed={checked}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] transition-all active:scale-[0.97]',
        checked
          ? 'border-green-700 bg-green-700 font-medium text-white shadow-sm shadow-green-900/20'
          : 'border-gray-200 bg-white text-gray-700 hover:border-green-400 hover:text-green-800'
      )}
    >
      {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      {children}
    </button>
  );
}

function AgePill({ label, value, options, format, unit, onChange }: {
  label: string;
  value: number;
  options: number[];
  format: (a: number) => string;
  unit: string;
  onChange: (a: number) => void;
}) {
  return (
    <label className="relative flex h-10 items-center gap-1 rounded-xl border border-gray-200 bg-white pl-3.5 pr-8 shadow-sm transition-colors focus-within:border-green-700 hover:border-green-600">
      <span className="text-[15px] font-semibold text-gray-900">{format(value)}</span>
      <span className="text-[12px] text-gray-500">{unit}</span>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-green-700" />
      <select
        aria-label={label}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {options.map(a => <option key={a} value={a}>{format(a)} {unit}</option>)}
      </select>
    </label>
  );
}

// Two overlapping range inputs form one slider; the tracks are transparent and only the thumbs take pointer events
const RANGE_THUMB = cn(
  'pointer-events-none absolute inset-0 m-0 h-full w-full appearance-none bg-transparent focus:outline-none',
  '[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:cursor-grab',
  '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2',
  '[&::-webkit-slider-thumb]:border-green-700 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md',
  'focus-visible:[&::-webkit-slider-thumb]:ring-4 focus-visible:[&::-webkit-slider-thumb]:ring-green-700/20',
  '[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:cursor-grab',
  '[&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-green-700 [&::-moz-range-thumb]:bg-white',
  '[&::-moz-range-track]:bg-transparent'
);

function DualRange({ min, max, lo, hi, onChange, labels }: {
  min: number;
  max: number;
  lo: number;
  hi: number;
  onChange: (lo: number, hi: number) => void;
  labels: [string, string];
}) {
  const pct = (v: number) => ((v - min) / (max - min)) * 100;
  return (
    <div className="relative mx-2 h-6">
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gray-200" />
      <div
        className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-green-700"
        style={{ left: `${pct(lo)}%`, right: `${100 - pct(hi)}%` }}
      />
      <input
        type="range" min={min} max={max} value={lo} aria-label={labels[0]} className={RANGE_THUMB}
        onChange={e => onChange(Math.min(Number(e.target.value), hi - 1), hi)}
      />
      <input
        type="range" min={min} max={max} value={hi} aria-label={labels[1]} className={RANGE_THUMB}
        onChange={e => onChange(lo, Math.max(Number(e.target.value), lo + 1))}
      />
    </div>
  );
}
