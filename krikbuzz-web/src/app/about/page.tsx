import Link from 'next/link';
import { PublicNav } from '@/components/PublicNav';
import { PublicFooter } from '@/components/PublicFooter';
import { Activity, Bot, ShieldCheck, Smartphone } from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="kb-light-bg min-h-screen flex flex-col">
      <PublicNav />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-3">
          <span className="text-xs font-bold uppercase tracking-widest text-[#087A50]">
            About Krikbuzz Live
          </span>
          <h1 className="font-display text-4xl font-bold text-[#123D30]">
            Every Ball. Every Moment. Every Emotion.
          </h1>
          <p className="text-base text-[#202923]/80 leading-relaxed">
            Krikbuzz Live is a cricket-first match centre built for fans who want crisp, fast live
            scores, structured scorecards, ball-by-ball commentary, next-over prediction games, and
            moderated match chat without video streaming clutter.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            {
              icon: Activity,
              title: 'Real-Time Native WebSockets',
              desc: 'Every delivery is persisted transactionally and streamed over native WebSockets with sequence replay on reconnect.'
            },
            {
              icon: Bot,
              title: 'Grounded Match AI',
              desc: 'Ask the Match computes facts strictly from stored deliveries and refuses questions outside the match database.'
            },
            {
              icon: Smartphone,
              title: 'Mobile-First PWA',
              desc: 'Designed for one-handed match-day browsing with offline scorecard caching via Service Worker.'
            },
            {
              icon: ShieldCheck,
              title: 'Role-Enforced Admin Console',
              desc: 'Match management, manual scoring, chat moderation, and simulator controls are strictly protected server-side.'
            }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="kb-light-card p-5 space-y-2">
                <Icon className="h-6 w-6 text-[#087A50]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#123D30]">{item.title}</h2>
                <p className="text-sm text-[#202923]/75">{item.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="kb-mist-card p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#123D30]">Ready to jump in?</h2>
            <p className="text-sm text-[#202923]/75">Explore ongoing matches or choose Fan / Admin access.</p>
          </div>
          <div className="flex gap-2.5">
            <Link href="/matches" className="kb-btn-primary inline-flex items-center px-5 text-sm rounded-full">
              Explore Matches
            </Link>
            <Link href="/auth" className="kb-btn-outline-dark inline-flex items-center px-5 text-sm rounded-full">
              Get Started
            </Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
