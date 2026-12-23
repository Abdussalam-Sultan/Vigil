import crypto from 'node:crypto';
import * as webpush from 'web-push';
import {
  readStore,
  writeStore,
  type ServerNotification,
  type ServerNotificationLevel,
  type WebPushSubscriptionRecord,
} from './store.ts';

export interface NotificationDeliveryStatus {
  inApp: true;
  webPushConfigured: boolean;
  webPushSubscriptions: number;
  webhookConfigured: boolean;
  emailConfigured: boolean;
  emailProvider: 'brevo' | null;
}

interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

function getOrCreateVapidConfig(): VapidConfig {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim() || '';
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim() || '';
  const notifyEmail = process.env.NOTIFY_EMAIL?.trim() || '';
  const subject =
    process.env.VAPID_SUBJECT?.trim() ||
    (/\S+@\S+\.\S+/.test(notifyEmail)
      ? `mailto:${notifyEmail}`
      : 'mailto:notifications@vigil.app');

  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate, subject };
  }

  const store = readStore();
  if (store.webPush?.vapidPublicKey && store.webPush?.vapidPrivateKey) {
    return {
      publicKey: store.webPush.vapidPublicKey,
      privateKey: store.webPush.vapidPrivateKey,
      subject,
    };
  }

  const keys = webpush.generateVAPIDKeys();
  store.webPush = {
    ...(store.webPush || { subscriptions: [] }),
    vapidPublicKey: keys.publicKey,
    vapidPrivateKey: keys.privateKey,
    subscriptions: store.webPush?.subscriptions || [],
  };
  writeStore(store);

  return { publicKey: keys.publicKey, privateKey: keys.privateKey, subject };
}

export function getWebPushPublicKey(): string {
  return getOrCreateVapidConfig().publicKey;
}

function isValidPushEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function saveWebPushSubscription(input: {
  endpoint?: unknown;
  keys?: unknown;
  userAgent?: string;
}): { ok: true; count: number } {
  const endpoint = typeof input.endpoint === 'string' ? input.endpoint.trim() : '';
  const rawKeys = (input.keys && typeof input.keys === 'object'
    ? input.keys
    : {}) as Record<string, unknown>;
  const p256dh = typeof rawKeys.p256dh === 'string' ? rawKeys.p256dh.trim() : '';
  const auth = typeof rawKeys.auth === 'string' ? rawKeys.auth.trim() : '';

  if (!endpoint || !isValidPushEndpoint(endpoint)) {
    throw new Error('Push subscription endpoint must be a valid HTTPS URL.');
  }
  if (!p256dh || !auth || p256dh.length > 300 || auth.length > 200) {
    throw new Error('Push subscription keys are missing or invalid.');
  }

  const store = readStore();
  const current = store.webPush?.subscriptions || [];
  const filtered = current.filter((s) => s.endpoint !== endpoint);
  const record: WebPushSubscriptionRecord = {
    endpoint,
    keys: { p256dh, auth },
    ...(input.userAgent ? { userAgent: input.userAgent.slice(0, 180) } : {}),
    createdAt: new Date().toISOString(),
  };

  store.webPush = {
    ...(store.webPush || {}),
    subscriptions: [record, ...filtered].slice(0, 20),
  };
  writeStore(store);

  return { ok: true, count: store.webPush.subscriptions.length };
}

export function removeWebPushSubscription(endpoint: string): { ok: true; count: number } {
  const trimmed = endpoint.trim();
  const store = readStore();
  const current = store.webPush?.subscriptions || [];
  const next = trimmed ? current.filter((s) => s.endpoint !== trimmed) : current;
  store.webPush = {
    ...(store.webPush || {}),
    subscriptions: next,
  };
  writeStore(store);
  return { ok: true, count: next.length };
}

export function getNotificationDeliveryStatus(): NotificationDeliveryStatus {
  const store = readStore();
  const subCount = (store.webPush?.subscriptions || []).length;
  const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL?.trim() || '';
  const brevoKey = process.env.BREVO_API_KEY?.trim() || '';
  const notifyEmail = process.env.NOTIFY_EMAIL?.trim() || '';
  const validEmail = /\S+@\S+\.\S+/.test(notifyEmail);
  const webhookValid =
    /^https:\/\//i.test(webhookUrl) ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(webhookUrl);
  const emailProvider: 'brevo' | null = validEmail && brevoKey ? 'brevo' : null;
  return {
    inApp: true,
    webPushConfigured: subCount > 0,
    webPushSubscriptions: subCount,
    webhookConfigured: webhookValid,
    emailConfigured: emailProvider !== null,
    emailProvider,
  };
}

export function listServerNotifications(): ServerNotification[] {
  const store = readStore();
  return store.notifications || [];
}

export function markServerNotificationsRead(ids?: string[]): number {
  const store = readStore();
  const list = store.notifications || [];
  const idSet = ids && ids.length > 0 ? new Set(ids) : null;
  let updated = 0;

  store.notifications = list.map((n) => {
    if (n.read) return n;
    if (idSet && !idSet.has(n.id)) return n;
    updated += 1;
    return { ...n, read: true };
  });

  if (updated > 0) {
    writeStore(store);
  }
  return updated;
}

export function clearServerNotifications(): void {
  const store = readStore();
  if ((store.notifications || []).length === 0) return;
  store.notifications = [];
  writeStore(store);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendWebPushNotifications(
  note: Pick<ServerNotification, 'id' | 'title' | 'body' | 'level' | 'opportunityId'>
): Promise<{ sent: number; removed: number }> {
  const store = readStore();
  const subscriptions = store.webPush?.subscriptions || [];
  if (subscriptions.length === 0) return { sent: 0, removed: 0 };

  const vapid = getOrCreateVapidConfig();
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, '') || '';
  const payload = JSON.stringify({
    id: note.id,
    title: note.title.slice(0, 120),
    body: note.body.slice(0, 320),
    level: note.level,
    url: /^https:\/\//i.test(appUrl) ? appUrl : '/',
    tag: note.id,
  });

  const expiredEndpoints = new Set<string>();
  let sent = 0;

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          payload,
          { TTL: 86_400 }
        );
        sent += 1;
      } catch (err) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.add(sub.endpoint);
        } else {
          console.warn(
            '[Vigil Notifications] Web Push failed:',
            statusCode || (err instanceof Error ? err.message : err)
          );
        }
      }
    })
  );

  if (expiredEndpoints.size > 0) {
    const latestStore = readStore();
    latestStore.webPush = {
      ...(latestStore.webPush || {}),
      subscriptions: (latestStore.webPush?.subscriptions || []).filter(
        (s) => !expiredEndpoints.has(s.endpoint)
      ),
    };
    writeStore(latestStore);
  }

  return { sent, removed: expiredEndpoints.size };
}

export async function sendTestWebPush(): Promise<{ sent: number; removed: number }> {
  return sendWebPushNotifications({
    id: `test_${Date.now()}`,
    title: 'Vigil push notifications are on',
    body: 'You’ll get alerts right here when new matches are found or forms finish filling.',
    level: 'success',
  });
}

async function sendWebhookNotification(note: ServerNotification): Promise<void> {
  const rawUrl = process.env.NOTIFICATION_WEBHOOK_URL?.trim() || '';
  if (!rawUrl) return;
  if (
    !/^https:\/\//i.test(rawUrl) &&
    !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(rawUrl)
  ) {
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, '') || '';
    const isNtfy = /ntfy\.sh/i.test(rawUrl);
    const isDiscord = /discord(app)?\.com\/api\/webhooks/i.test(rawUrl);

    if (isNtfy) {
      await fetch(rawUrl, {
        method: 'POST',
        headers: {
          Title: note.title.slice(0, 120),
          Priority: note.level === 'action' || note.level === 'error' ? 'high' : 'default',
          Tags: note.level === 'action' ? 'warning' : note.level === 'error' ? 'x' : 'white_check_mark',
          ...(appUrl ? { Click: appUrl } : {}),
        },
        body: note.body.slice(0, 600),
        signal: controller.signal,
      });
      return;
    }

    const payload = isDiscord
      ? {
          content: `**${note.title}**\n${note.body}${appUrl ? `\n${appUrl}` : ''}`.slice(0, 1900),
        }
      : {
          text: `${note.title} — ${note.body}${appUrl ? ` (${appUrl})` : ''}`,
          source: 'vigil',
          notification: note,
        };

    await fetch(rawUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    console.warn(
      '[Vigil Notifications] Webhook delivery failed:',
      err instanceof Error ? err.message : err
    );
  } finally {
    clearTimeout(timer);
  }
}

function parseSender(raw: string, fallbackEmail: string): { name: string; email: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(.*?)<([^>]+)>$/);
  if (match && /\S+@\S+\.\S+/.test(match[2].trim())) {
    return {
      name: match[1].trim().replace(/^["']|["']$/g, '') || 'Vigil',
      email: match[2].trim(),
    };
  }
  if (/\S+@\S+\.\S+/.test(trimmed)) {
    return { name: 'Vigil', email: trimmed };
  }
  return { name: 'Vigil', email: fallbackEmail };
}

async function sendEmailNotification(note: ServerNotification): Promise<void> {
  const brevoKey = process.env.BREVO_API_KEY?.trim() || '';
  const to = process.env.NOTIFY_EMAIL?.trim() || '';
  if (!brevoKey || !to || !/\S+@\S+\.\S+/.test(to)) return;

  const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, '') || '';
  const safeAppLink = /^https:\/\//i.test(appUrl) ? appUrl : '';
  const subject = `[Vigil] ${note.title.slice(0, 120)}`;
  const textContent = `${note.title}\n\n${note.body}${safeAppLink ? `\n\nOpen Vigil: ${safeAppLink}` : ''}`;
  const htmlContent = `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;line-height:1.5;color:#111827"><h2 style="margin:0 0 8px;font-size:18px">${escapeHtml(note.title)}</h2><p style="margin:0 0 16px;font-size:14px;color:#374151">${escapeHtml(note.body)}</p>${safeAppLink ? `<a href="${escapeHtml(safeAppLink)}" style="display:inline-block;background:#0f4c5c;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:13px;font-weight:600">Open Vigil</a>` : ''}</div>`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const sender = parseSender(process.env.NOTIFICATION_FROM_EMAIL || '', to);
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': brevoKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender,
        to: [{ email: to }],
        subject,
        textContent,
        htmlContent,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.warn('[Vigil Notifications] Brevo returned HTTP', res.status);
    }
  } catch (err) {
    console.warn(
      '[Vigil Notifications] Email delivery failed:',
      err instanceof Error ? err.message : err
    );
  } finally {
    clearTimeout(timer);
  }
}

export interface CreateNotificationInput {
  title: string;
  body: string;
  level?: ServerNotificationLevel;
  opportunityId?: string;
  jobId?: string;
  dedupeKey?: string;
  dispatchOutbound?: boolean;
}

export function createServerNotification(
  input: CreateNotificationInput
): ServerNotification {
  const store = readStore();
  const existing = store.notifications || [];

  if (input.dedupeKey) {
    const found = existing.find((n) => n.dedupeKey === input.dedupeKey);
    if (found) return found;
  }

  const note: ServerNotification = {
    id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
    title: String(input.title || 'Vigil update').trim().slice(0, 120),
    body: String(input.body || '').trim().slice(0, 600),
    level: input.level || 'info',
    createdAt: new Date().toISOString(),
    read: false,
    ...(input.opportunityId ? { opportunityId: String(input.opportunityId).slice(0, 80) } : {}),
    ...(input.jobId ? { jobId: String(input.jobId).slice(0, 80) } : {}),
    ...(input.dedupeKey ? { dedupeKey: String(input.dedupeKey).slice(0, 140) } : {}),
  };

  store.notifications = [note, ...existing].slice(0, 80);
  writeStore(store);

  if (input.dispatchOutbound !== false) {
    void Promise.allSettled([
      sendWebPushNotifications(note),
      sendWebhookNotification(note),
      sendEmailNotification(note),
    ]);
  }

  return note;
}
