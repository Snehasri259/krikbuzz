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
  return (
    <AuthGate>
      <div className="kb-app-bg min-h-screen flex flex-col pb-24 md:pb-10">
        <TopHeader />
        <MatchCentre matchId={id} initialTab={tab ?? 'feed'} />
      </div>
    </AuthGate>
  );
}
