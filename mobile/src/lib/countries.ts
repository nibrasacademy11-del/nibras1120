// Countries as the registration offers them: the Gulf and Egypt first, then the rest of the region
export type Country = { k: string; ar: string; en: string; code: string };
export const COUNTRIES: readonly Country[] = [
  { k: 'SA', ar: 'السعودية', en: 'Saudi Arabia', code: '966' }, { k: 'AE', ar: 'الإمارات', en: 'UAE', code: '971' },
  { k: 'KW', ar: 'الكويت', en: 'Kuwait', code: '965' }, { k: 'QA', ar: 'قطر', en: 'Qatar', code: '974' },
  { k: 'BH', ar: 'البحرين', en: 'Bahrain', code: '973' }, { k: 'OM', ar: 'عُمان', en: 'Oman', code: '968' },
  { k: 'EG', ar: 'مصر', en: 'Egypt', code: '20' }, { k: 'JO', ar: 'الأردن', en: 'Jordan', code: '962' },
  { k: 'YE', ar: 'اليمن', en: 'Yemen', code: '967' }, { k: 'IQ', ar: 'العراق', en: 'Iraq', code: '964' },
  { k: 'SY', ar: 'سوريا', en: 'Syria', code: '963' }, { k: 'LB', ar: 'لبنان', en: 'Lebanon', code: '961' },
  { k: 'PS', ar: 'فلسطين', en: 'Palestine', code: '970' }, { k: 'SD', ar: 'السودان', en: 'Sudan', code: '249' },
  { k: 'LY', ar: 'ليبيا', en: 'Libya', code: '218' }, { k: 'TN', ar: 'تونس', en: 'Tunisia', code: '216' },
  { k: 'DZ', ar: 'الجزائر', en: 'Algeria', code: '213' }, { k: 'MA', ar: 'المغرب', en: 'Morocco', code: '212' },
  { k: 'SO', ar: 'الصومال', en: 'Somalia', code: '252' }, { k: 'DJ', ar: 'جيبوتي', en: 'Djibouti', code: '253' },
  { k: 'MR', ar: 'موريتانيا', en: 'Mauritania', code: '222' }, { k: 'TR', ar: 'تركيا', en: 'Türkiye', code: '90' },
  { k: 'PK', ar: 'باكستان', en: 'Pakistan', code: '92' }, { k: 'IN', ar: 'الهند', en: 'India', code: '91' },
  { k: 'GB', ar: 'بريطانيا', en: 'United Kingdom', code: '44' }, { k: 'US', ar: 'الولايات المتحدة', en: 'United States', code: '1' },
  { k: 'DE', ar: 'ألمانيا', en: 'Germany', code: '49' }, { k: 'FR', ar: 'فرنسا', en: 'France', code: '33' },
];
const BY_LENGTH = [...COUNTRIES].sort((a, b) => b.code.length - a.code.length);

// "+966 55…", "00966…" or a local "055…" → the country and the rest of the number
export function splitPhone(p?: string | null, fallback = '966'): { code: string; rest: string } {
  const latin = String(p || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const plus = /^\s*(\+|00)/.test(latin);
  const d = latin.replace(/\D/g, '').replace(plus ? /^00/ : /^$/, '');
  if (plus) { const c = BY_LENGTH.find((x) => d.startsWith(x.code)); if (c) return { code: c.code, rest: d.slice(c.code.length) }; }
  return { code: fallback, rest: d };
}
export const joinPhone = (code: string, rest: string) => { const r = rest.replace(/\D/g, '').replace(/^0+/, ''); return r ? `+${code}${r}` : ''; };
