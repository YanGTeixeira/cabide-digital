const MAX = 2400; // o servidor guarda até 2000
const LIGHT = 1_500_000;

/**
 * Reduz a foto da câmera antes de enviar: no 4G, 12 MB viram menos de 1.
 * PNG e WebP seguem como estão, porque podem ter transparência. Se o navegador não abrir a foto, vai a original.
 */
export async function shrink(file: File): Promise<Blob> {
  if (/png|webp|gif/.test(file.type) || file.size < LIGHT) return file;
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    return small && small.size < file.size ? small : file;
  } catch {
    return file;
  }
}
