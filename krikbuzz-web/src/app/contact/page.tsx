import { PublicNav } from '@/components/PublicNav';
import { PublicFooter } from '@/components/PublicFooter';
import { Mail, MessageSquare, Shield } from 'lucide-react';

export default function ContactPage() {
  return (
    <div className="kb-light-bg min-h-screen flex flex-col">
      <PublicNav />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 sm:px-6 py-12 space-y-6">
        <h1 className="font-display text-4xl font-bold text-[#123D30]">Contact Krikbuzz Live</h1>
        <p className="text-sm sm:text-base text-[#202923]/80">
          Have feedback about the match centre, predictions, or admin console? Reach out to the team.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="kb-light-card p-5 space-y-2">
            <Mail className="h-5 w-5 text-[#087A50]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[#123D30]">General Support</h2>
            <p className="text-xs text-[#202923]/70">support@krikbuzz.local</p>
          </div>
          <div className="kb-light-card p-5 space-y-2">
            <Shield className="h-5 w-5 text-[#F47A35]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[#123D30]">Admin Provisioning</h2>
            <p className="text-xs text-[#202923]/70">admin@krikbuzz.local (authorized operators only)</p>
          </div>
          <div className="kb-light-card p-5 space-y-2">
            <MessageSquare className="h-5 w-5 text-[#087A50]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[#123D30]">Community</h2>
            <p className="text-xs text-[#202923]/70">Join live match-specific chat inside any match centre.</p>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
