import { HomeTrainee } from '@/screens/home-trainee';
import { HomeVisitor } from '@/screens/home-visitor';
import { Loading } from '@/kit';
import { useMyEnrollments } from '@/lib/mine';
import { useSession } from '@/lib/session';

export default function Home() {
  const { me } = useSession();
  const mine = useMyEnrollments();
  if (!me) return <HomeVisitor />;
  if (mine.loading && !mine.data) return <Loading h={700} />;
  return mine.data?.items.length ? <HomeTrainee /> : <HomeVisitor />;
}
