'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Bell, BellOff, Megaphone, Radio, Volume2, Zap } from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { TopHeader } from '@/components/TopHeader';
import { api } from '@/lib/api';
import { showSystemNotification, unlockAlertAudio } from '@/lib/sound';
import { AppNotification } from '@/lib/types';

export default function NotificationsPage() {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [perm, setPerm] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');
  const [testStatus, setTestStatus] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPerm(Notification.permission);
    } else {
      setPerm('unsupported');
    }

    api
      .getNotifications()
      .then((res) => setItems(res.notifications))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  async function requestBrowserNotifications() {
    unlockAlertAudio();
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const result = await Notification.requestPermission();
    setPerm(result);
    if (result === 'granted') {
      showSystemNotification(
        'Krikbuzz Alerts Enabled',
        'Wicket alerts will chime & vibrate when the app is open or in the background.',
        'kb-enabled',
        true
      );
      setTestStatus('Enabled! Test alert sent with chime.');
    }
  }

  function handleTestAlert() {
    unlockAlertAudio();
    const sent = showSystemNotification(
      'WICKET! Test Alert',
      'Krikbuzz Live sound & OS notification test.',
      'kb-test',
      true
    );
    setTestStatus(
      sent
        ? 'Test sound + OS notification sent!'
        : 'Sound chime played! Enable browser notification permission for OS banners.'
    );
  }

  return (
    <AuthGate>
      <div className="kb-app-bg min-h-screen flex flex-col pb-24 lg:pb-10">
        <TopHeader />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#F47A35]">
                Match Alerts
              </p>
              <h1 className="font-display text-3xl font-bold text-[#F8FAF7] flex items-center gap-2">
                <Bell className="h-7 w-7 text-[#F47A35]" aria-hidden="true" />
                Notifications
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {perm === 'granted' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087A50]/25 border border-[#087A50]/50 px-3 py-1.5 text-xs font-semibold text-[#2BC48A]">
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  OS Alerts On
                </span>
              ) : perm === 'unsupported' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs text-[#A3BBB2]">
                  <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Push unsupported
                </span>
              ) : perm === 'denied' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F47A35]/15 border border-[#F47A35]/40 px-3 py-1.5 text-xs text-[#F47A35]">
                  <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Blocked in browser
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void requestBrowserNotifications()}
                  className="kb-btn-primary inline-flex items-center gap-1.5 px-4 text-xs rounded-full min-h-[40px]"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  Enable Alerts
                </button>
              )}

              <button
                type="button"
                onClick={handleTestAlert}
                className="kb-btn-secondary inline-flex items-center gap-1.5 px-4 text-xs rounded-full min-h-[40px]"
              >
                <Volume2 className="h-4 w-4 text-[#F47A35]" aria-hidden="true" />
                Test Sound
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#123D30]/60 px-4 py-3 text-xs text-[#A3BBB2] leading-relaxed">
            Keep the Krikbuzz tab/PWA open (even in the background while using another app) with
            notification permission allowed and Do Not Disturb off to receive audible wicket alerts
            with vibration. <strong className="text-[#F8FAF7]">Note:</strong> waking a fully closed
            mobile app requires a VAPID Web Push server subscription.
            {testStatus && <div className="mt-1.5 font-semibold text-[#2BC48A]">{testStatus}</div>}
          </div>

          {loading ? (
            <div className="space-y-2.5">
              <div className="kb-card h-20 animate-pulse" />
              <div className="kb-card h-20 animate-pulse" />
            </div>
          ) : items.length === 0 ? (
            <div className="kb-card p-8 text-center text-sm text-[#A3BBB2]">
              No wicket alerts or announcements yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((n) => (
                <article
                  key={n.id}
                  className={`kb-card p-4 flex items-start gap-3 ${
                    n.kind === 'wicket' ? 'border-[#F47A35]/40 bg-[#F47A35]/[0.08]' : ''
                  }`}
                >
                  <span
                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      n.kind === 'wicket'
                        ? 'bg-[#F47A35] text-white'
                        : n.kind === 'announcement'
                          ? 'bg-[#087A50] text-white'
                          : 'bg-[#123D30] text-[#2BC48A]'
                    }`}
                  >
                    {n.kind === 'announcement' ? (
                      <Megaphone className="h-4 w-4" />
                    ) : n.kind === 'wicket' ? (
                      <Zap className="h-4 w-4" />
                    ) : (
                      <Radio className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-bold text-[#F8FAF7]">{n.title}</h2>
                      <span className="text-[11px] text-[#A3BBB2]">
                        {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-xs text-[#A3BBB2] leading-relaxed">{n.body}</p>
                    {n.matchId && (
                      <Link
                        href={`/match/${n.matchId}`}
                        className="inline-block pt-1 text-[11px] font-semibold text-[#2BC48A] hover:underline"
                      >
                        Open match centre
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </main>
      </div>
    </AuthGate>
  );
}
