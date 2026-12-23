/** Shrinks a receipt photo before storing it (saves space and later upload bandwidth). Falls back to the original file. */
export async function compressImage(file: File, maxSide = 1280, quality = 0.7): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return (await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', quality))) ?? file;
  } catch { return file; }
}
