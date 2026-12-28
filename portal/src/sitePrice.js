// The price of a program as the website shows it: its own discount taken off, with a printed
// certificate and with a PDF one. The website is the only place prices are set (28 Dec 2026), so the
// staff portal fills it in and does not let it be typed over; an agreement on less is a discount.
export function sitePrice(p) {
  const code = String(p?.currency || 'SAR').trim().toUpperCase();
  const net = (v) => Math.round((v || 0) * (100 - Math.min(Math.max(p?.discountPercent || 0, 0), 90))) / 100;
  return { currency: code === 'US$' || code === '$' ? 'USD' : code, full: net(p?.price), pdf: net(p?.pdfPrice) };
}
