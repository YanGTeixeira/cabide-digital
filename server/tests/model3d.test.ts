import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const { ctx, user } = setup();
let tools: string;

/** Scripts de mentira: mesmo contrato dos de tools/3d, sem o recorte pesado. */
beforeAll(async () => {
  tools = await mkdtemp(path.join(tmpdir(), 'cabide-3d-'));
  process.env.MODEL3D = 'on';
  process.env.MODEL3D_TOOLS = tools;
  const script = (name: string, body: string) => writeFile(path.join(tools, name), `import json,os,sys\n${body}`);
  await script(
    'recorte.py',
    `s=json.load(open(sys.argv[1]))[0]; d=os.path.join(sys.argv[2],s['id'])
if os.path.exists(os.path.join(os.path.dirname(__file__),'quebra')): sys.exit('sem camisa na foto')
for k,q in (('f','front'),('b','back')):
    if s[q]: assert os.path.exists(s[q]); open(f'{d}/{k}-bire.png','a').write('x')`
  );
  await script('detalhe.py', `sys.exit('falha que nao pode impedir o modelo')`);
  await script(
    'pontos.py',
    `d=sys.argv[1]; os.makedirs(d+'/out',exist_ok=True); a=d+'/ajustes.json'; fix=json.load(open(a)) if os.path.exists(a) else {}
auto=[[i*10,5] for i in range(11)]
json.dump({k:dict(width=100,height=200,neck=fix.get(k,{}).get('neck',auto)) for k in 'fb' if os.path.exists(f'{d}/{k}-bire.png')},open(d+'/out/neck.json','w'))`
  );
  await script('bake2.py', `json.dump({},open(sys.argv[1]+'/out/shape.json','w'))`);
});
afterAll(async () => {
  delete process.env.MODEL3D;
  delete process.env.MODEL3D_TOOLS;
  await rm(tools, { recursive: true, force: true });
});

type Api = Awaited<ReturnType<typeof user>>;
async function settled(who: Api, id: string) {
  for (let i = 0; i < 200; i++) {
    const { shirt } = (await who.get(`/shirts/${id}`).expect(200)).body;
    if (!['queued', 'working'].includes(shirt.model3dStatus)) return shirt;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('o 3D não terminou');
}
const neck = [[1, 1], [2, 8], [3, 9], [4, 8], [5, 1]];

describe('3D automático', () => {
  it('é gerado sozinho ao cadastrar, mesmo sem as fotos de detalhe servirem', async () => {
    const ana = await user();
    const created = await ana.shirt();
    expect(['queued', 'working']).toContain(created.model3dStatus);
    expect(await settled(ana, created.id)).toMatchObject({ model3dStatus: 'ready', model3d: true, canAdjustNeck: true });
  });

  it('só a dona ajusta a gola, e o ajuste vale até a foto mudar', async () => {
    const [ana, bia] = [await user(), await user()];
    const { id } = await ana.shirt();
    const { model3dVersion } = await settled(ana, id);
    const url = `/shirts/${id}/model3d/neck`;
    await bia.get(url).expect(404);
    await bia.put(url).send({ f: neck }).expect(404);
    await bia.post(`/shirts/${id}/model3d`).expect(404);
    expect((await bia.get(`/shirts/${id}`)).body.shirt.canAdjustNeck).toBe(false);
    await ana.put(url).send({ f: [[1, 1]] }).expect(400);

    await ana.put(url).send({ f: neck }).expect(202);
    expect((await settled(ana, id)).model3dVersion).toBeGreaterThan(model3dVersion);
    expect((await ana.get(url).expect(200)).body.sides.f.neck).toEqual(neck);

    const back = await ana.image();
    await ana.put(`/shirts/${id}`).send({ back: back.url }).expect(200);
    await settled(ana, id);
    const both = (await ana.get(url)).body.sides;
    expect(both.f.neck).toEqual(neck); // a frente não mudou
    expect(both.b.neck).toHaveLength(11);

    const front = await ana.image();
    await ana.put(`/shirts/${id}`).send({ front: front.url }).expect(200);
    await settled(ana, id);
    expect((await ana.get(url)).body.sides.f.neck).toHaveLength(11);
  });

  it('mostra a falha, deixa tentar de novo e limpa tudo ao apagar', async () => {
    const ana = await user();
    await writeFile(path.join(tools, 'quebra'), '');
    const { id } = await ana.shirt();
    expect((await settled(ana, id)).model3dStatus).toBe('failed');
    await rm(path.join(tools, 'quebra'));
    await ana.post(`/shirts/${id}/model3d`).expect(202);
    expect((await settled(ana, id)).model3dStatus).toBe('ready');

    // apagar no meio da geração também não pode deixar sobras
    await ana.post(`/shirts/${id}/model3d`).expect(202);
    await ana.del(`/shirts/${id}`).expect(204);
    await new Promise((r) => setTimeout(r, 1500));
    expect(existsSync(path.join(ctx.uploads, '3d', id))).toBe(false);
    expect(existsSync(path.join(tools, 'trabalho', id))).toBe(false);
  });
});
