// The app's own pictures (the same photos the website uses, sized for a phone)
export const PHOTO = {
  hall: require('../../assets/photos/hall.webp'),
  team: require('../../assets/photos/team.webp'),
  cert: require('../../assets/photos/cert.webp'),
  walk: require('../../assets/photos/walk.webp'),
  desk: require('../../assets/photos/desk.webp'),
  office: require('../../assets/photos/office.webp'),
  class: require('../../assets/photos/class.webp'),
  board: require('../../assets/photos/board.webp'),
  talk: require('../../assets/photos/talk.webp'),
  lead: require('../../assets/photos/lead.webp'),
  factory: require('../../assets/photos/factory.webp'),
} as const;
export type PhotoName = keyof typeof PHOTO;

export const LOGO = {
  adib: require('../../assets/photos/adib.webp'),
  qnb: require('../../assets/photos/qnb.webp'),
  tamara: require('../../assets/photos/tamara.webp'),
  tabby: require('../../assets/photos/tabby.svg'),
} as const;

export const PARTNERS: readonly { key: string; ar: string; en: string; src: number }[] = [
  { key: 'iso-29993', ar: 'ISO 29993', en: 'ISO 29993', src: require('../../assets/photos/a-iso-29993.webp') },
  { key: 'pennsylvania', ar: 'ولاية بنسلفانيا', en: 'Pennsylvania', src: require('../../assets/photos/a-pennsylvania.webp') },
  { key: 'iaf', ar: 'IAF', en: 'IAF', src: require('../../assets/photos/a-iaf.webp') },
  { key: 'uae-mofa', ar: 'وزارة الخارجية الإماراتية', en: 'UAE Ministry of Foreign Affairs', src: require('../../assets/photos/a-uae-mofa.webp') },
  { key: 'egac', ar: 'EGAC', en: 'EGAC', src: require('../../assets/photos/a-egac.webp') },
  { key: 'birmingham-college', ar: 'كلية برمنجهام المهنية', en: 'Birmingham Professional College', src: require('../../assets/photos/a-birmingham-college.webp') },
  { key: 'iso-21001', ar: 'ISO 21001', en: 'ISO 21001', src: require('../../assets/photos/a-iso-21001.webp') },
  { key: 'ajman-tourism', ar: 'دائرة التنمية السياحية، عجمان', en: 'Ajman Tourism Development', src: require('../../assets/photos/a-ajman-tourism.webp') },
  { key: 'apostille', ar: 'أبوستيل', en: 'Apostille', src: require('../../assets/photos/a-apostille.webp') },
  { key: 'egypt-mofa', ar: 'وزارة الخارجية المصرية', en: 'Egypt Ministry of Foreign Affairs', src: require('../../assets/photos/a-egypt-mofa.webp') },
  { key: 'ajman-free-zone', ar: 'منطقة عجمان الحرة', en: 'Ajman Free Zone', src: require('../../assets/photos/a-ajman-free-zone.webp') },
  { key: 'iso-9001', ar: 'ISO 9001', en: 'ISO 9001', src: require('../../assets/photos/a-iso-9001.webp') },
  { key: 'egypt-gafi', ar: 'الهيئة العامة للاستثمار', en: 'GAFI, Egypt', src: require('../../assets/photos/a-egypt-gafi.webp') },
  { key: 'egypt-trade-industry', ar: 'وزارة التجارة والصناعة', en: 'Ministry of Trade and Industry', src: require('../../assets/photos/a-egypt-trade-industry.webp') },
];
