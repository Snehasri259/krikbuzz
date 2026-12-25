import { PublicNav } from '@/components/PublicNav';
import { PublicFooter } from '@/components/PublicFooter';

export default function TermsPage() {
  return (
    <div className="kb-light-bg min-h-screen flex flex-col">
      <PublicNav />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 sm:px-6 py-12 space-y-5">
        <h1 className="font-display text-4xl font-bold text-[#123D30]">Terms &amp; Conditions</h1>
        <div className="kb-light-card p-6 space-y-3 text-sm text-[#202923]/80 leading-relaxed">
          <h2 className="font-display text-lg font-bold text-[#123D30]">Match Data</h2>
          <p>
            Demonstration matches (including the live <strong>demo</strong> feed) are simulated and
            labelled clearly as <strong>DEMO</strong>. External matches come from CricketData.org
            under its free-tier caching limits.
          </p>
          <h2 className="font-display text-lg font-bold text-[#123D30]">Predictions &amp; Community</h2>
          <p>
            Over predictions are strictly for entertainment and fan leaderboard points — no real-money
            wagering is supported. Abusive or spam chat messages may be blocked or removed by moderation.
          </p>
          <h2 className="font-display text-lg font-bold text-[#123D30]">No Video Streaming</h2>
          <p>
            Krikbuzz Live is a cricket match centre and community platform; it does not host or stream
            live match video.
          </p>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
