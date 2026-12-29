import { BufferTarget, canEncodeVideo, CanvasSource, Mp4OutputFormat, Output, Quality } from 'mediabunny';
import { POSTER } from '@/utils/poster';

const FPS = 30;
const QUALITY = new Quality({ bitrate: 8_000_000 });

/** O Instagram só aceita MP4 em H.264, e nem todo navegador grava assim. */
export const canRecord = () => canEncodeVideo('avc', { ...POSTER, frameRate: FPS, quality: QUALITY }).catch(() => false);

/** Deixa a página respirar sem usar setTimeout, que quase para com a aba escondida. */
const breathe = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });

/** Grava quadro a quadro, no tempo do filme e não no do relógio: aparelho lento demora mais, mas não engasga. */
export async function record(canvas: HTMLCanvasElement, duration: number, draw: (t: number) => void, onProgress: (done: number) => void, signal: AbortSignal) {
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const source = new CanvasSource(canvas, { codec: 'avc', quality: QUALITY, keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: FPS });
  const frames = Math.round(duration * FPS);
  try {
    await output.start();
    for (let i = 0; i < frames; i++) {
      draw(i / FPS);
      await source.add(i / FPS, 1 / FPS);
      if (i % 5 === 0) onProgress(i / frames);
      await breathe();
      signal.throwIfAborted();
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
  return new Blob([target.buffer!], { type: 'video/mp4' });
}
