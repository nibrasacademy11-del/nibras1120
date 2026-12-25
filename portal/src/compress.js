// Customer documents and receipts (9 Dec 2026): photos are compressed in the browser before upload,
// so ID scans and receipts stay small and quick to open. PDFs and Word files go as they are.
// Website images and brochures are never compressed (see Website.jsx).
export async function compressForDocuments(file, { max = 2200, quality = 0.82 } = {}) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob || blob.size >= file.size) return file;
  const name = String(file.name || 'image').replace(/\.[a-z0-9]+$/i, '') + '.jpg';
  return new File([blob], name, { type: 'image/jpeg' });
}
