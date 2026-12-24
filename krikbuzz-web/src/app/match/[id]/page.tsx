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
    <div className="min-h-screen flex flex-col">
      <TopHeader />
      <MatchCentre matchId={id} initialTab={tab ?? 'feed'} />
    </div>
  );
}
