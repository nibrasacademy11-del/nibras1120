// What the server says about the app: which of the newer parts it already has, the oldest version
// that still works, and how to reach the academy. A part the server does not have yet is not shown.
import { api } from './api';
import { peek, useQuery } from './query';

export type AppConfig = {
  minVersion?: string; latestVersion?: string;
  stores?: { ios?: string; android?: string };
  support?: { whatsapp?: string; email?: string };
  features?: { alerts?: boolean; checkout?: boolean; groups?: boolean; push?: boolean; pushIos?: boolean };
};
const PATH = '/api/auth/app/config';
export function useAppConfig() {
  const { data } = useQuery<AppConfig>(PATH, { fresh: 1800 });
  return { features: data?.features || {}, whatsapp: data?.support?.whatsapp || '201112220796', email: data?.support?.email || 'info@nibras-ac.com', min: data?.minVersion || '1.0.0', latest: data?.latestVersion || '1.0.0', stores: data?.stores || {} };
}
export async function readConfig(): Promise<AppConfig> {
  return peek<AppConfig>(PATH) || api<AppConfig>(PATH, { auth: false });
}
export const older = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
