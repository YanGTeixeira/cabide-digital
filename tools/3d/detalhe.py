"""Usa as fotos complementares (closes) para dar definicao a frente e as costas.
Uso: python3 detalhe.py <pasta> <foto>...   Grava <pasta>/{f,b}-hd.webp com 3x a resolucao do recorte.
Cada foto e localizada na camisa por pontos em comum; so o detalhe fino e transferido, e so onde ela casa de verdade."""
import cv2,os,sys,json,numpy as np
Z=3; cv2.setNumThreads(3); G=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
def pontos(g,n): return cv2.SIFT_create(n,contrastThreshold=.015).detectAndCompute(cv2.createCLAHE(2.,(8,8)).apply(g),None)
def achar(ka,da,kb,db):
    """homografia foto->recorte, com validacao"""
    if da is None or db is None or len(ka)<20: return None
    rd=lambda d:np.sqrt(d/(d.sum(1,keepdims=True)+1e-7)); m=cv2.FlannBasedMatcher(dict(algorithm=1,trees=4),dict(checks=64)).knnMatch(rd(da),rd(db),2); m=[p[0] for p in m if len(p)==2 and p[0].distance<.78*p[1].distance]
    if len(m)<14: return None
    A=np.float32([ka[x.queryIdx].pt for x in m]); B=np.float32([kb[x.trainIdx].pt for x in m]); H,ok=cv2.findHomography(A,B,cv2.USAC_MAGSAC,4.,maxIters=8000,confidence=.999)
    if H is None: return None
    n=int(ok.sum()); c=A[ok[:,0]>0].mean(0) if n else A.mean(0); q=cv2.perspectiveTransform(np.float32([[c,c+[20,0],c+[0,20]]]),H)[0]; a,b=(q[1]-q[0])/20,(q[2]-q[0])/20; det=a[0]*b[1]-a[1]*b[0]; la,lb=np.hypot(*a),np.hypot(*b)
    if n<14 or n<.16*len(m) or det<=0 or not .5<la/max(lb,1e-6)<2 or abs(np.dot(a,b)/(la*lb))>.5: return None
    return H,n,1/np.sqrt(det)      # ganho: pixels da foto por pixel do recorte
def ncc(a,b,s):
    ma,mb=G(a,s),G(b,s); va,vb=G(a*a,s)-ma*ma,G(b*b,s)-mb*mb; return (G(a*b,s)-ma*mb)/np.sqrt(np.maximum(va,1)*np.maximum(vb,1)),va
def lado(d,k,F):
    im=cv2.imread(f'{d}/{k}.webp'); m=cv2.imread(f'{d}/{k}-bire.png',0)
    if im is None: return []
    g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY); kb,db=cv2.SIFT_create(12000,contrastThreshold=.015).detectAndCompute(cv2.createCLAHE(2.,(8,8)).apply(g),(m>128).astype('u1')*255); h,w=g.shape
    base=cv2.resize(im,(w*Z,h*Z),interpolation=cv2.INTER_LANCZOS4).astype('f4'); out=base.copy(); bg=cv2.cvtColor(base,cv2.COLOR_BGR2GRAY); mk=cv2.resize(m,(w*Z,h*Z))>128; L=[]
    for nome,p,ka,da in F:
        r=achar(ka,da,kb,db)
        if r and 1.15<r[2]<12: L.append((r[2],nome,p,r[0],r[1]))
    usados=[]
    for ganho,nome,p,H,n in sorted(L,key=lambda x:x[0]):      # do menor para o maior detalhe
        T=np.diag([Z,Z,1.])@H@np.array([[1,0,0],[0,1,0],[0,0,1.]]); s=min(1,Z/ganho); q=p
        if s<.7: q=cv2.resize(p,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); T=T@np.diag([p.shape[1]/q.shape[1],p.shape[0]/q.shape[0],1])
        W=cv2.warpPerspective(q,T,(w*Z,h*Z),flags=cv2.INTER_CUBIC).astype('f4'); v=cv2.erode(cv2.warpPerspective(np.full(q.shape[:2],255,'u1'),T,(w*Z,h*Z)),np.ones((9,9)),borderValue=0)>250; v&=mk
        if v.sum()<4000: continue
        y,x=np.where(v); y0,y1,x0,x1=y.min(),y.max()+1,x.min(),x.max()+1; R=(slice(y0,y1),slice(x0,x1)); W=W[R]; v=v[R]; B=base[R]; bl=bg[R]; W[~v]=B[~v]
        # alinhamento fino: o tecido se mexe entre uma foto e outra
        nrm=lambda a:np.clip(128+38*(a-G(a,24))/np.sqrt(G((a-G(a,24))**2,24)+30),0,255).astype('u1'); wl=cv2.cvtColor(W,cv2.COLOR_BGR2GRAY); f=2; sm=lambda a:cv2.resize(a,None,fx=1/f,fy=1/f,interpolation=cv2.INTER_AREA)
        fl=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(sm(nrm(G(bl,2))),sm(nrm(G(wl,2))),None); fl=G(cv2.resize(fl,(W.shape[1],W.shape[0]))*f,14); gx,gy=np.meshgrid(np.arange(W.shape[1],dtype='f4'),np.arange(W.shape[0],dtype='f4'))
        W=cv2.remap(W,gx+fl[...,0],gy+fl[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); wl=cv2.cvtColor(W,cv2.COLOR_BGR2GRAY)
        c,va=ncc(G(bl,2.5),G(wl,2.5),14); lim=np.clip((c-.78)/.14,0,1); a=cv2.erode(lim.astype('f4'),np.ones((9,9))); vv=cv2.distanceTransform(v.astype('u1'),cv2.DIST_L2,5); a=G(a*np.clip((np.hypot(*fl.transpose(2,0,1))<60),0,1),16)*np.clip(vv/60,0,1); a=a[...,None].astype('f4')
        # ganho de contraste local igualado; as cores e a luz continuam as da foto principal
        S=22.; lo=lambda t:G(t,S); wh=W-lo(W); bh=B-lo(B); vr=lambda t:G(((G(t,2.5)-lo(t))**2).mean(2),45)+4; e=np.sqrt(vr(B)/vr(W)).clip(.7,1.4)[...,None]; L0=lambda t:t@np.float32([.114,.587,.299]); novo=B+((lo(L0(B))+L0(wh*e))-L0(B))[...,None]; out[R]=out[R]*(1-a)+novo*a; usados.append((nome,n,round(ganho,2),round(float((a[...,0]>.5).sum()/mk.sum()),3)))
    if usados: cv2.imwrite(f'{d}/{k}-hd.webp',out.clip(0,255).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,95])
    elif os.path.exists(f'{d}/{k}-hd.webp'): os.remove(f'{d}/{k}-hd.webp')
    return usados
if __name__=='__main__':
    d=sys.argv[1].rstrip('/'); F=[]
    for p in sys.argv[2:]:
        im=cv2.imread(p)
        if im is None: continue
        ka,da=pontos(cv2.cvtColor(im,cv2.COLOR_BGR2GRAY),9000); F.append((os.path.basename(p)[:6],im,ka,da))
    for k in 'fb': print(d[-4:],k,lado(d,k,F),flush=True)
