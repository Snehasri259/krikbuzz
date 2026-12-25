import Link from 'next/link';

export function PublicFooter() {
  return (
    <footer className="bg-[#081A15] text-[#F8FAF7] border-t border-[#087A50]/30">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <img src="/krikbuzz-logo.svg" alt="Krikbuzz Live" className="h-9 w-auto" />
            <p className="text-sm text-[#A3BBB2] max-w-sm leading-relaxed">
              Every Ball. Every Moment. Every Emotion. A cricket-first match centre delivering live
              scores, ball-by-ball commentary, predictions, grounded AI answers, and fan community.
            </p>
            <p className="text-xs font-medium text-[#F47A35]">
              Feel the Game. Live! · No live video streaming
            </p>
          </div>

          <div className="md:col-span-2 space-y-2.5 text-sm">
            <h3 className="font-display font-bold text-[#F8FAF7]">Explore</h3>
            <ul className="space-y-1.5 text-[#A3BBB2]">
              <li><Link href="/" className="hover:text-[#F8FAF7]">Home</Link></li>
              <li><Link href="/matches" className="hover:text-[#F8FAF7]">Matches</Link></li>
              <li><Link href="/#features" className="hover:text-[#F8FAF7]">Features</Link></li>
              <li><Link href="/predictions" className="hover:text-[#F8FAF7]">Predictions</Link></li>
              <li><Link href="/leaderboard" className="hover:text-[#F8FAF7]">Leaderboard</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2.5 text-sm">
            <h3 className="font-display font-bold text-[#F8FAF7]">Access</h3>
            <ul className="space-y-1.5 text-[#A3BBB2]">
              <li><Link href="/auth" className="hover:text-[#F8FAF7]">Get Started</Link></li>
              <li><Link href="/login/fan" className="hover:text-[#F8FAF7]">Fan Login</Link></li>
              <li><Link href="/signup/fan" className="hover:text-[#F8FAF7]">Create Account</Link></li>
              <li><Link href="/login/admin" className="text-[#F47A35] hover:text-[#F8FAF7]">Admin Login</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <h3 className="font-display font-bold text-[#F8FAF7]">Company</h3>
            <ul className="space-y-1.5 text-[#A3BBB2]">
              <li><Link href="/about" className="hover:text-[#F8FAF7]">About Krikbuzz</Link></li>
              <li><Link href="/contact" className="hover:text-[#F8FAF7]">Contact</Link></li>
              <li><Link href="/privacy" className="hover:text-[#F8FAF7]">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-[#F8FAF7]">Terms &amp; Conditions</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#A3BBB2]">
          <p>
            Demonstration fixtures &amp; the <strong className="text-[#F8FAF7]">demo</strong> match
            are clearly labelled <strong className="text-[#F47A35]">DEMO</strong> / simulated.
          </p>
          <p>© {new Date().getFullYear()} Krikbuzz Live · All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
