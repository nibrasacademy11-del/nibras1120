// Website pictures of any size and quality (30 Dec 2026): a big picture is made ready in the browser
// before it is sent, so it goes up in seconds on a slow line. The website shows pictures 1600 wide at
// most, so 2560 on the longer side loses nothing that can be seen. Only for the website's pictures:
// customers' documents are sent exactly as they are.
const LONGEST = 2560;
const SMALL_ENOUGH = 600 * 1024;
const QUALITY = 0.9;
const READY = ['image/jpeg', 'image/png', 'image/webp'];

// What the file really is, from its first bytes: phones and Windows often leave the type empty
async function kindOf(file) {
  const b = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const s = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && s(1, 4) === 'PNG') return 'image/png';
  if (s(0, 4) === 'GIF8') return 'image/gif';
  if (s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP') return s(12, 16) === 'VP8X' && (b[20] & 2) ? 'moving' : 'image/webp';
  if (s(4, 8) === 'ftyp') return /^(hei|hev|mif1|msf1)/.test(s(8, 12)) ? 'image/heic' : /^avi/.test(s(8, 12)) ? 'image/avif' : 'other';
  return 'other';
}

function open(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
    img.src = url;
  });
}

const toFile = (canvas, type) => new Promise((resolve) => { canvas.toBlob(resolve, type, QUALITY); });

function seeThrough(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}

// The picture to send: a lighter one, or the file itself when it is light already or moves (GIF)
export async function lighterPicture(file) {
  const kind = await kindOf(file);
  if (kind === 'image/gif' || kind === 'moving') return file;
  const ready = READY.includes(kind);
  if (ready && file.size <= SMALL_ENOUGH) return file;
  let img;
  try { img = await open(file); } catch {
    if (kind === 'image/heic') throw new Error('الصورة دي بصيغة الآيفون (HEIC) والمتصفح ده ما بيفتحهاش. ارفعها من الآيفون نفسه، أو احفظها JPG الأول. / This iPhone picture (HEIC) cannot be opened by this browser. Upload it from the iPhone, or save it as JPG first.');
    return file;   // the server says what is wrong with it
  }
  try {
    const scale = Math.min(1, LONGEST / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    let out = await toFile(canvas, 'image/webp');
    if (!out || out.type !== 'image/webp') {   // Safari does not write WebP
      if (kind !== 'image/jpeg' && seeThrough(ctx, canvas.width, canvas.height)) out = await toFile(canvas, 'image/png');
      else out = await toFile(canvas, 'image/jpeg');
    }
    canvas.width = 0;
    if (!out || (ready && out.size >= file.size)) return file;
    const ext = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }[out.type];
    return new File([out], `${(file.name || 'picture').replace(/\.[^.]*$/, '')}.${ext}`, { type: out.type });
  } catch {
    return file;
  }
}
