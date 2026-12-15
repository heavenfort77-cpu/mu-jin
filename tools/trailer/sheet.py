import sys,re,os
from PIL import Image, ImageDraw
sys.path.insert(0,'/tmp/tr'); from mkclip import sxs
name,stepn=sys.argv[1],int(sys.argv[2]); d=f'/tmp/film/{name}'
sx=sxs(d); n=len(sx); idx=list(range(0,n,stepn)); W,H=120,144; cols=11
rows=(len(idx)+cols-1)//cols
sh=Image.new('RGB',(W*cols,H*rows)); dr=ImageDraw.Draw(sh)
hurts=[int(re.search(r'hurts=(\d+)',l).group(1)) for l in open(f'{d}/log.txt')]
for k,i in enumerate(idx):
    lo,hi=max(0,i-20),min(n,i+21); c=sum(sx[lo:hi])/(hi-lo); x0=int(min(1020,max(0,c-450)))
    im=Image.open(f'{d}/{i:05d}.jpg').crop((x0,0,x0+900,1080)).resize((W,H))
    sh.paste(im,((k%cols)*W,(k//cols)*H)); dr.text(((k%cols)*W+2,(k//cols)*H+2),f'{i} h{hurts[i]}',fill=(255,255,0))
sh.save(f'/tmp/film/sheet-{name}.jpg',quality=80); print(name,n)
