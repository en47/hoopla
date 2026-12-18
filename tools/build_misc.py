import numpy as np, cv2, os, json
from PIL import Image, ImageOps, ImageEnhance
OUT='out_misc'; os.makedirs(OUT,exist_ok=True)
rng=np.random.default_rng(7)
def load(i):
    return np.asarray(Image.open(f'src/{i}.jpg').convert('RGB'))
def rough(mask,eps,jit):
    c,_=cv2.findContours(mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); c=max(c,key=cv2.contourArea)
    ap=cv2.approxPolyDP(c,eps*cv2.arcLength(c,True),True).reshape(-1,2).astype(np.float32)+rng.uniform(-jit,jit,(1,2))
    o=np.zeros_like(mask); cv2.fillPoly(o,[ap.astype(np.int32)],255); return o
def cutout(rgb,mask,name,tone=None,w=420,border=0.025):
    H,W=mask.shape; b=int(max(H,W)*border)|1
    cut=rough(cv2.dilate(mask,np.ones((5,5),np.uint8)),0.004,2)
    paper=rough(cv2.dilate(cut,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(b,b))),0.003,3)
    if tone:
        g=ImageOps.autocontrast(Image.fromarray(rgb).convert('L'),cutoff=1); a=np.asarray(g)[...,None]/255.
        ink,pap=np.array(tone[0]),np.array(tone[1]); rgb=(ink+(pap-ink)*a)
    rgb=np.clip(rgb+rng.normal(0,8,rgb.shape[:2])[...,None],0,255).astype(np.uint8)
    o=np.zeros((H,W,4),np.uint8); o[...,:3]=(244,239,226); o[cut>0,:3]=rgb[cut>0]; o[...,3]=paper
    ys,xs=np.where(paper>0); o=o[ys.min():ys.max()+1,xs.min():xs.max()+1]
    im=Image.fromarray(o); im=im.resize((w,int(im.height*w/im.width)),Image.LANCZOS); im.save(f'{OUT}/{name}.webp',quality=82)
    print(name,im.size)
def grab(rgb,rect,iters=6):
    m=np.zeros(rgb.shape[:2],np.uint8); bg=np.zeros((1,65)); fg=np.zeros((1,65))
    cv2.grabCut(cv2.cvtColor(rgb,cv2.COLOR_RGB2BGR),m,rect,bg,fg,iters,cv2.GC_INIT_WITH_RECT)
    mm=np.where((m==1)|(m==3),255,0).astype(np.uint8)
    n,lab,st,_=cv2.connectedComponentsWithStats(mm); k=1+np.argmax(st[1:,4]); return np.where(lab==k,255,0).astype(np.uint8)
# thumbs up
a=load('d4c9e4b1'); H,W=a.shape[:2]; print('thumb',W,H)
m=grab(a,(5,5,W-10,H-5)); cutout(a,m,'hand_thumb',None,420)
a=load('f0358d59'); H,W=a.shape[:2]; print('palm',W,H)
m=grab(a,(5,int(H*0.05),W-10,int(H*0.9))); cutout(a,m,'hand_palm',None,520)
# vintage crowd backdrops: halftone-ish duotone
for i,nm in (('59d753e7','crowd_a'),('69b31b14','crowd_b'),('1e2f7f2b','team'),('372764ad','cheer'),('ce3eea61','team2')):
    a=load(i); g=ImageOps.autocontrast(Image.fromarray(a).convert('L'),cutoff=2)
    g.save(f'{OUT}/{nm}_gray.jpg',quality=82); print(nm,g.size)
