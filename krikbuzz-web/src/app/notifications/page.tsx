'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Bell, BellOff, Megaphone, Radio, Zap } from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { TopHeader } from '@/components/TopHeader';
import { api } from '@/lib/api';
import { AppNotification } from '@/lib/types';

export default function NotificationsPage() {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [perm, setPerm] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');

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
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const result = await Notification.requestPermission();
    setPerm(result);
  }

  return (
    <AuthGate>
    <div className="kb-app-bg min-h-screen flex flex-col pb-24 md:pb-10">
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

          {perm === 'granted' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087A50]/25 border border-[#087A50]/50 px-3 py-1.5 text-xs font-semibold text-[#2BC48A]">
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              Browser Alerts Enabled
            </span>
          ) : perm === 'unsupported' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs text-[#A3BBB2]">
              <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
              Push not supported in this browser
            </span>
          ) : perm === 'denied' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F47A35]/15 border border-[#F47A35]/40 px-3 py-1.5 text-xs text-[#F47A35]">
              <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
              Permission blocked in browser settings
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void requestBrowserNotifications()}
              className="kb-btn-primary inline-flex items-center gap-1.5 px-4 text-xs rounded-full min-h-[40px]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              Enable Browser Alerts
            </button>
          )}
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
