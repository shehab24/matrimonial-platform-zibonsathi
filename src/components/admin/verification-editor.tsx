'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BadgeCheck, Check, Loader2, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { adminDeletePhoto, reviewPhoto, setProfileVerified } from '@/actions/admin';

/** One switch: verified by the admin team (after calling the member), shown on the biodata as a single badge */
export function VerificationEditor({ profileId, verifiedAt }: { profileId: string; verifiedAt: Date | null }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const verified = !!verifiedAt;

  const toggle = async () => {
    if (verified && !confirm('এই বায়োডাটার যাচাইকৃত চিহ্ন সরিয়ে দেবেন?')) return;
    setSaving(true);
    const result = await setProfileVerified(profileId, !verified);
    if (result.success) {
      toast({ variant: 'success', title: verified ? 'যাচাইকৃত চিহ্ন সরানো হয়েছে' : 'যাচাইকৃত হিসেবে চিহ্নিত হয়েছে' });
      router.refresh();
    } else {
      toast({ variant: 'destructive', title: 'ত্রুটি', description: result.error });
    }
    setSaving(false);
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
      <h2 className="flex items-center gap-2 px-5 py-3 border-b border-gray-200 font-semibold text-gray-900">
        <BadgeCheck className="h-4 w-4 text-green-700" /> অ্যাডমিন যাচাই
      </h2>
      <div className="space-y-3 p-5">
        {verified ? (
          <p className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-green-800">
            <BadgeCheck className="h-4 w-4" />
            যাচাইকৃত · {new Date(verifiedAt).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        ) : (
          <p className="text-xs text-gray-500">সদস্য বা অভিভাবকের সাথে ফোনে কথা বলে তথ্য সঠিক মনে হলে যাচাইকৃত করুন। বায়োডাটায় সবাই &quot;অ্যাডমিন যাচাইকৃত&quot; ব্যাজ দেখতে পাবে।</p>
        )}
        <Button size="sm" variant={verified ? 'outline' : 'default'} onClick={toggle} disabled={saving} className="w-full">
          {saving ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : !verified && <BadgeCheck className="h-3.5 w-3.5 mr-1" />}
          {verified ? 'যাচাই বাতিল করুন' : 'যাচাইকৃত হিসেবে চিহ্নিত করুন'}
        </Button>
      </div>
    </div>
  );
}

const PHOTO_STATUS = {
  PENDING: { label: 'রিভিউয়ের অপেক্ষায়', className: 'bg-amber-500 text-white' },
  APPROVED: { label: 'অনুমোদিত', className: 'bg-green-600 text-white' },
  REJECTED: { label: 'বাতিল', className: 'bg-rose-600 text-white' },
} as const;
type AdminPhoto = { id: string; url: string; isPrimary: boolean; status: keyof typeof PHOTO_STATUS };

/** Approve / reject buttons for one photo (used on the biodata page and the photo review queue) */
export function PhotoReviewButtons({ photoId, status, compact }: { photoId: string; status: AdminPhoto['status']; compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<'APPROVE' | 'REJECT' | null>(null);

  const review = async (decision: 'APPROVE' | 'REJECT') => {
    setBusy(decision);
    const result = await reviewPhoto(photoId, decision);
    if (result.success) {
      toast({ variant: 'success', title: decision === 'APPROVE' ? 'ছবি অনুমোদিত হয়েছে' : 'ছবি বাতিল করা হয়েছে' });
      router.refresh();
    } else {
      toast({ variant: 'destructive', title: 'ত্রুটি', description: result.error });
    }
    setBusy(null);
  };

  return (
    <div className="flex gap-1.5">
      {status !== 'APPROVED' && (
        <Button size="sm" className={compact ? 'h-7 flex-1 px-2 text-xs' : 'flex-1'} disabled={busy !== null} onClick={() => review('APPROVE')}>
          {busy === 'APPROVE' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} অনুমোদন
        </Button>
      )}
      {status !== 'REJECTED' && (
        <Button size="sm" variant="outline" className={cn('text-rose-600 hover:text-rose-700', compact ? 'h-7 flex-1 px-2 text-xs' : 'flex-1')} disabled={busy !== null} onClick={() => review('REJECT')}>
          {busy === 'REJECT' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />} বাতিল
        </Button>
      )}
    </div>
  );
}

export function PhotoStatusChip({ status, className }: { status: AdminPhoto['status']; className?: string }) {
  const s = PHOTO_STATUS[status];
  return <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-semibold', s.className, className)}>{s.label}</span>;
}

/** The biodata's photos at full size: approve or reject each, or delete an unsuitable one */
export function AdminPhotos({ photos }: { photos: AdminPhoto[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const remove = async (id: string) => {
    if (!confirm('ছবিটি মুছে ফেলবেন? সদস্য আবার নতুন ছবি দিতে পারবেন।')) return;
    setBusy(id);
    const result = await adminDeletePhoto(id);
    if (result.success) {
      toast({ variant: 'success', title: 'ছবি মুছে ফেলা হয়েছে' });
      router.refresh();
    } else {
      toast({ variant: 'destructive', title: 'ত্রুটি', description: result.error });
    }
    setBusy(null);
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
      <h2 className="px-5 py-3 border-b border-gray-200 font-semibold text-gray-900">ছবি ({photos.length})</h2>
      {photos.length === 0 ? (
        <p className="p-5 text-sm text-gray-500">কোনো ছবি দেওয়া হয়নি</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 p-5">
          {photos.map(p => (
            <div key={p.id} className="overflow-hidden rounded-lg border border-gray-200">
              <div className="relative">
                <a href={p.url} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${p.url}?s=thumb`} alt="" className="aspect-square w-full object-cover" />
                </a>
                <div className="absolute left-1 top-1 flex gap-1">
                  {p.isPrimary && <span className="rounded bg-gray-900/80 px-1.5 py-0.5 text-[10px] text-white">প্রধান</span>}
                  <PhotoStatusChip status={p.status} />
                </div>
                <button
                  type="button"
                  onClick={() => remove(p.id)}
                  disabled={busy !== null}
                  className="absolute right-1 top-1 rounded bg-red-600 p-1 text-white hover:bg-red-700 disabled:opacity-60"
                  aria-label="ছবি মুছুন"
                >
                  {busy === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="p-1.5"><PhotoReviewButtons photoId={p.id} status={p.status} compact /></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
