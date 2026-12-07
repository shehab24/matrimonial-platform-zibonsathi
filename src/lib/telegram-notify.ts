/**
 * Send Telegram notifications to admin
 */

const TELEGRAM_BOT_TOKEN = process.env.ADMIN_TELEGRAM_BOT_TOKEN;
const ADMIN_CHAT_ID = process.env.ADMIN_TELEGRAM_CHAT_ID;

export async function notifyAdminTelegram(message: string): Promise<boolean> {
  if (!TELEGRAM_BOT_TOKEN || !ADMIN_CHAT_ID) {
    console.log('Telegram notification not configured, skipping');
    return false;
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: ADMIN_CHAT_ID,
          text: message,
          parse_mode: 'Markdown',
        }),
      }
    );

    if (!response.ok) {
      console.error('Telegram notification failed:', await response.text());
      return false;
    }

    return true;
  } catch (error) {
    console.error('Telegram notification error:', error);
    return false;
  }
}

export async function notifyNewBiodataSubmitted(biodataId: string, gender: string, isResubmission: boolean = false): Promise<void> {
  const genderLabel = gender === 'MALE' ? 'পাত্র' : 'পাত্রী';
  const title = isResubmission ? '🔄 *বায়োডাটা পুনরায় জমা হয়েছে!*' : '📋 *নতুন বায়োডাটা জমা হয়েছে!*';
  const message = `${title}

🆔 ID: \`${biodataId}\`
⚧ ধরন: ${genderLabel}

🔗 [অনুমোদন করতে ক্লিক করুন](https://zibonsathi.com/admin/biodatas)`;

  await notifyAdminTelegram(message);
}

export async function notifyPhotoUploaded(biodataId: string): Promise<void> {
  const message = `📸 *নতুন ছবি আপলোড হয়েছে!*

🆔 ID: \`${biodataId}\`

🔗 [রিভিউ করতে ক্লিক করুন](https://zibonsathi.com/admin/photos)`;

  await notifyAdminTelegram(message);
}
