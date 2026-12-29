"""Prepara as texturas e o molde de uma camisa. Uso: python3 bake2.py <pasta> (com f.webp, f-mask.png e, se houver, b.*)"""
import cv2,json,sys,time,os,numpy as np
from scipy.interpolate import RBFInterpolator,PchipInterpolator
from scipy.ndimage import distance_transform_edt
ID=sys.argv[1].rstrip('/').split('/')[-1]; D=sys.argv[1].rstrip('/')+'/'; OUT=D+'out'; os.makedirs(OUT,exist_ok=True); cfg=json.load(open(D+'pontos.json')) if os.path.exists(D+'pontos.json') else __import__('camisas').CAMISAS[ID]; K=4.8 if any(os.path.exists(D+k+'-hd.webp') for k in 'fb') else 3.6; HW,TOP,H=cfg['frame']
def curve(p,n=40):
    p=np.array(p,float); d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; return np.stack([PchipInterpolator(d,p[:,i])(np.linspace(0,d[-1],n)) for i in(0,1)],1)
C={k:curve(v) for k,v in cfg['molde'].items()}
flip=lambda p:p*[-1,1]
LUZ={}
def load(k):
    hd=cv2.imread(D+k+'-hd.webp')
    im=cv2.imread(D+k+'.webp').astype('f4'); m=cv2.imread(D+k+'-mask.png',0)>128; m=cv2.erode(m.astype('u1'),np.ones((5,5)))>0
    cs,_=cv2.findContours(m.astype('u1'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); c=max(cs,key=cv2.contourArea)[:,0].astype(float)
    c=np.stack([np.convolve(np.r_[c[-3:,i],c[:,i],c[:3,i]],np.ones(7)/7,'valid') for i in(0,1)],1)
    lum=im[m].mean(1); g=238/np.percentile(lum,98); w=im[m][lum>np.percentile(lum,96)].mean(0); T=g*(1+.35*(w.mean()/w-1))
    if (w.max()-w.min())/w.max()>.2: T=LUZ.get('f',np.full(3,min(g,1.2)))   # sem branco na foto: nao da pra acertar a cor por ela, segue a frente
    LUZ[k]=T; im=im*T
    i=distance_transform_edt(~m,return_distances=False,return_indices=True); im=im[i[0],i[1]]
    if hd is not None:   # versao com o detalhe das fotos de perto
        z=hd.shape[1]/im.shape[1]; a=cv2.resize(m.astype('f4'),hd.shape[1::-1])[...,None]; f=cv2.resize(im,hd.shape[1::-1],interpolation=cv2.INTER_LINEAR); u=np.clip(hd*T,0,255)*a+f*(1-a)
        return cv2.resize(u.astype('f4'),(im.shape[1]*4,im.shape[0]*4),interpolation=cv2.INTER_CUBIC),c
    # (sem halo) # estende a cor pra fora do contorno: sem halo
    im=np.clip(im,0,255); up=cv2.resize(im,None,fx=4,fy=4,interpolation=cv2.INTER_LANCZOS4); up=np.clip(up+.7*(up-cv2.GaussianBlur(up,(0,0),3.2)),0,255)
    return up,c
def along(c,a,b,n):
    i,j=[int(np.hypot(*(c-p).T).argmin()) for p in(np.array(a),np.array(b))]; N=len(c)
    f=[(i+t)%N for t in range((j-i)%N+1)]; r=[(i-t)%N for t in range((i-j)%N+1)]; p=c[f if len(f)<len(r) else r]
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; return np.stack([np.interp(np.linspace(0,d[-1],n),d,p[:,q]) for q in(0,1)],1)
def smp(name,n,s): p=C[name][np.linspace(0,39,n).round().astype(int)]; return p if s>0 else flip(p)
gx,gy=np.meshgrid(np.arange(int(2*HW*K))/K-HW,np.arange(int(H*K))/K-TOP)
def warp(up,src,dst):
    p=np.concatenate(src); q=np.concatenate(dst); _,u=np.unique(q.round(1),axis=0,return_index=True)
    s=8; f=RBFInterpolator(q[u],p[u],kernel='thin_plate_spline',smoothing=1.); w=f(np.c_[gx[::s,::s].ravel(),gy[::s,::s].ravel()]).reshape(*gx[::s,::s].shape,2)
    w=cv2.resize(w.astype('f4'),(w.shape[1]*s,w.shape[0]*s),interpolation=cv2.INTER_CUBIC)[:gx.shape[0],:gx.shape[1]]
    # corrige o deslocamento de meio passo do resize
    w=cv2.warpAffine(w,np.float32([[1,0,-(s-1)/2],[0,1,-(s-1)/2]]),(w.shape[1],w.shape[0]),borderMode=cv2.BORDER_REPLICATE)
    return cv2.remap(up,w[...,0]*4+1.5,w[...,1]*4+1.5,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
def poly(names,sides=(1,)):
    m=np.zeros(gx.shape,'u1')
    for s in sides:
        p=np.concatenate([C[n][::(1 if o>0 else -1)] for n,o in names]); p=p if s>0 else flip(p); cv2.fillPoly(m,[((p+[HW,TOP])*K).round().astype('i4')],1)
    return m
SLEEVE=[('top',1),('cuff',1),('under',-1),('seam',-1)]
MANGAS={}
def piece(P,c,up,neck,frente=None):
    """P: marcos na foto; chave L = esquerda da foto"""
    src,dst=[],[]
    for k,s in(('L',-1),('R',1)):
        q=P[k]
        for name,pts in(('shoulder',along(c,q['N'],q['S'],10)),('seam',curve(q['seam'],10)),('side',curve(q['side'],24) if 'side' in q else np.r_[curve(q['in'],8),along(c,q['in'][-1],q['H'],16)]),('hem',curve(q['hemc'],20) if 'hemc' in q else along(c,q['H'],P['hem'],20))):
            if name=='side':
                L=np.r_[0,np.cumsum(np.hypot(*np.diff(pts,axis=0).T))]/1; t=L/L[-1]; cc=C['side']; dst0=np.stack([np.interp(t,np.linspace(0,1,40),cc[:,i]) for i in(0,1)],1); d=dst0 if s>0 else flip(dst0)
            else: d=smp(name,len(pts),s)
            src.append(pts); dst.append(d)
    n=curve(P['neck'],21); half=C[neck][np.linspace(0,39,11).round().astype(int)]; src.append(n); dst.append(np.r_[flip(half),half[::-1][1:]])
    out=warp(up,src,dst); sl={}
    for k,s in(('L',-1),('R',1)):
        q=P[k]
        if 'Co' not in q: continue
        sl[k]=warp(up,[curve(q['seam'],10),along(c,q['S'],q['Co'],18),curve(q['cuffc'],12) if 'cuffc' in q else along(c,q['Co'],q['Ci'],12),curve(q['in'],10)],[smp('seam',10,s),smp('top',18,s),smp('cuff',12,s),smp('under',10,s)])
    if not sl: sl={'L':frente['R'][:,::-1],'R':frente['L'][:,::-1]}
    if 'R' not in sl: sl['R']=sl['L'][:,::-1]
    if 'L' not in sl: sl['L']=sl['R'][:,::-1]
    for k,s in(('L',-1),('R',1)):
        m=poly(SLEEVE,(s,)); m=cv2.dilate(m,np.ones((25,25)))*(1-poly([('shoulder',1),('seam',1),('side',1),('hem',1)],(s,))) ; m[:, (gx[0]*s)<100]=0
        a=cv2.GaussianBlur(m.astype('f4'),(0,0),1.5)[...,None]; out=out*(1-a)+sl[k]*a
    MANGAS[neck]=sl; return out
def garment(neck):
    q=np.concatenate([C['shoulder'],C['seam'],C['side'],C['hem']]); r=np.concatenate([q,flip(q)[::-1]]); n=C[neck]; r=np.concatenate([r,flip(n),n[::-1]]); mm=np.zeros(gx.shape,'u1'); cv2.fillPoly(mm,[((r+[HW,TOP])*K).round().astype('i4')],1); return mm|poly(SLEEVE,(1,-1))
def edges(t,neck):
    """Refaz a faixa junto das costuras com a cor logo de dentro: some com restos de parede e riscos."""
    t=t.clip(0,255).astype('f4'); full=garment(neck); r=int(4.5*K); core=cv2.erode(full,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)))
    # gola, punho e barra sao acabamentos reais: ficam como na foto
    keep=np.zeros_like(full)
    for nm in(neck,'cuff','hem'):
        for f in(lambda p:p,flip): cv2.polylines(keep,[((f(C[nm])+[HW,TOP])*K).round().astype('i4')],False,1,int(20*K))
    core|=(full&keep); i=distance_transform_edt(core==0,return_distances=False,return_indices=True); e=t[i[0],i[1]]; e=cv2.GaussianBlur(e,(0,0),sigmaX=2,sigmaY=5*K)
    w=cv2.GaussianBlur((core==0).astype('f4'),(0,0),4)[...,None]; return t*(1-w)+e*w

F=cfg['f']; uf,cf=load('f'); raw=piece(F,cf,uf,'neckF'); front=edges(raw,'neckF')
BODY=[('shoulder',1),('seam',1),('side',1),('hem',1)]
nb=np.interp(abs(gx),C['neckB'][::-1,0],C['neckB'][::-1,1]); d=gy-nb; wh=np.percentile(front.reshape(-1,3),95,axis=0)
hf=cfg.get('liso',(300,450))
if 'b' in cfg: ub,cb=load('b'); back=edges(piece(cfg['b'],cb,ub,'neckB',MANGAS['neckF'])[:,::-1],'neckB')
else:
    # sem foto das costas: so o tecido da propria camisa, sem inventar numero nem patrocinio
    r=(gy[:,0]>hf[0])&(gy[:,0]<hf[1]); px=front[r][:,abs(gx[0])<140].reshape(-1,3).astype('f4'); lum=px.mean(1)
    claro=np.percentile(px[lum>np.percentile(lum,60)],70,axis=0)
    if cfg.get('listras'):
        escuro=np.median(px[lum<np.percentile(lum,40)],0); col=np.median(front[r],0).mean(1); half=col[:len(col)//2][::-1]; w=(half>(claro.mean()+escuro.mean())/2).astype('f4'); w=np.r_[w[::-1],w][:len(col)]
        w=np.r_[w,np.repeat(w[-1:],len(col)-len(w))]; w=cv2.GaussianBlur(w[None],(0,0),1.2)[0][:,None]; col=claro*w+escuro*(1-w)
    else:
        claro=np.median(px,0)*1.06; col=np.repeat(claro[None],gx.shape[1],0)
    rng=np.random.default_rng(1); n=cv2.GaussianBlur(rng.normal(0,1,gx.shape).astype('f4'),(0,0),1.2)*9; back=np.repeat(col[None],gx.shape[0],0)+n[...,None]
    sl=(poly(SLEEVE,(1,-1))&(1-poly(BODY,(1,-1)))); sl=cv2.dilate(sl,np.ones((9,9)))*(abs(gx)>C['seam'][:,0].min()-2); a=cv2.GaussianBlur(sl.astype('f4'),(0,0),2)[...,None]; art=front[:,::-1].copy()
    if 'manga_lisa' in cfg:
        t=np.clip((gy-(cfg['manga_lisa']-.18*(abs(gx)-150)))/4,0,1)[...,None]; pl=claro; art=art*t+(pl+n[...,None])*(1-t)
    back=back*(1-a)+art*a; w=np.clip((20-d)/1.5,0,1)[...,None]*(abs(gx)<66)[...,None]; back=back*(1-w)+wh*.97*w
if 'b' in cfg: bz=(d>2)&(d<11)&(abs(gx)<C['neckB'][0,0]*.8); wh=np.median(back[bz],0)
fade=lambda t:cv2.GaussianBlur(t.astype('f4'),(0,0),5)*.5+255*.4
P=np.concatenate([flip(C['neckF']),C['neckF'][::-1]]); m=np.zeros(gx.shape,'u1'); cv2.fillPoly(m,[((P+[HW,TOP])*K).round().astype('i4')],1); m=cv2.erode(m,np.ones((25,25))); dep=C['neckF'][:,1].max()
mm=(m>0)&(gy>dep*.3)&(gy<dep*.75)&(raw.min(2)>70); plain=np.array(cfg['avesso'],float) if 'avesso' in cfg else np.median(raw[mm],0); print(ID,'avesso',plain.round())
wt=(1-np.clip((gy-dep)/80,0,1))[...,None]; inner=fade(back)*(1-wt)+plain*wt; band=(np.clip((15-d)/1.2,0,1)*(abs(gx)<C['neckF'][0,0]+15))[...,None]; inner=inner*(1-band)+wh*(.93-.05*(d/15).clip(0,1)[...,None])*band
for n,t,w in(('front',front,1),('back',back,1),('inner',inner,.5),('lining',fade(front),.35),('front_s',front,.3),('back_s',back,.3)):
    t=t.clip(0,255).astype('u1'); t=t if w==1 else cv2.resize(t,None,fx=w,fy=w,interpolation=cv2.INTER_AREA); cv2.imwrite(f'{OUT}/{n}.webp',t,[cv2.IMWRITE_WEBP_QUALITY,90])
json.dump(dict(version=int(time.time()),frame=[HW,TOP,H],backPhoto='b' in cfg,curves={k:v.round(2).tolist() for k,v in C.items()}),open(OUT+'/shape.json','w'))
show=lambda t,neck:cv2.resize(np.where(garment(neck)[...,None]>0,t,(205,190,205)).clip(0,255).astype('u1'),None,fx=.36,fy=.36,interpolation=cv2.INTER_AREA)
cv2.imwrite(D+'bake.png',np.hstack([show(front,'neckF'),show(back[:,::-1],'neckB')]))
