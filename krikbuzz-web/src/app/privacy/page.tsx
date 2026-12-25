import { PublicNav } from '@/components/PublicNav';
import { PublicFooter } from '@/components/PublicFooter';

export default function PrivacyPage() {
  return (
    <div className="kb-light-bg min-h-screen flex flex-col">
      <PublicNav />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 sm:px-6 py-12 space-y-5">
        <h1 className="font-display text-4xl font-bold text-[#123D30]">Privacy Policy</h1>
        <p className="text-sm text-[#202923]/80 leading-relaxed">
          Krikbuzz Live stores only the minimum information required to operate your account:
          display name, email address, hashed password (bcrypt), predictions, and chat messages you
          choose to submit.
        </p>
        <div className="kb-light-card p-6 space-y-3 text-sm text-[#202923]/80 leading-relaxed">
          <h2 className="font-display text-lg font-bold text-[#123D30]">Security &amp; Secrets</h2>
          <p>
            Passwords are never stored in plaintext. API keys for external cricket feeds and AI
            commentary providers remain strictly on the backend server.
          </p>
          <h2 className="font-display text-lg font-bold text-[#123D30]">Notifications</h2>
          <p>
            Browser notifications are only triggered if you explicitly grant permission in your browser.
          </p>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
