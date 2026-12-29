"""Acha sozinho os pontos da camisa (gola, ombros, mangas, axilas, barra) no recorte e monta o molde.
Uso: python3 pontos.py <pasta>...  Le <pasta>/ajustes.json, se houver, e grava <pasta>/pontos.json."""
import cv2,json,os,shutil,sys,numpy as np
el=lambda r:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1))
def biggest(b):
    n,l,st,_=cv2.connectedComponentsWithStats(b.astype('u1')); return (l==1+st[1:,4].argmax()).astype('u1')
def mask(d,k):
    m=cv2.imread(f'{d}/{k}-bire.png',0); b=(m>128).astype('u1'); g=biggest(cv2.erode(b,el(7))); g=biggest(cv2.dilate(g,el(9))&b); return m,g
def rows(g):
    ys=np.where(g.any(1))[0]; L=np.full(g.shape[0],-1); R=L.copy()
    for y in ys: xs=np.where(g[y])[0]; L[y],R[y]=xs[0],xs[-1]
    return ys[0],ys[-1],L,R
def manikin(im,g):
    """Pescoco de manequim: uma coluna estreita que sobe do meio dos ombros. Devolve a linha onde ele acaba, ou None."""
    t,b,L,R=rows(g); H=b-t; w=(R-L).astype(float); full=np.median(w[t+int(.3*H):t+int(.6*H)])
    a,z=t+int(.012*H),t+int(.045*H); base=np.median(w[a:a+5])
    if not(.1*full<base<.42*full) or w[z]>base*1.22: return None   # gola alarga logo; pescoco sobe reto
    j=np.where(w[a:t+int(.25*H)]>base*1.3)[0]; end=a+(j[0] if len(j) else 0)
    if g[a:z].sum(1).mean()<.93*w[a:z].mean() or end-t<.05*H: return None
    px=im[t+8:end-4][g[t+8:end-4]>0].astype(float); return end if np.median(px.max(1)-px.min(1))<45 and np.median(px.max(1))>95 else None   # manequim e branco/cinza

def contour(g):
    cs,_=cv2.findContours(g,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); c=max(cs,key=cv2.contourArea)[:,0].astype(float)
    return np.stack([np.convolve(np.r_[c[-4:,i],c[:,i],c[:4,i]],np.ones(9)/9,'valid') for i in(0,1)],1)
def far(p,a,b):
    """Distancia com sinal ate a reta a-b."""
    d=np.subtract(b,a); return ((p[:,0]-a[0])*d[1]-(p[:,1]-a[1])*d[0])/np.hypot(*d)
def side(c,g,t,H,cx,s,neckpt):
    """Marcos de um lado; s=-1 esquerda, 1 direita. Trabalha espelhado para que o lado seja sempre x>0."""
    p=np.c_[(c[:,0]-cx)*s,c[:,1]]; o=np.array([(neckpt[0]-cx)*s,neckpt[1]])
    j=p[:,0]>0; q=p[j]
    low=q[q[:,1]>t+.6*H]; hem=low[(low[:,1]*1.+low[:,0]*.9).argmax()]
    # canto de fora do punho: o ponto mais afastado, na parte de cima
    up=q[(q[:,1]>t+.12*H)&(q[:,1]<t+.56*H)]; co=up[(up[:,0]-.0*up[:,1]).argmax()]
    # caminho do punho ate a barra, por baixo da manga
    i,k=[int(np.hypot(*(p-v).T).argmin()) for v in(co,hem)]; N=len(p); f=[(i+a)%N for a in range((k-i)%N+1)]; r=[(i-a)%N for a in range((i-k)%N+1)]
    path=p[f if len(f)<len(r) else r]
    # onde a manga encontra o corpo: a reentrancia mais funda
    dist=-far(path,co,hem); dist=np.abs(dist) if dist[np.abs(dist).argmax()]>0 else np.abs(dist); notch=path[dist.argmax()]; m=int(dist.argmax())
    # canto de dentro do punho: quebra mais forte entre a ponta e a reentrancia
    seg=path[:m+1]; ci=notch
    if len(seg)>12: h=far(seg,co,notch); h=np.abs(h); ci=seg[h.argmax()] if h.max()>6 else notch
    sh=q[(q[:,1]<co[1])&(q[:,0]>=o[0]-2)&(q[:,1]<t+.45*H)]; h=np.abs(far(sh,o,co)); S=sh[h.argmax()]
    back=lambda v:(float(v[0]*s+cx),float(v[1])); return dict(N=o,S=S,Co=co,Ci=ci,notch=notch,H=hem),back
def find(d,k,gola=None):
    im=cv2.imread(f'{d}/{k}.webp'); m,g=mask(d,k); cut=manikin(im,g)
    if cut: g[:cut]=0; g=biggest(g)
    c=contour(g); t,b,L,R=rows(g); H=b-t; mid=slice(t+int(.45*H),t+int(.8*H)); cx=float(np.median((L[mid]+R[mid])/2)); full=float(np.median((R-L)[mid]))
    # primeira passada sem gola, so para achar os ombros; a gola fica no meio deles
    S0=[side(c,g,t,H,cx,q,(cx,t)) for q in(-1,1)]; S0=[bk(q['S']) for q,bk in S0]; nx=(S0[0][0]+S0[1][0])/2; sw=S0[1][0]-S0[0][0]; neck={}
    for s in(-1,1):
        z=c[(np.abs((c[:,0]-nx)*s-.215*sw)<.095*sw)&(c[:,1]<max(S0[0][1],S0[1][1]))]
        neck[s]=z[(z[:,1]+np.abs(np.abs(z[:,0]-nx)-.215*sw)*.3).argmin()] if len(z) else np.array([nx+s*.17*sw,t])
    if gola: neck={-1:np.array(gola[0],float),1:np.array(gola[-1],float)}
    out={}
    for s,n in((-1,'L'),(1,'R')):
        q,back=side(c,g,t,H,cx,s,neck[s]); out[n]={a:back(v) for a,v in q.items()}
    return dict(im=im,mask=m,g=g,c=c,cut=cut,cx=cx,nx=nx,sw=sw,full=full,t=int(t),H=int(H),P=out)
def decote(im,NL,NR):
    """Traca a borda do decote da frente: caminho simetrico de maior contraste em volta do centro da gola."""
    NL,NR=np.array(NL),np.array(NR); O=(NL+NR)/2; w=np.hypot(*(NR-NL))/2; ang=np.arctan2(*(NR-NL)[::-1]); lab=cv2.cvtColor(cv2.GaussianBlur(im,(0,0),2.5),cv2.COLOR_BGR2LAB).astype('f4')
    A=np.linspace(6,90,43)*np.pi/180; R=np.arange(.45*w,2.0*w,1.5); cost=np.zeros((len(A),len(R)))
    for s in(-1,1):
        th=ang+(A if s>0 else np.pi-A); X=(O[0]+np.cos(th)[:,None]*R).astype('f4'); Y=(O[1]+np.sin(th)[:,None]*R).astype('f4'); v=cv2.remap(lab,X,Y,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        e=np.zeros(v.shape[:2]); k=4; e[:,k:-k]=np.sqrt(((v[:,2*k:]-v[:,:-2*k])**2).sum(-1)); cost-=np.minimum(e,60)/60
    x=R/w; t=np.sin(A)[:,None]; exp=1/np.sqrt((np.cos(A)[:,None])**2+(t/1.25)**2); cost+=.55*np.abs(np.log(x/exp))*1.6+.12*x
    D=cost.copy(); B=np.zeros(D.shape,int)
    for i in range(1,len(A)):
        best=np.full(len(R),1e9)
        for q in range(-5,6):
            z=np.full(len(R),1e9); z[max(0,q):len(R)+min(0,q)]=D[i-1][max(0,-q):len(R)-max(0,q)]; z=z+.05*abs(q); m=z<best; best[m]=z[m]; B[i][m]=(np.arange(len(R))-q)[m]
        D[i]+=best
    j=int(D[-1].argmin()); r=np.zeros(len(A))
    for i in range(len(A)-1,-1,-1): r[i]=R[j]; j=B[i][j]
    r=np.convolve(np.r_[r[0],r,r[-1]],np.ones(3)/3,'valid'); f=lambda s:[tuple(O+r[i]*np.array([np.cos(ang+(A[i] if s>0 else np.pi-A[i])),np.sin(ang+(A[i] if s>0 else np.pi-A[i]))])) for i in range(0,len(A),6)]
    L=f(-1); Rr=f(1); return [tuple(NL)]+L+Rr[::-1][1:]+[tuple(NR)],w,r[-1]
def lado(r,n):
    """Marcos de um lado no formato do bake2."""
    q=r['P'][n]; c=r['c']; S,Co,Ci,nt,Hm=[np.array(q[k]) for k in('S','Co','Ci','notch','H')]
    if np.hypot(*(Co-Ci))<.45*np.hypot(*(Co-nt)): Ci=nt
    ay=min(nt[1],S[1]+.38*(Hm[1]-S[1])); A=np.array([nt[0]*.9+S[0]*.1,ay]); mid=(S+A)/2; s=-1 if n=='L' else 1
    seam=[S,(mid[0]-s*.012*r['sw'],mid[1]),A]
    i,k=[int(np.hypot(*(c-v).T).argmin()) for v in(nt,Hm)]; N=len(c); f=[(i+a)%N for a in range((k-i)%N+1)]; b=[(i-a)%N for a in range((i-k)%N+1)]; p=c[f if len(f)<len(b) else b]; lo=p[np.linspace(0,len(p)-1,9).astype(int)]
    side=[A]+([lo[0]] if nt[1]-ay>12 else [])+[v for v in lo[1:] if v[1]>nt[1]+8]
    out=dict(N=q['N'],S=S,seam=seam,H=Hm,side=side,**{'in':[A]+([nt] if ay+12<nt[1]<Ci[1]-12 else [])+[Ci]})
    w=np.hypot(*(Co-Ci)); vis=w>.13*r['sw'] and abs(Co[0]-S[0])>.1*r['sw']
    return out,dict(Co=Co,Ci=Ci),vis,w
def montar(d,fix={}):
    fix=fix or {}; cfg={}; M=[]; neckF=None; best={}
    for k in 'fb':
        if not os.path.exists(f'{d}/{k}-bire.png'): continue
        r=find(d,k,fix.get(k,{}).get('neck'))
        for n,v in fix.get(k,{}).items():
            if n in('L','R'): r['P'][n].update({a:tuple(p) for a,p in v.items()})
        G=fix.get(k,{}).get('neck')
        if G: r['P']['L']['N'],r['P']['R']['N']=tuple(G[0]),tuple(G[-1])
        cv2.imwrite(f'{d}/{k}-mask.png',np.where(r['g']>0,np.maximum(r['mask'],129),0).astype('u1')); P=r['P']; q={}; ss={}
        for n in 'LR':
            o,cu,vis,w=lado(r,n); q[n]=o; ss[n]=(cu,vis,w)
        W=max(ss['L'][2],ss['R'][2]); ok=[n for n in 'LR' if ss[n][1] and ss[n][2]>.62*W]; best[k]=W/r['sw'] if ok else 0
        if k=='b' and best['b']<.62*best.get('f',0): ok=[]          # manga escondida nas costas: usa a da frente
        if k=='f' and not ok: ok=[max('LR',key=lambda n:ss[n][2])]
        if 'mangas' in fix.get(k,{}): ok=list(fix[k]['mangas'])
        for n in ok: q[n].update(ss[n][0])
        NL,NR=P['L']['N'],P['R']['N']; c=r['c']; x=(NL[0]+NR[0])/2; top=c[np.abs(c[:,0]-x)<8]; yc=top[:,1].min(); bot=c[np.abs(c[:,0]-r['cx'])<4]; q['hem']=(r['cx'],bot[:,1].max())
        if k=='f':
            path,nw,dep=(fix['f']['neck'],None,None) if 'neck' in fix.get('f',{}) else decote(r['im'],NL,NR); q['neck']=path
        elif G: q['neck']=G
        else: yc=min(max(yc,(NL[1]+NR[1])/2),(NL[1]+NR[1])/2+.05*r['H']); q['neck']=[NL,(x*.5+NL[0]*.5,yc*.8+NL[1]*.2+2),(x,yc+3),(x*.5+NR[0]*.5,yc*.8+NR[1]*.2+2),NR]
        cfg[k]=q; un=553/((P['L']['H'][1]+P['R']['H'][1])/2-(NL[1]+NR[1])/2)
        for n in 'LR':
            p={a:np.array(v) for a,v in P[n].items()}; A=q[n]['side'][0]; cen=(NL[0]+NR[0])/2; base=(NL[1]+NR[1])/2
            m=dict(n=(NR[0]-NL[0])/2,sx=abs(p['S'][0]-cen),sy=p['S'][1]-base,ax=abs(A[0]-r['cx']),ay=A[1]-base,hx=abs(p['H'][0]-r['cx']))
            if n in ok: Co,Ci=[np.array(q[n][z]) for z in('Co','Ci')]; m.update(L=np.hypot(*(Co-p['S'])),th=np.degrees(np.arctan2(abs(Co[0]-p['S'][0]),Co[1]-p['S'][1])),cw=np.hypot(*(Co-Ci)))
            M.append({a:v*(1 if a=='th' else un) for a,v in m.items()})
        if k=='f': nn=np.array(q['neck'],float); nn=np.c_[(nn[:,0]-(NL[0]+NR[0])/2)*un,(nn[:,1]-(NL[1]+NR[1])/2)*un]; h=len(nn)//2; hf=[((abs(nn[i][0])+abs(nn[-1-i][0]))/2,(nn[i][1]+nn[-1-i][1])/2) for i in range(h)]+[(0,nn[h][1])]; neckF=[(max(0,a),max(0,b)) for a,b in hf]
    if 'completo' in fix:   # marcada inteira a mao (ex.: casaco); so a gola pode vir de outro ajuste
        full=fix['completo']
        for k in 'fb':
            G=fix.get(k,{}).get('neck')
            if G and k in full: full[k]['neck']=G; full[k]['L']['N'],full[k]['R']['N']=G[0],G[-1]
        return full
    v=lambda a:float(np.mean([m[a] for m in M if a in m])); g=lambda x,a,b:float(np.clip(x,a,b))
    n=g(neckF[0][0],42,66); sx=g(v('sx'),128,172); sy=g(v('sy'),18,46); ax=g(v('ax'),126,sx+8); ay=g(v('ay'),165,232); hx=g(v('hx'),130,178); L=g(v('L'),170,330); th=np.radians(g(v('th'),24,42)); cw=g(max(m.get('cw',0) for m in M),64,98)
    S=np.array([sx,sy]); Co=S+L*np.array([np.sin(th),np.cos(th)]); Ci=Co+cw*np.array([-np.cos(th),np.sin(th)]); Ci[0]=max(Ci[0],max(ax,hx)+9); A=np.array([ax,ay]); neckF[0]=(n,0); neckF=[neckF[0]]+[p for p in neckF[1:] if p[0]<n-1]; md=(S+A)/2
    cfg['molde']=dict(shoulder=[(n,0),(n*.48+sx*.52,sy*.36),S],seam=[S,(md[0]+4,md[1]),A],top=[S,(S+Co)/2+(4,-4),Co],cuff=[Co,(Co+Ci)/2+(3,4),Ci],under=[A,(A+Ci)/2+(-1,3),Ci],side=[A,((ax+hx)/2-2,(ay+550)/2),(hx,548)],hem=[(hx,548),(hx-8,558),(hx*.5,558),(0,556)],neckF=neckF,neckB=[(n,0),(n*.62,5),(0,8)])
    cfg['frame']=(int(max(262,Co[0]+14)),14,590)
    return cfg
class E(json.JSONEncoder):
    def default(s,o): return o.tolist() if isinstance(o,np.ndarray) else float(o)
def passo(p,n):
    """n pontos igualmente espacados num caminho."""
    p=np.array(p,float); d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; return np.stack([np.interp(np.linspace(0,d[-1],n),d,p[:,i]) for i in(0,1)],1)
def editor(d,cfg,fix):
    """Foto e pontos da gola que o site mostra para a pessoa ajustar."""
    o=f'{d}/out'; os.makedirs(o,exist_ok=True); N={}
    for k,n in(('f',11),('b',7)):
        if k not in cfg: continue
        im=cv2.imread(f'{d}/{k}.webp'); shutil.copy(f'{d}/{k}.webp',f'{o}/photo-{k}.webp')
        N[k]=dict(width=im.shape[1],height=im.shape[0],neck=np.array(fix.get(k,{}).get('neck') or passo(cfg[k]['neck'],n)).round(1).tolist())
    json.dump(N,open(f'{o}/neck.json','w'))
if __name__=='__main__':
    erro=0
    for d in sys.argv[1:]:
        d=d.rstrip('/'); fix=json.load(open(d+'/ajustes.json')) if os.path.exists(d+'/ajustes.json') else {}
        try: cfg=montar(d,fix); json.dump(cfg,open(f'{d}/pontos.json','w'),cls=E); editor(d,json.loads(json.dumps(cfg,cls=E)),fix); print('ok',d[-4:])
        except Exception as e: print('FALHA',d,repr(e)); erro=1
    sys.exit(erro)
