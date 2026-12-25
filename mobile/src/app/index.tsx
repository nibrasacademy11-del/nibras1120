// Where the app opens: the team's day, the academy's home, or the welcome the first time
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { readJson } from '@/lib/kv';
import { takeNext } from '@/lib/next';
import { useSession } from '@/lib/session';

export default function Index() {
  const { me } = useSession();
  const [next] = useState(takeNext);
  if (me?.security?.mustChangePassword) return <Redirect href="/new-password" />;
  if (me?.user.isStaff) return <Redirect href="/team/today" />;
  if (me && next) return <Redirect href={next as any} />;
  return <Redirect href={me || readJson('welcomed', false) ? '/home' : '/welcome'} />;
}
