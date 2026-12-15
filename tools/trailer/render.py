# Renders a Short from a scene list: one encoded file per scene (same size, fps, encoder),
# joined with the concat demuxer (-c copy). Usage: python3 render.py spec.json outdir
import json, subprocess, sys, os
from cards import make
spec=json.load(open(sys.argv[1])); out=sys.argv[2]; os.makedirs(out,exist_ok=True)
ENC=['-c:v','libx264','-crf','18','-preset','veryfast','-pix_fmt','yuv420p','-r','30']
files=[]
for i,s in enumerate(spec['scenes']):
    dur=s['dur']; ins=[]; fl=[]
    if 'src' in s:
        sp=s.get('speed',1.0); x0=s.get('x0',420)
        ins+=['-ss',str(s['start']),'-t',str(dur*sp+0.2),'-i',s['src']]
        fl.append(f"[0:v]setpts=(PTS-STARTPTS)/{sp},fps=30,crop=900:1080:{x0}:0,pad=1080:1920:90:{spec.get("padY",150)}:black,setsar=1,trim=duration={dur}[v0]")
    else:
        ins+=['-f','lavfi','-t',str(dur),'-i','color=c=black:s=1080x1920:r=30']
        fl.append('[0:v]setsar=1[v0]')
    last='v0'
    for j,o in enumerate(s.get('over',[])):
        png=f"{out}/o{i}_{j}.png"; make(o,png)
        a=o.get('a',0); b=o.get('b',dur); f=o.get('f',0.25)
        ins+=['-loop','1','-t',str(dur),'-i',png]
        fi=o.get('fi',f); fo2=o.get('fo',f); ff=['format=rgba']
        if fi>0: ff.append(f'fade=in:st={a}:d={fi}:alpha=1')
        else: ff.append(f"geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(gte(T,{a}),alpha(X,Y),0)'") if a>0 else None
        if fo2>0: ff.append(f'fade=out:st={max(a,b-fo2)}:d={fo2}:alpha=1')
        fl.append(f"[{j+1}:v]{','.join(ff)}[t{j}]")
        fl.append(f"[{last}][t{j}]overlay=0:0:format=auto[v{j+1}]"); last=f'v{j+1}'
    fi=s.get('fadein',0); fo=s.get('fadeout',0); post=[]
    if fi: post.append(f'fade=in:st=0:d={fi}')
    if fo: post.append(f'fade=out:st={dur-fo}:d={fo}')
    post.append('format=yuv420p')
    fl.append(f"[{last}]{','.join(post)}[vout]")
    tmp=f'{out}/s{i:02d}.part.mp4'; fin=f'{out}/s{i:02d}.mp4'
    r=subprocess.run(['ffmpeg','-loglevel','error','-y',*ins,'-filter_complex',';'.join(fl),'-map','[vout]','-t',str(dur),*ENC,'-an','-f','mp4',tmp])
    if r.returncode!=0: sys.exit(f'scene {i} failed')
    os.rename(tmp,fin); files.append(fin)
open(f'{out}/list.txt','w').write(''.join(f"file '{f}'\n" for f in files))
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','concat','-safe','0','-i',f'{out}/list.txt','-c','copy',f'{out}/video.mp4'],check=True)
print('VIDEO', f'{out}/video.mp4', subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'{out}/video.mp4']).decode().strip())
