import { buildBack, buildFront, type ShirtShape } from './buildShirt';

/** Calcula o volume das camisas fora da página, pra ela não travar. */
export interface PanelRequest {
  id: number;
  shape: ShirtShape;
  light: boolean;
}
export interface PanelData {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  index: Uint16Array | Uint32Array;
}

addEventListener('message', ({ data: { id, shape, light } }: MessageEvent<PanelRequest>) => {
  const panels = [buildFront(shape, light), buildBack(shape, light)].map(
    (g) => ({ position: g.attributes.position.array, normal: g.attributes.normal.array, uv: g.attributes.uv.array, index: g.index!.array }) as PanelData
  );
  postMessage({ id, panels }, { transfer: panels.flatMap((p) => Object.values(p).map((a) => a.buffer)) });
});
