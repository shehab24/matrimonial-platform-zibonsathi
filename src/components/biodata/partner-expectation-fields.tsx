'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  DIVISIONS, EDUCATION_OPTIONS, HEIGHT_INCHES, MARITAL_STATUSES, MAZHAB_OPTIONS, PRAYER_OPTIONS, formatHeight,
} from '@/lib/constants';

const SELECT = 'flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-green-700';

/**
 * The structured "expected partner" fields of the biodata form. Every field is optional: whatever is left empty
 * counts as "no preference". The match score on other biodatas is worked out from these.
 */
export function PartnerExpectationFields({ profile, onChange }: {
  profile: Record<string, unknown>;
  onChange: (field: string, value: unknown) => void;
}) {
  const t = useTranslations('partnerForm');
  const tm = useTranslations('maritalStatus');
  const td = useTranslations('divisions');
  const to = useTranslations('options');
  const format = useFormatter();

  const num = (field: string) => (profile[field] as number | null | undefined) ?? '';
  const setNum = (field: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange(field, e.target.value === '' ? null : Number(e.target.value));
  const str = (field: string) => (profile[field] as string | null | undefined) ?? '';
  const setStr = (field: string) => (e: React.ChangeEvent<HTMLSelectElement>) => onChange(field, e.target.value || null);
  const list = (field: string) => (profile[field] as string[] | undefined) ?? [];
  const toggle = (field: string, value: string) => {
    const current = list(field);
    onChange(field, current.includes(value) ? current.filter(v => v !== value) : [...current, value]);
  };
  const height = (h: number) => formatHeight(h, n => format.number(n));

  const chip = (field: string, value: string, label: string) => {
    const on = list(field).includes(value);
    return (
      <button
        key={value}
        type="button"
        onClick={() => toggle(field, value)}
        aria-pressed={on}
        className={cn(
          'rounded-full border px-3 py-1.5 text-sm transition-colors',
          on ? 'border-green-600 bg-green-50 font-medium text-green-800' : 'border-gray-300 text-gray-600 hover:border-green-400'
        )}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="space-y-5 rounded-xl border border-green-100 bg-green-50/40 p-4 sm:p-5">
      <div>
        <p className="font-semibold text-gray-900">{t('title')}</p>
        <p className="mt-0.5 text-[13px] text-gray-600">{t('hint')}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label>{t('age')}</Label>
          <div className="flex items-center gap-2">
            <Input type="number" min={18} max={80} placeholder={t('from')} value={num('partnerAgeMin')} onChange={setNum('partnerAgeMin')} />
            <span className="text-gray-400">–</span>
            <Input type="number" min={18} max={80} placeholder={t('to')} value={num('partnerAgeMax')} onChange={setNum('partnerAgeMax')} />
          </div>
        </div>
        <div className="space-y-2">
          <Label>{t('height')}</Label>
          <div className="flex items-center gap-2">
            <select className={SELECT} value={num('partnerHeightMin')} onChange={setNum('partnerHeightMin')}>
              <option value="">{t('from')}</option>
              {HEIGHT_INCHES.map(h => <option key={h} value={h}>{height(h)}</option>)}
            </select>
            <span className="text-gray-400">–</span>
            <select className={SELECT} value={num('partnerHeightMax')} onChange={setNum('partnerHeightMax')}>
              <option value="">{t('to')}</option>
              {HEIGHT_INCHES.map(h => <option key={h} value={h}>{height(h)}</option>)}
            </select>
          </div>
        </div>
        <div className="space-y-2">
          <Label>{t('education')}</Label>
          <select className={SELECT} value={str('partnerEducation')} onChange={setStr('partnerEducation')}>
            <option value="">{t('any')}</option>
            {EDUCATION_OPTIONS.map(e => <option key={e} value={e}>{t('atLeast', { value: to(e) })}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label>{t('prayer')}</Label>
          <select className={SELECT} value={str('partnerPrayer')} onChange={setStr('partnerPrayer')}>
            <option value="">{t('any')}</option>
            {PRAYER_OPTIONS.map(p => <option key={p} value={p}>{to(p)}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label>{t('mazhab')}</Label>
          <select className={SELECT} value={str('partnerMazhab')} onChange={setStr('partnerMazhab')}>
            <option value="">{t('any')}</option>
            {MAZHAB_OPTIONS.map(m => <option key={m} value={m}>{to(m)}</option>)}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <Label>{t('maritalStatus')}</Label>
        <div className="flex flex-wrap gap-2">{MARITAL_STATUSES.map(m => chip('partnerMaritalStatuses', m, tm(m)))}</div>
      </div>
      <div className="space-y-2">
        <Label>{t('divisions')}</Label>
        <div className="flex flex-wrap gap-2">{DIVISIONS.map(d => chip('partnerDivisions', d, td(d)))}</div>
        <p className="text-xs text-gray-500">{t('anyIfEmpty')}</p>
      </div>
    </div>
  );
}
