# Text overlays (1080x1920 transparent PNG) drawn with cairo. Kinds: card (centred serif caps),
# title (無塵 MU-JIN), lower (field-guide lower third), cap (narrator caption), end (end card).
import cairocffi as cairo, sys, json
W,H=1080,1920
CX=468
SERIF='Noto Serif CJK TC'
def surf(): 
    s=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,H); return s,cairo.Context(s)
def text(c,t,size,y,weight=cairo.FONT_WEIGHT_NORMAL,slant=cairo.FONT_SLANT_NORMAL,col=(0.96,0.93,0.87,1),track=0,face=SERIF,shadow=True,x=None,align='c'):
    c.select_font_face(face,slant,weight); c.set_font_size(size)
    # letter tracking: draw char by char
    adv=[c.text_extents(ch)[4]+track for ch in t]; w=sum(adv)-track
    x0=CX-w/2 if x is None else (x if align=='l' else x-w)
    for pas in ([(0,0,0,0.75),3] if shadow else [])+[None]:
        pass
    def draw(dx,dy,rgba):
        c.set_source_rgba(*rgba); xx=x0
        for ch,a in zip(t,adv):
            c.move_to(xx+dx,y+dy); c.show_text(ch); xx+=a
    if shadow:
        for d in (3,2): draw(d*0.5,d,(0,0,0,0.55))
    draw(0,0,col); return w
def wrap(c,t,size,maxw,face=SERIF,slant=cairo.FONT_SLANT_NORMAL):
    c.select_font_face(face,slant,cairo.FONT_WEIGHT_NORMAL); c.set_font_size(size)
    out=[];line=''
    for wd in t.split():
        tryl=(line+' '+wd).strip()
        if c.text_extents(tryl)[4]>maxw and line: out.append(line); line=wd
        else: line=tryl
    out.append(line); return out
def make(spec,path):
    s,c=surf(); k=spec['kind']
    if k=='card':
        lines=spec['text'].split('\n'); y=spec.get('y',760); sz=spec.get('size',46)
        if spec.get('band'):
            top=y-sz*1.6; hgt=sz*1.5*len(lines)+sz*1.4
            g=cairo.LinearGradient(0,top,0,top+hgt); g.add_color_stop_rgba(0,0,0,0,0); g.add_color_stop_rgba(0.3,0,0,0,0.6); g.add_color_stop_rgba(0.7,0,0,0,0.6); g.add_color_stop_rgba(1,0,0,0,0)
            c.set_source(g); c.rectangle(0,top,W,hgt); c.fill()
        for i,l in enumerate(lines): text(c,l,spec.get('size',46),y+i*spec.get('size',46)*1.5,track=spec.get('track',7))
    elif k=='title':
        y=spec.get('y',820)
        text(c,'無塵',190,y,weight=cairo.FONT_WEIGHT_BOLD,track=10)
        text(c,'MU-JIN',54,y+110,track=26)
        if spec.get('sub'): text(c,spec['sub'],34,y+200,slant=cairo.FONT_SLANT_ITALIC,face='Liberation Serif',track=1)
    elif k=='lower':
        x,y=96,spec.get('y',380)
        c.set_source_rgba(0,0,0,0.55); c.rectangle(x-14,y-70,560,120); c.fill()
        c.set_source_rgba(0.94,0.86,0.75,0.8); c.rectangle(x,y-58,4,96); c.fill()
        text(c,spec['name'],38,y-14,weight=cairo.FONT_WEIGHT_BOLD,face='Liberation Sans',track=3,x=x+22,align='l')
        text(c,spec['latin'],34,y+30,slant=cairo.FONT_SLANT_ITALIC,face='Liberation Serif',x=x+22,align='l')
    elif k=='cap':
        lines=wrap(c,spec['text'],40,780,face='Liberation Serif',slant=cairo.FONT_SLANT_ITALIC)
        y0=spec.get('y',1250)-(len(lines)-1)*54
        g=cairo.LinearGradient(0,y0-90,0,y0+len(lines)*54+20); g.add_color_stop_rgba(0,0,0,0,0); g.add_color_stop_rgba(0.35,0,0,0,0.55); g.add_color_stop_rgba(1,0,0,0,0.55)
        c.set_source(g); c.rectangle(0,y0-90,W,len(lines)*54+110); c.fill()
        for i,l in enumerate(lines): text(c,l,40,y0+i*54,slant=cairo.FONT_SLANT_ITALIC,face='Liberation Serif')
    elif k=='end':
        y=spec.get('y',760)
        text(c,'無塵',150,y,weight=cairo.FONT_WEIGHT_BOLD,track=8)
        text(c,'MU-JIN',44,y+90,track=22)
        text(c,spec.get('l1','PLAY FREE ON ITCH.IO'),40,y+210,track=6)
        text(c,spec.get('l2','Browser · desktop · phone'),34,y+268,face='Liberation Serif',slant=cairo.FONT_SLANT_ITALIC,col=(0.96,0.93,0.87,0.8))
    s.write_to_png(path)
if __name__=='__main__':
    specs=json.load(open(sys.argv[1]))
    for name,sp in specs.items(): make(sp,f'{sys.argv[2]}/{name}.png')
