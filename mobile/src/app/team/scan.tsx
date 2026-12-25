// Clocking in and out: the camera on the code of the academy's screen
import { router } from 'expo-router';
import { useState } from 'react';
import { goBack, toast } from '@/kit';
import { todayKey, time } from '@/lib/format';
import { useRun } from '@/lib/team';
import { Scanner } from '@/screens/scanner';
import { useMyMonth } from '@/screens/team/punch';

// The code is a link: …/attendance/scan?s=<station>&t=<token>&w=<step>
const read = (text: string) => { const q = new URLSearchParams(text.split('?')[1] || ''); const [station, token, step] = ['s', 't', 'w'].map((k) => q.get(k) || ''); return station && token ? { station, token, step } : null; };
export default function Scan() {
  const { run } = useRun();
  const [turn, setTurn] = useState(0);
  const month = useMyMonth();
  const inn = month.data?.days.find((d) => d.date === todayKey())?.checkIn;
  // a wrong or an old code: the camera looks again
  const again = () => setTimeout(() => setTurn((n) => n + 1), 1200);
  const got = async (text: string) => {
    const code = read(text);
    if (!code) { toast('ده مش رمز الحضور. امسح الرمز اللي على شاشة الأكاديمية.', true); again(); return; }
    const r = await run<{ action: string; checkIn: string | null; checkOut: string | null }>('scan', '/api/v2/attendance/scan', { body: { ...code, step: Number(code.step) || code.step }, touch: ['/api/v2/attendance', '/api/v2/my-team'] });
    if (!r) { again(); return; }
    toast(r.checkOut ? `اتسجّل انصرافك ${time(r.checkOut)}` : `اتسجّل حضورك ${time(r.checkIn || new Date())}`);
    if (router.canGoBack()) router.back(); else router.replace('/team/today' as any);
  };
  return <Scanner key={turn} t={inn ? 'سجّل الانصراف' : 'سجّل الحضور'} s="وجّه الكاميرا على الرمز اللي على شاشة الأكاديمية. الرمز بيتغيّر كل شوية." onCode={got} onClose={() => goBack('/team/today')} />;
}
