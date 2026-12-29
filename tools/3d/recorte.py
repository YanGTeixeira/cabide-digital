"""Tira o fundo das fotos e normaliza cada camisa para 1000 px de altura.
Uso: python3 recorte.py <lista.json> <pasta de trabalho>
lista.json: [{"id": ..., "front": caminho, "back": caminho ou null}]. Pula o que ja foi recortado.
Rode um processo por vez: o modelo chega a usar uns 6 GB de memoria."""
import json,os,sys,numpy as np,cv2,onnxruntime as o
from PIL import Image
lista,saida=sys.argv[1:3]; modelo=os.path.join(os.path.dirname(os.path.abspath(__file__)),'models','BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx')
J=[(s['id'],k,s[q]) for s in json.load(open(lista)) for k,q in(('f','front'),('b','back')) if s.get(q) and not os.path.exists(f"{saida}/{s['id']}/{k}-bire.png")]
if not J: sys.exit()
if not os.path.exists(modelo): sys.exit(f'Falta o modelo de recorte em {modelo} (veja o README).')
so=o.SessionOptions(); so.intra_op_num_threads=max(1,(os.cpu_count() or 4)//2); so.enable_cpu_mem_arena=False; so.enable_mem_pattern=False
# um recorte por vez na maquina inteira, mesmo com dois programas pedindo
import fcntl; trava=open(os.path.join(os.path.dirname(modelo),'.trava'),'w'); fcntl.flock(trava,fcntl.LOCK_EX)
bs=o.InferenceSession(modelo,sess_options=so,providers=['CPUExecutionProvider'])
for n,(i,k,foto) in enumerate(J,1):
    d=f'{saida}/{i}'; os.makedirs(d,exist_ok=True)
    im=Image.open(foto).convert('RGB'); x=np.asarray(im.resize((1024,1024),Image.LANCZOS)).astype('f4')/255; x=((x-[.485,.456,.406])/[.229,.224,.225]).transpose(2,0,1)[None].astype('f4')
    m=1/(1+np.exp(-bs.run(None,{bs.get_inputs()[0].name:x})[0][0,0])); m=np.asarray(Image.fromarray((m*255).astype('u1')).resize(im.size,Image.LANCZOS))
    c,l,st,_=cv2.connectedComponentsWithStats((m>128).astype('u1'))
    if c<2: sys.exit(f'Nenhuma camisa encontrada na foto {k} de {i}.')
    j=1+st[1:,4].argmax(); x0,y0,w,h=st[j][:4]; p=int(.04*h); X0,Y0,X1,Y1=max(0,x0-p),max(0,y0-p),min(im.width,x0+w+p),min(im.height,y0+h+p); s=1000/h; sz=(round((X1-X0)*s),round((Y1-Y0)*s))
    im.crop((X0,Y0,X1,Y1)).resize(sz,Image.LANCZOS).save(f'{d}/{k}.webp',quality=95); Image.fromarray(np.where(l==j,m,0).astype('u1')).crop((X0,Y0,X1,Y1)).resize(sz,Image.LANCZOS).save(f'{d}/{k}-bire.png'); print(f'recorte {n}/{len(J)}',flush=True)
