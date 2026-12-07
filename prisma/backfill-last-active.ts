/**
 * One-off: give existing members a "last active" time from what they already did on the site (viewing
 * biodatas, messages, connections, payments, biodata edits), so the feature doesn't start blank.
 * Only fills members whose lastActiveAt is still empty. Run once after `prisma db push`:
 *   npx tsx prisma/backfill-last-active.ts
 */
import { PrismaClient } from '@prisma/client';
import { IMPORTED_EMAIL_DOMAIN } from '../src/lib/imported-biodata';

const prisma = new PrismaClient();

async function main() {
  const updated = await prisma.$executeRaw`
    UPDATE users u SET "lastActiveAt" = a.last
    FROM (
      SELECT id, GREATEST(
        (SELECT MAX("viewedAt") FROM recently_viewed WHERE "userId" = users.id),
        (SELECT MAX("createdAt") FROM messages WHERE "senderId" = users.id),
        (SELECT MAX("updatedAt") FROM connections WHERE "senderId" = users.id OR "receiverId" = users.id),
        (SELECT MAX("createdAt") FROM payments WHERE "userId" = users.id),
        (SELECT MAX("updatedAt") FROM profiles WHERE "userId" = users.id),
        users."createdAt"
      ) AS last
      FROM users
      -- Imported biodatas sit on placeholder accounts nobody logs into: they never show a last active time
      WHERE users.email NOT LIKE ${'%' + IMPORTED_EMAIL_DOMAIN}
    ) a
    WHERE u.id = a.id AND u."lastActiveAt" IS NULL
  `;
  console.log(`Filled last active time for ${updated} members`);
}

main().finally(() => prisma.$disconnect());
