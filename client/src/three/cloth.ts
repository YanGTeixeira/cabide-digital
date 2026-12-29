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

export function clothMaterial(map: THREE.Texture | null, side: THREE.Side, weave: THREE.Texture, twist: Twist) {
  const material = new THREE.MeshPhysicalMaterial({ map, side, roughness: 0.86, normalMap: weave, normalScale: new THREE.Vector2(0.16, 0.16) });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTwist = twist;
    shader.vertexShader = hang(shader.vertexShader);
  };
  return material;
}

/**
 * Tecido do guarda-roupa: direito e avesso num material só, sem a trama (que de
 * longe não aparece). O avesso é a própria estampa das costas,
 * mais clara e desfocada, pra não se ler nome e número ao contrário.
 */
export function closetMaterial(map: THREE.Texture | null, lining: THREE.Texture | null, twist: Twist) {
  const material = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, shadowSide: THREE.FrontSide, roughness: 0.86 });
  const inner = { value: lining };
  const fade = { value: 0.3 };
  Object.assign(material.userData, { inner, fade });
  material.customProgramCacheKey = () => (map ? 'closet' : 'closet-plain');
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTwist = twist;
    shader.uniforms.uInner = inner;
    shader.uniforms.uFade = fade;
    shader.vertexShader = hang(shader.vertexShader);
    if (map)
      shader.fragmentShader = `uniform sampler2D uInner;\nuniform float uFade;\n${shader.fragmentShader}`.replace(
        '#include <map_fragment>',
        `vec4 sampled = gl_FrontFacing ? texture2D(map, vMapUv) : mix(texture2D(uInner, vMapUv, uFade * 16.0), vec4(1.0), uFade);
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
