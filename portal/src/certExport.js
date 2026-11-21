// Downloading many certificates at once (21 Nov 2026): one PDF with every certificate (each page
// the right way up), or a ZIP with one PDF per certificate, named after the person, the kind and
// the program. Each sheet is pictured exactly as the browser draws it (html-to-image), in the
// academy's design (cert-nibras.js), with its verification QR code.
import QRCode from 'qrcode';
import { loadCertKit } from './certKit.js';

const LIBS = {
  image: 'https://cdnjs.cloudflare.com/ajax/libs/html-to-image/1.11.11/html-to-image.min.js',
  pdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  zip: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'
};
const loaded = {};
const load = (src) => (loaded[src] = loaded[src] || new Promise((resolve, reject) => {
  const s = document.createElement('script');
  s.src = src;
  s.async = true;
  s.onload = resolve;
  s.onerror = () => { delete loaded[src]; reject(new Error('Could not load ' + src)); };
  document.head.appendChild(s);
}));

const safe = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);

function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

// The picture of one certificate as a JPEG, and whether it is portrait
async function picture(kit, cert, holder) {
  const d = cert.design || {};
  const qr = await QRCode.toDataURL(kit.verifyUrl(cert.cert_num), { margin: 0, width: 360, errorCorrectionLevel: 'M', color: { dark: kit.qrColor(d, cert) } }).catch(() => '');
  holder.innerHTML = kit.sheet(cert, d, { qr });
  const node = holder.firstElementChild;
  await Promise.all([...node.querySelectorAll('img')].map((img) => (img.complete ? null : new Promise((r) => { img.onload = r; img.onerror = r; }))));
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const canvas = await window.htmlToImage.toCanvas(node, { pixelRatio: 2, backgroundColor: '#ffffff' });
  return { data: canvas.toDataURL('image/jpeg', 0.9), portrait: kit.isPortrait(d, cert) };
}

// certs: certificates as the server returns them (with their design)
// format: 'pdf' (one file, every certificate) or 'zip' (one PDF each); onProgress(done, total)
export async function exportCertificates(certs, { format = 'pdf', name = 'Nibras certificates', onProgress = () => {} } = {}) {
  const kit = await loadCertKit();
  await Promise.all([load(LIBS.image), load(LIBS.pdf), format === 'zip' ? load(LIBS.zip) : null]);
  const { jsPDF } = window.jspdf;
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-10000px;top:0;';
  document.body.appendChild(holder);
  try {
    const page = (pdf, pic, first) => {
      const o = pic.portrait ? 'portrait' : 'landscape';
      if (!first) pdf.addPage('a4', o);
      pdf.addImage(pic.data, 'JPEG', 0, 0, pic.portrait ? 210 : 297, pic.portrait ? 297 : 210);
    };
    if (format === 'zip') {
      const zip = new window.JSZip();
      const used = new Set();
      for (let i = 0; i < certs.length; i += 1) {
        const c = certs[i];
        const pic = await picture(kit, c, holder);
        const pdf = new jsPDF({ orientation: pic.portrait ? 'portrait' : 'landscape', unit: 'mm', format: 'a4', compress: true });
        page(pdf, pic, true);
        let file = safe(kit.fileName(c, c.design)) + ' - ' + c.cert_num;
        while (used.has(file)) file += '-';
        used.add(file);
        zip.file(file + '.pdf', pdf.output('blob'));
        onProgress(i + 1, certs.length);
      }
      save(await zip.generateAsync({ type: 'blob' }), safe(name) + '.zip');
    } else {
      let pdf = null;
      for (let i = 0; i < certs.length; i += 1) {
        const pic = await picture(kit, certs[i], holder);
        if (!pdf) pdf = new jsPDF({ orientation: pic.portrait ? 'portrait' : 'landscape', unit: 'mm', format: 'a4', compress: true });
        page(pdf, pic, i === 0);
        onProgress(i + 1, certs.length);
      }
      pdf.setProperties({ title: name, author: 'Nibras Academy' });
      save(pdf.output('blob'), safe(name) + '.pdf');
    }
  } finally {
    holder.remove();
  }
}
