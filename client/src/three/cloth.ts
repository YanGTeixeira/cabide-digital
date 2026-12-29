import * as THREE from 'three';

/** Trama fina do tecido, desenhada uma vez e repetida. */
export function weaveTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      const a = (x / size) * Math.PI * 8;
      const b = (y / size) * Math.PI * 8;
      image.data[k] = 128 + 60 * Math.cos(a) * Math.sin(b);
      image.data[k + 1] = 128 + 60 * Math.sin(a) * Math.cos(b);
      image.data[k + 2] = 235;
      image.data[k + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(70, 76);
  return texture;
}

/** Quanto a barra está atrasada em relação ao cabide, em radianos. */
export type Twist = { value: number };

/** O tecido se torce em relação ao cabide: quanto mais longe do ombro, mais atrasa. */
const hang = (vertexShader: string) =>
  `uniform float uTwist;\n${vertexShader}`.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
     float lag = uTwist * pow(max(0.0, -position.y) / 2.8, 1.4);
     transformed.xz = mat2(cos(lag), -sin(lag), sin(lag), cos(lag)) * transformed.xz;`
  );

/** Pedaço da estampa trocado por outro, onde a máscara é branca: esconde a assinatura enquanto ela é refeita. */
export interface Cover {
  uClean: { value: THREE.Texture | null };
  uMask: { value: THREE.Texture | null };
  uCoverRect: { value: THREE.Vector4 }; // canto e tamanho, em coordenadas da textura
  uCovering: { value: number };
}
export const createCover = (): Cover => ({ uClean: { value: null }, uMask: { value: null }, uCoverRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uCovering: { value: 0 } });

const COVER_UNIFORMS = 'uniform sampler2D uClean;\nuniform sampler2D uMask;\nuniform vec4 uCoverRect;\nuniform float uCovering;\n';
const COVER_UP = (color: string) => `
         vec2 at = (vMapUv - uCoverRect.xy) / uCoverRect.zw;
         vec3 clean = texture2D(uClean, at).rgb;
         float hide = texture2D(uMask, at).r * uCovering * step(0.0, min(min(at.x, at.y), min(1.0 - at.x, 1.0 - at.y)));
         ${color}.rgb = mix(${color}.rgb, clean, hide);`;

export function clothMaterial(map: THREE.Texture | null, side: THREE.Side, weave: THREE.Texture, twist: Twist, cover?: Cover) {
  const material = new THREE.MeshPhysicalMaterial({ map, side, roughness: 0.86, normalMap: weave, normalScale: new THREE.Vector2(0.16, 0.16) });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTwist = twist;
    shader.vertexShader = hang(shader.vertexShader);
    if (!cover) return;
    Object.assign(shader.uniforms, cover);
    shader.fragmentShader =
      `${COVER_UNIFORMS}${shader.fragmentShader}`.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         ${COVER_UP('diffuseColor')}`
      );
  };
  material.customProgramCacheKey = () => (cover ? 'cloth-cover' : 'cloth');
  return material;
}

/**
 * Tecido do guarda-roupa: direito e avesso num material só, sem a trama (que de
 * longe não aparece). O avesso é a própria estampa das costas,
 * mais clara e desfocada, pra não se ler nome e número ao contrário.
 */
export function closetMaterial(map: THREE.Texture | null, lining: THREE.Texture | null, twist: Twist, cover?: Cover) {
  const material = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, shadowSide: THREE.FrontSide, roughness: 0.86 });
  const inner = { value: lining };
  const fade = { value: 0.3 };
  Object.assign(material.userData, { inner, fade });
  material.customProgramCacheKey = () => (!map ? 'closet-plain' : cover ? 'closet-cover' : 'closet');
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTwist = twist;
    shader.uniforms.uInner = inner;
    shader.uniforms.uFade = fade;
    shader.vertexShader = hang(shader.vertexShader);
    if (map && cover) Object.assign(shader.uniforms, cover);
    if (map)
      shader.fragmentShader = `${cover ? COVER_UNIFORMS : ''}uniform sampler2D uInner;\nuniform float uFade;\n${shader.fragmentShader}`.replace(
        '#include <map_fragment>',
        `vec4 sampled = gl_FrontFacing ? texture2D(map, vMapUv) : mix(texture2D(uInner, vMapUv, uFade * 16.0), vec4(1.0), uFade);
         ${cover ? `if (gl_FrontFacing) { ${COVER_UP('sampled')} }` : ''}
         diffuseColor *= sampled;`
      );
  };
  return material;
}

/** Libera da placa de vídeo tudo o que está na cena. */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const material of [o.material].flat()) {
      material.map?.dispose();
      material.dispose();
    }
  });
}
