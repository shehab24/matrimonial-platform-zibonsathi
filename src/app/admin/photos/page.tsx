import Link from 'next/link';
import { PhotoStatus } from '@prisma/client';
import { ImageOff } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { cn } from '@/lib/utils';
import { PhotoReviewButtons, PhotoStatusChip } from '@/components/admin/verification-editor';

export const dynamic = 'force-dynamic';

const TABS = [
  { status: PhotoStatus.PENDING, label: 'রিভিউয়ের অপেক্ষায়' },
  { status: PhotoStatus.APPROVED, label: 'অনুমোদিত' },
  { status: PhotoStatus.REJECTED, label: 'বাতিল' },
] as const;

/** Members' photos, oldest first, waiting for an admin to approve or reject them */
export default async function AdminPhotosPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: param } = await searchParams;
  const status = TABS.find(t => t.status === param)?.status ?? PhotoStatus.PENDING;

  const [photos, counts] = await Promise.all([
    prisma.profilePhoto.findMany({
      where: { status },
      // The queue is worked oldest first; the other tabs show the latest decisions first
      orderBy: status === PhotoStatus.PENDING ? { createdAt: 'asc' } : { reviewedAt: 'desc' },
      take: 120,
      select: {
        id: true, url: true, isPrimary: true, status: true, createdAt: true,
        profile: { select: { id: true, oderId: true, gender: true, photoVisibility: true } },
      },
    }),
    prisma.profilePhoto.groupBy({ by: ['status'], _count: true }),
  ]);
  const countOf = (s: PhotoStatus) => counts.find(c => c.status === s)?._count ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">ছবি রিভিউ</h1>
        <p className="mt-1 text-sm text-gray-500">অনুমোদনের আগে কোনো ছবি সদস্যরা দেখতে পান না। শালীন ও আসল ছবি অনুমোদন করুন, বাকিগুলো বাতিল করুন।</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map(t => (
          <Link
            key={t.status}
            href={`/admin/photos?status=${t.status}`}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm font-medium ring-1 transition-colors',
              t.status === status ? 'bg-gray-900 text-white ring-gray-900' : 'bg-white text-gray-600 ring-gray-200 hover:text-gray-900'
            )}
          >
            {t.label} <span className="ml-1 opacity-70">{countOf(t.status).toLocaleString('bn-BD')}</span>
          </Link>
        ))}
      </div>

      {photos.length === 0 ? (
        <div className="rounded-2xl bg-white py-16 text-center ring-1 ring-gray-200">
          <ImageOff className="mx-auto h-10 w-10 text-gray-300" />
          <p className="mt-3 text-sm text-gray-500">এখানে কোনো ছবি নেই</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {photos.map(p => (
            <div key={p.id} className="overflow-hidden rounded-2xl bg-white ring-1 ring-gray-200 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
              <a href={p.url} target="_blank" rel="noreferrer" className="relative block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${p.url}?s=thumb`} alt="" className="aspect-square w-full object-cover" />
                <span className="absolute left-2 top-2 flex gap-1">
                  {p.isPrimary && <span className="rounded bg-gray-900/80 px-1.5 py-0.5 text-[10px] text-white">প্রধান</span>}
                  <PhotoStatusChip status={p.status} />
                </span>
              </a>
              <div className="space-y-2 p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <Link href={`/admin/biodatas/${p.profile.id}`} className="font-semibold text-gray-900 hover:text-green-700">
                    {p.profile.oderId ?? 'বায়োডাটা'}
                  </Link>
                  <span className="text-gray-500">{p.profile.gender === 'MALE' ? 'পাত্র' : p.profile.gender === 'FEMALE' ? 'পাত্রী' : ''}</span>
                </div>
                <p className="text-[11px] text-gray-400">
                  {p.createdAt.toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                </p>
                <PhotoReviewButtons photoId={p.id} status={p.status} compact />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
