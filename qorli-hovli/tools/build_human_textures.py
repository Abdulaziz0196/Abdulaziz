import sys,os,glob
import numpy as np
from PIL import Image,ImageFilter,ImageEnhance
D=sys.argv[1]+'/public/data/';O=sys.argv[2];os.makedirs(O,exist_ok=True)
rng=np.random.RandomState(1)
def jpg(a,n,q=88): (a if isinstance(a,Image.Image) else Image.fromarray(np.clip(a,0,255).astype('u1'))).convert('RGB').save(O+'/'+n+'.jpg',quality=q,optimize=True)
def up(p,s=1024): return Image.open(p).convert('RGB').resize((s,s),Image.LANCZOS)
def nm(h,k):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; n=np.stack([-dx,dy,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True); return n*127.5+127.5
for n,f in dict(skin_m='young_caucasian_male/textures/young_lightskinned_male_diffuse.png',skin_m2='young_asian_male/textures/young_lightskinned_male_diffuse3.png',skin_f='young_caucasian_female/textures/young_lightskinned_female_diffuse2.png').items():
    im=up(D+'skins/'+f).filter(ImageFilter.UnsharpMask(1.6,60,1)); a=np.asarray(im,float); a+=rng.normal(0,2.2,a.shape[:2])[...,None]; jpg(a,n,86)
S=dict(suit_m1='male_casualsuit03',suit_m2='male_casualsuit06',suit_m3='male_casualsuit01',suit_f1='female_casualsuit01',sh_01='shoes01',sh_03='shoes03',sh_05='shoes05')
for n,c in S.items():
    d=D+f'proxies/clothes/{c}/textures/'
    im=up(glob.glob(d+'*diffuse*.png')[0]).filter(ImageFilter.UnsharpMask(1.6,70,1)); a=np.asarray(im,float)
    ao=glob.glob(d+'*_ao.png')
    if ao: a*=(.45+.55*np.asarray(up(ao[0]).convert('L'),float)/255)[...,None]
    
    for (x0,y0,x1,y1) in {'suit_f1':[(716,150,900,320)],'suit_m2':[(200,116,304,172),(446,116,646,208)]}.get(n,[]):
        k=np.linspace(0,1,x1-x0)[None,:,None]; L=a[y0:y1,x0-8:x0].mean(1,keepdims=True); Rr=a[y0:y1,x1:x1+8].mean(1,keepdims=True); a[y0:y1,x0:x1]=L*(1-k)+Rr*k+rng.normal(0,3,(y1-y0,x1-x0,1))
    a*=1+rng.normal(0,.03,a.shape[:2])[...,None]; jpg(a,n)
    m=glob.glob(d+'*normal*.png')
    if m: jpg(up(m[0],512),n+'_n',88)
for n,c in dict(hair_m1='short01',hair_m2='short02',hair_m3='short04',hair_f1='ponytail01').items():
    im=Image.open(glob.glob(D+f'proxies/hair/{c}/textures/*.png')[0]).convert('RGBA'); 
    a=np.asarray(im).copy(); al=a[...,3]; 
    # chetlarni rang bilan to'ldirish
    b=Image.fromarray(a[...,:3]); m=Image.fromarray(al)
    for r in(2,4,8,16):
        bb=Image.composite(b,Image.new('RGB',b.size),m).filter(ImageFilter.GaussianBlur(r)); mm=np.asarray(m.filter(ImageFilter.GaussianBlur(r)),float)[...,None]/255; f=np.asarray(bb,float)/np.maximum(mm,.02); w=(al>20)[...,None]; a[...,:3]=np.where(w,a[...,:3],np.where(mm>.03,np.clip(f,0,255),a[...,:3]))
        if r==2: pass
    Image.fromarray(a).resize((1024,1024),Image.LANCZOS).save(O+'/'+n+'.webp',quality=86)
for n,f in dict(lash='eyelashes/eyelashes02/textures/eyelashes02.png',brow='eyebrows/eyebrow004/textures/eyebrow004.png').items():
    Image.open(D+'proxies/'+f).convert('RGBA').save(O+'/'+n+'.webp',quality=88)
for b in range(1,7): Image.open(D+f'proxies/eyebrows/eyebrow00{b}/textures/eyebrow00{b}.png').convert('RGBA').resize((256,256),Image.LANCZOS).save(O+f'/brow{b}.webp',quality=88)
jpg(up(D+'proxies/eyes/Low-Poly/textures/brown_eye.png',512),'eye',90)
# kurtka: ko'ndalang to'lqinlar, tikuv, zamok, cho'ntak
N=1024; y,x=np.mgrid[0:N,0:N]/N; v=1-y; u=x
r=.05; ph=(v%r)/r; pu=np.sqrt(np.clip(1-(2*ph-1)**2,0,1))**.8
wr=np.zeros((N,N))
for k in range(5):
    q=np.asarray(Image.fromarray((rng.rand(2**(k+3),2**(k+3))*255).astype('u1')).resize((N,N),Image.BICUBIC),float)/255; wr+=q*.5**k
wr/=1.94; h=pu*1.0+wr*.55*(.4+.6*(1-pu))
col=np.full((N,N),226.)*(.55+.45*np.clip(pu*1.6,0,1)); torso=v<.62
z=torso&(np.abs(u-.5)<.012); h=np.where(torso&(np.abs(u-.5)<.022),.35,h); col=np.where(z,70+60*((v*160)%1>.5),np.where(torso&(np.abs(np.abs(u-.5)-.022)<.002),120,col))
for s in(-1,1):
    d=np.abs((u-.5)-s*(.105+(v-.13)*.25)); m=torso&(v>.07)&(v<.19)&(d<.004); col=np.where(m,60,col); h=np.where(m,.2,h)
h=np.asarray(Image.fromarray((np.clip(h,0,1.6)/1.6*65535).astype('i4')).resize((N,N)),float)/65535*1.6
jpg(nm(h,9),'jacket_n',90); jpg(np.repeat(col[...,None],3,2)+rng.normal(0,3,(N,N,1)),'jacket',88)
# shapka: rezinka
a=x[:512,:512]*2; b=y[:512,:512]*2; h=np.abs(np.sin(a*np.pi*46))**.7*.7+.3*np.abs(np.sin((b*70+np.sin(a*np.pi*46*2)*.25)*np.pi)); jpg(nm(h,2.2),'hat_n',90)
