import json,sys,os,struct,glob
import numpy as np
from PIL import Image, ImageFilter
R=sys.argv[1]; OUT=sys.argv[2]; os.makedirs(OUT,exist_ok=True)
D=R+'/public/data/'
base=json.load(open(D+'models/human_full_size.json'))
V0=np.array(base['vertices'],float).reshape(-1,3); NV=len(V0)
TN=sorted(json.load(open(R+'/src/json/targets/target-list.json'))['targets'])
TB=np.memmap(D+'targets/targets.bin',dtype='<i2',mode='r').reshape(len(TN),-1)
def tgt(n): return np.array(TB[TN.index('data/targets/'+n+'.target')],float).reshape(-1,3)*1e-3
def quads(f,mat=None):
    f=np.array(f).reshape(-1,10)
    if mat is not None: f=f[f[:,5]==mat]
    return f[:,1:5],f[:,6:10]
bf,buv=quads(base['faces'],0); UV0=np.array(base['uvs'][0]).reshape(-1,2)
bones=base['bones']; bn=[b['name'].replace('____head','') for b in bones]; par=[b['parent'] for b in bones]
JO=['hips','spine','chest','neck','head','jaw','lidL','lidR','shL','armL','foreL','handL','fgL','ftL','thL','shR','armR','foreR','handR','fgR','ftR','thR','legL','shinL','footL','legR','shinR','footR']
JP=[-1,0,1,2,3,4,4,4,2,8,9,10,11,12,11,2,15,16,17,18,19,18,0,22,23,0,25,26]
JH=['root','spine04','spine02','neck01','head','jaw','orbicularis03.L','orbicularis03.R']+sum([[a+s for a in ('clavicle','upperarm01','lowerarm01','wrist','finger3-1','finger3-2','finger1-2')] for s in ('.L','.R')],[])+sum([[a+s for a in ('upperleg01','lowerleg01','foot')] for s in ('.L','.R')],[])
def cls(n):
    s=n[-1] if n.endswith(('.L','.R')) else ''; m=n.split('.')[0]
    if m=='root' or m=='pelvis' or m=='spine05': return 'hips'
    if m in('spine04','spine03'): return 'spine'
    if m in('spine02','spine01','breast'): return 'chest'
    if m.startswith('neck'): return 'neck'
    if m=='jaw' or m.startswith('tongue'): return 'jaw'
    if m=='head': return 'head'
    if m=='orbicularis03': return 'lid'+s
    if m in('clavicle','shoulder01'): return 'sh'+s
    if m.startswith('upperarm'): return 'arm'+s
    if m.startswith('lowerarm'): return 'fore'+s
    if m=='wrist' or m.startswith('metacarpal'): return 'hand'+s
    if m.startswith('finger1'): return 'th'+s if m!='finger1-1' else 'hand'+s
    if m.startswith('finger'): return ('fg' if m.endswith('-1') else 'ft')+s
    if m.startswith('upperleg'): return 'leg'+s
    if m.startswith('lowerleg'): return 'shin'+s
    if m=='foot' or m.startswith('toe'): return 'foot'+s
def mapb(i):
    while i>=0:
        c=cls(bn[i])
        if c: return JO.index(c)
        i=par[i]
    return 0
MB=np.array([mapb(i) for i in range(len(bn))])
W0=np.zeros((NV,len(JO))); si=np.array(base['skinIndices']).reshape(-1,4); sw=np.array(base['skinWeights'],float).reshape(-1,4)
for k in range(4): np.add.at(W0,(np.arange(NV),MB[si[:,k]]),sw[:,k])
s=W0.sum(1); W0[s<1e-6,0]=1; W0/=W0.sum(1,keepdims=True)
JI=base['metadata']['joint_pos_idxs']
def vnorm(V,F):
    a=V[F[:,2]]-V[F[:,0]]; b=V[F[:,3]]-V[F[:,1]]; n=np.cross(a,b); N=np.zeros_like(V)
    for k in range(4): np.add.at(N,F[:,k],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
def smooth(V,F,it,lam=.5,fix=None):
    E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,3]],F[:,[3,0]]]),axis=1),axis=0); V=V.copy()
    c=np.zeros(len(V)); np.add.at(c,E[:,0],1); np.add.at(c,E[:,1],1)
    for _ in range(it):
        A=np.zeros_like(V); np.add.at(A,E[:,0],V[E[:,1]]); np.add.at(A,E[:,1],V[E[:,0]]); m=c>0
        if fix is not None: m&=~fix
        V[m]+=lam*(A[m]/c[m][:,None]-V[m])
    return V
def boundary(F):
    d={}
    for q in F:
        for k in range(4): d[(q[k],q[(k+1)%4])]=1
    nx={a:b for (a,b) in d if (b,a) not in d}; L=[]
    while nx:
        a=next(iter(nx)); l=[a]; b=nx.pop(a)
        while b!=a and b in nx: l.append(b); b=nx.pop(b)
        L.append(l)
    return L
class Mesh:
    def __init__(s,V,F,W): s.V=V;s.F=F;s.W=W
    def ring(s,loop,P):
        n=len(s.V); s.V=np.vstack([s.V,P]); s.W=np.vstack([s.W,s.W[loop]]); m=len(loop)
        new=np.arange(n,n+m); q=[[loop[(i+1)%m],loop[i],new[i],new[(i+1)%m]] for i in range(m)]
        s.F=np.vstack([s.F,np.array(q)]); return list(new)
def compact(V,F,W):
    u,inv=np.unique(F,return_inverse=True); return V[u],inv.reshape(-1,4),W[u]
def proxy(path,V):
    j=json.load(open(path)); m=j['metadata']; r=np.array(m['ref_vIdxs']); w=np.array(m['weights'],float); o=np.array(m['offsets'],float)
    P=(V[r]*w[:,:,None]).sum(1)+o; PW=(W0[r]*w[:,:,None]).sum(1); PW=np.maximum(PW,0); PW/=PW.sum(1,keepdims=True)
    f,u=quads(j['faces']); return P,f,PW,np.array(j['uvs'][0]).reshape(-1,2),u,np.array(m['deleteVerts'])>0
def pack(V,F,W,uv,uf,N=None):
    if N is None: N=vnorm(V,F)
    key=np.stack([F.ravel(),uf.ravel()],1); u,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.reshape(-1,4)
    P=V[u[:,0]];n=N[u[:,0]];w=W[u[:,0]];t=uv[u[:,1]]
    o=np.argsort(-w,axis=1)[:,:4]; ww=np.take_along_axis(w,o,1); ww/=ww.sum(1,keepdims=True); wi=np.round(ww*255).astype(int); wi[:,0]+=255-wi.sum(1)
    tri=np.concatenate([inv[:,[0,1,2]],inv[:,[0,2,3]]]); 
    a=P[tri]; ar=np.linalg.norm(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]),axis=1); tri=tri[ar>1e-9]
    return dict(p=P,n=n,uv=t,si=o,sw=wi,i=tri)
def write(name,parts,J,meta):
    h=dict(meta,j=[dict(n=JO[i],p=JP[i],x=[round(float(c),4) for c in J[i]]) for i in range(len(JO))],parts=[]); B=b''
    for k,flag,mt,g in parts:
        nv=len(g['p']); e=dict(k=k,f=flag,m=mt,nv=nv,ni=int(g['i'].size),o=len(B))
        assert nv<65536
        for arr,t in((np.round(g['p']*10000),'<i2'),(np.round(np.clip(g['uv'],-1,2.99)*10922),'<i2'),(g['i'],'<u2'),(np.round(g['n']*127),'i1'),(g['si'],'u1'),(g['sw'],'u1')):
            b=arr.astype(t).tobytes(); B+=b+b'\0'*(-len(b)%4)
        h['parts'].append(e)
    H=json.dumps(h,separators=(',',':')).encode(); H+=b' '*(-len(H)%4)
    open(f'{OUT}/{name}.bin','wb').write(struct.pack('<I',len(H))+H+B); print(name,len(H)+len(B),'v',sum(len(p[3]['p']) for p in parts),'t',sum(len(p[3]['i']) for p in parts),[(p[0],len(p[3]['i'])) for p in parts])
def jacketUV(V,F,W,J):
    ji=JO.index; aL=W[:,[ji('armL'),ji('foreL'),ji('handL'),ji('fgL'),ji('ftL'),ji('thL')]].sum(1); aR=W[:,[ji('armR'),ji('foreR'),ji('handR'),ji('fgR'),ji('ftR'),ji('thR')]].sum(1)
    fa=np.where(aL[F].mean(1)>.5,1,np.where(aR[F].mean(1)>.5,2,0)); uv=np.zeros((len(F),4,2)); P=V[F]
    c=V[:,[0,2]].mean(0); zc=J[ji('spine')][2]
    a=np.arctan2(P[...,0],P[...,2]-zc)/(2*np.pi)+.5; v=(P[...,1]-.75)/.85*.6; uv[...,0]=a; uv[...,1]=v
    for t,s in((1,'L'),(2,'R')):
        A=J[ji('arm'+s)];B=J[ji('fore'+s)];C=J[ji('hand'+s)]; d=(C-A);L=np.linalg.norm(d);d/=L; e=np.cross(d,[0,0,1.]);e/=np.linalg.norm(e);g=np.cross(d,e); Q=P-A; h=Q@d; m=fa==t
        uv[m,:,0]=(np.arctan2(Q@e,Q@g)/(2*np.pi)+.5)[m]; uv[m,:,1]=(.64+h/.85*.6*.99)[m]
    u=uv[...,0]; k=(u.max(1)-u.min(1))>.5; uu=u[k]; uu[uu<.5]+=1; u[k]=uu; uv[...,0]=u
    return uv.reshape(-1,2),np.arange(len(F)*4).reshape(-1,4)
def make(name,sex,age,mix,suit,shoes,hair,seed,extra=(),winter=True,muscle='averagemuscle',weight='averageweight',tag=''):
    V=V0.copy(); 
    for r,w in mix.items(): V+=w*tgt(f'macrodetails/{r}-{sex}-{age}')
    V+=tgt(f'macrodetails/universal-{sex}-{age}-{muscle}-{weight}')
    V+=.55*tgt(f'macrodetails/proportions/{sex}-{age}-{muscle}-{weight}-idealproportions')
    for n,w in extra: V+=w*tgt(n)
    rng=np.random.RandomState(seed); fc=[n[13:-7] for n in TN if n.startswith(('data/targets/nose/','data/targets/chin/','data/targets/mouth/','data/targets/cheek/','data/targets/head/','data/targets/eyes/r','data/targets/forehead/')) and 'age' not in n and 'asym' not in n and '/l-' not in n and '/r-' not in n]
    for n in rng.choice(fc,9,replace=False): V+=rng.uniform(.1,.35)*tgt(n)
    V*=.1; feet=V[np.unique(bf),1].min(); V[:,1]-=feet+(-.012 if shoes else 0)
    J=np.array([V[JI[h+'____head']].mean(0) for h in JH]); ji=JO.index
    parts=[]; SP,SF,SW,SU,SUF,Sdel=proxy(glob.glob(D+f'proxies/clothes/{suit}/{suit}.json')[0],V/.1) ; SP*=.1
    HP,HF,HW,HU,HUF,Hdel=proxy(D+f'proxies/clothes/{shoes}/{shoes}.json',V/.1); HP*=.1; de=Sdel|Hdel
    BN=vnorm(V,bf); W=W0
    arm=W[:,[ji(x+s) for s in 'LR' for x in('arm','fore')]].sum(1); hand=W[:,[ji(x+s) for s in 'LR' for x in('hand','fg','ft','th')]].sum(1); leg=W[:,[ji(x+s) for s in 'LR' for x in('leg','shin','foot')]].sum(1); hd=W[:,[ji(x) for x in('neck','head','jaw','lidL','lidR')]].sum(1)
    vis=~de[bf].all(1); fh=hd[bf].mean(1)>.35; low=V[bf][:,:,1].mean(1)<J[ji('neck')][1]-.0
    f1=vis&fh; f2=vis&~fh
    parts.append(('body','b','skin',pack(V,bf[f1],W,UV0,buv[f1],BN)))
    if f2.any(): parts.append(('limbs','s' if winter else 'b','skin',pack(V,bf[f2],W,UV0,buv[f2],BN)))
    waist=J[ji('hips')][1]+.03; SN=vnorm(SP,SF); legs=SW[:,[ji(x+s) for s in 'LR' for x in('leg','shin','foot')]].sum(1); sy=SP[SF][:,:,1].mean(1)
    # futbolka/ko'ylak va shimni ajratish (bog'langan bo'laklar)
    lab=np.arange(len(SP)); ch=True
    while ch:
        o=lab.copy(); m=lab[SF].min(1)
        for k in range(4): np.minimum.at(lab,SF[:,k],m)
        ch=(o!=lab).any()
    top=np.zeros(len(SF),bool)
    for l in np.unique(lab):
        q=lab[SF[:,0]]==l; ys=SP[SF[q]][:,:,1]
        if ys.min()>J[ji('shinL')][1]+.1: top|=q
    if not top.any(): top=sy>waist
    parts.append(('top','s' if winter else 'b','suit',pack(SP,SF[top],SW,SU,SUF[top],SN)))
    if (~top).any():
        lo=winter&(sy<J[ji('footL')][1]+.20)
        parts.append(('pants','b','suit',pack(SP,SF[~top&~lo],SW,SU,SUF[~top&~lo],SN)))
        if winter: parts.append(('pantslow','s','suit',pack(SP,SF[~top&lo],SW,SU,SUF[~top&lo],SN)))
    parts.append(('shoes','b','shoes',pack(HP,HF,HW,HU,HUF)))
    P,F,PW,U,UF,_=proxy(D+'proxies/eyes/Low-Poly/Low-Poly.json',V/.1); parts.append(('eyes','b','eye',pack(P*.1,F,PW,U,UF)))
    for nm,pth in(('brow','eyebrows/eyebrow00%d/eyebrow00%d'%((seed%6+1,)*2)),('lash','eyelashes/eyelashes02/eyelashes02')):
        P,F,PW,U,UF,_=proxy(D+'proxies/'+pth+'.json',V/.1); parts.append((nm,'b',nm,pack(P*.1,F,PW,U,UF)))
    eye=V[JI['eye.L____head']].mean(0); HC=J[ji('head')]
    def hatline(p): return p[...,1]-(eye[1]+.058+np.clip((eye[2]-p[...,2])/.17,-.3,1)*-.085)
    P,F,PW,U,UF,_=proxy(D+f'proxies/hair/{hair}/{hair}.json',V/.1); P*=.1; HNr=vnorm(P,F); t=hatline(P[F].mean(1))>-.012
    # soch normallarini boshdan tashqariga
    c=HC+np.array([0,.09,.02]); q=P-c; q/=np.linalg.norm(q,axis=1,keepdims=True); HNr=HNr*.35+q*.65; HNr/=np.linalg.norm(HNr,axis=1,keepdims=True)
    parts.append(('hair','s' if winter else 'b','hair',pack(P,F[t],PW,U,UF[t],HNr)))
    if (~t).any(): parts.append(('hairlow','b','hair',pack(P,F[~t],PW,U,UF[~t],HNr)))
    if winter:
        # kurtka
        y=V[:,1]; sel=(y>J[ji('hips')][1]-.10)&(hd<.45)&(hand<.35)&(y<J[ji('neck')][1]+.05); ff=bf[sel[bf].all(1)]
        leg2=(V[:,1]<J[ji('hips')][1]-.02)&(np.abs(V[:,0])<.02)
        jv,jf,jw=compact(V,ff,W); jv=smooth(jv,jf,14,.5); n=vnorm(jv,jf); ar=jw[:,[ji(x+s) for s in 'LR' for x in('arm','fore')]].sum(1); off=.043-.012*ar
        # etakni kengaytirish
        jv=jv+n*off[:,None]; jv=smooth(jv,jf,3,.5); hem=np.clip((J[ji('hips')][1]+.05-jv[:,1])/.15,0,1)*(1-ar)
        M=Mesh(jv,jf,jw); zc=J[0][2]
        for l in boundary(jf):
            Q=M.V[l]; cc=Q.mean(0)
            if len(l)<8: continue
            if abs(cc[0])<.05 and cc[1]<J[ji('spine')][1]: # etak
                yh=np.percentile(Q[:,1],15); M.V[l,1]=Q[:,1]*.25+yh*.75; Q=M.V[l]; a=Q.copy(); a[:,1]-=.05; a[:,[0,2]]=cc[[0,2]]+(a[:,[0,2]]-cc[[0,2]])*1.03; r=M.ring(l,a); b=a.copy(); b[:,1]-=.012; b[:,[0,2]]=cc[[0,2]]+(b[:,[0,2]]-cc[[0,2]])*.95; r=M.ring(r,b); d=b.copy(); d[:,1]+=.03; d[:,[0,2]]=cc[[0,2]]+(d[:,[0,2]]-cc[[0,2]])*.8; M.ring(r,d)
                # etak oyoq bilan emas, son bilan yuradi
            elif abs(cc[0])<.05: # yoqa
                up=np.array([0,1.,.18]); r=l; Q0=Q
                for h,k in((.022,.98),(.05,.95),(.066,.94),(.069,.90),(.055,.86),(.01,.84)): p=cc+(Q0-cc)*np.array([k,.55,k])+up*h; r=M.ring(r,p)
            else: # yeng uchi
                s='L' if cc[0]>0 else 'R'; d=J[ji('hand'+s)]-J[ji('fore'+s)]; d/=np.linalg.norm(d); r=l
                for h,k in((.012,.96),(.034,.84),(.04,.76),(.02,.66)): r=M.ring(r,cc+(Q-cc)*k+d*h)
        jw=M.W; jv=M.V
        for s in 'LR': # etakda oyoq ta'sirini kamaytirish
            t=jw[:,ji('leg'+s)]*.55; jw[:,ji('leg'+s)]-=t; jw[:,0]+=t
        for b in('neck','head'):
            t=jw[:,ji(b)]*.6; jw[:,ji(b)]-=t; jw[:,ji('chest')]+=t
        uv,uf=jacketUV(jv,M.F,jw,J); uu,ui=np.unique(np.round(uv,4),axis=0,return_inverse=True); parts.append(('jacket','w','jacket',pack(jv,M.F,jw,uu,ui.reshape(-1,4))))
        # shapka
        sel=(hatline(V)>0)&(W[:,ji('head')]>.3); ff=bf[sel[bf].all(1)]; hv,hf,hw=compact(V,ff,W); h0=hv.copy(); n0=vnorm(h0,hf); hv=smooth(hv,hf,25,.5); hn=vnorm(hv,hf); hv=hv+hn*.024; gap=((hv-h0)*n0).sum(1); hv=hv+n0*np.maximum(0,.02-gap)[:,None]; hv=smooth(hv,hf,3,.4); gap=((hv-h0)*n0).sum(1); hv=hv+n0*np.maximum(0,.016-gap)[:,None]; hv[:,1]+=.012*np.clip((hv[:,1]-eye[1]-.06)/.08,0,1); M=Mesh(hv,hf,hw)
        for l in sorted(boundary(hf),key=len)[-1:]:
            Q=M.V[l].copy(); cc=Q.mean(0); r=l
            ax=np.arctan2(Q[:,0]-cc[0],Q[:,2]-cc[2]); Q[:,1]+=-hatline(Q)*.8; M.V[l]=Q
            for dy,k in((.004,1.03),(-.004,1.05),(-.02,1.055),(-.034,1.04),(-.04,1.01),(-.02,.93)): p=cc+(Q-cc)*np.array([k,1,k]); p[:,1]+=dy; r=M.ring(r,p)
        v=M.V;c=HC; a=np.arctan2(v[M.F][...,0],v[M.F][...,2]-c[2])/(2*np.pi)+.5; k=a.max(1)-a.min(1)>.5; aa=a[k];aa[aa<.5]+=1;a[k]=aa; uv=np.stack([a,(v[M.F][...,1]-eye[1])/.2],-1).reshape(-1,2)
        parts.append(('hat','w','hat',pack(v,M.F,np.eye(len(JO))[[4]*len(v)],uv,np.arange(len(M.F)*4).reshape(-1,4))))
        # qo'lqop
        sel=hand>.55; ff=bf[sel[bf].all(1)]; gv,gf,gw=compact(V,ff,W); gv=smooth(gv,gf,2,.35); gv=gv+vnorm(gv,gf)*.006
        parts.append(('glove','w','glove',pack(gv,gf,gw,gv[:,:2]*4,gf)))
        # etik qo'nji
        for s in 'LR':
            A=J[ji('foot'+s)];y=V[:,1];sel=(W[:,ji('shin'+s)]+W[:,ji('foot'+s)]>.6)&(y>A[1]-.015)&(y<A[1]+.24); ff=bf[sel[bf].all(1)]; v,f,w=compact(V,ff,W); v=smooth(v,f,6,.5); v=v+vnorm(v,f)*np.array([.036,.0,.036]); M=Mesh(v,f,w)
            for l in boundary(f):
                Q=M.V[l];cc=Q.mean(0)
                if cc[1]>A[1]+.1:
                    r=l
                    for dy,k in((.02,1.05),(.035,1.03),(.03,.9),(-.03,.8)): r=M.ring(r,cc+(Q-cc)*np.array([k,.3,k])+[0,dy,0])
                else: M.ring(l,cc+(Q-cc)*np.array([.96,.6,.96])+[0,-.02,.0])
            v=M.V; uv=np.stack([np.arctan2(v[:,0]-A[0],v[:,2]-A[2])/2,v[:,1]*3],1); parts.append(('boot'+s,'w','boot',pack(v,M.F,M.W,uv,M.F)))
    write(name,parts,J,dict(h=round(float(V[np.unique(bf),1].max()),3),eye=[round(float(c),4) for c in eye]))
if __name__=='__main__':
    C=json.load(open(sys.argv[3]))
    for c in C: make(**c)
