import { AppError } from '@core/errors/app-error';

const MAX_SIDE = 1200;

/**
 * Reduce la foto en el dispositivo y la convierte a JPEG (RF-507).
 * Al volver a dibujarla se pierden también sus metadatos, como el lugar donde se hizo.
 */
export async function reducePhoto(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => {
    throw new AppError('photo_invalid');
  });
  const ratio = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * ratio));
  canvas.height = Math.max(1, Math.round(image.height * ratio));
  const context = canvas.getContext('2d');
  if (!context) throw new AppError('photo_invalid');
  // JPEG no tiene transparencia: sin fondo saldría negra.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.82),
  );
  if (!blob) throw new AppError('photo_invalid');
  return blob;
}
