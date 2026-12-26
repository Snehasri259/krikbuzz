import { AuthGate } from '@/components/AuthGate';
import { TopHeader } from '@/components/TopHeader';
import { MatchCentre } from '@/components/MatchCentre';

export default async function MatchPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
  const content = (
    <div className="kb-app-bg min-h-screen flex flex-col pb-32 lg:pb-10">
      <TopHeader />
      <MatchCentre matchId={id} initialTab={tab ?? 'feed'} />
    </div>
  );

  // Allow unauthenticated read-only viewing of the live demo match;
  // predictions and chat remain gated behind Fan login inside their panels.
  if (id === 'demo') {
    return content;
  }

  return <AuthGate>{content}</AuthGate>;
}
