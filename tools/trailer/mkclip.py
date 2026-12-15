# Follow-crop: cuts a 900x1080 window that follows the dust (screen x from the film log,
# smoothed) out of the 1920x1080 film frames, encoded at 30 fps.
import subprocess, sys, re, io, os
from PIL import Image
def sxs(d):
    out=[]
    for l in open(f'{d}/log.txt'):
        m=re.search(r'sx=(-?\d+)',l); out.append(int(m.group(1)) if m else 960)
    return out
def mkclip(d,f0,n,out,smooth=20):
    sx=sxs(d); tmp=out+'.part.mp4'
    ff=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-crf','16','-preset','veryfast','-pix_fmt','yuv420p','-f','mp4',tmp],stdin=subprocess.PIPE)
    for i in range(f0,f0+n):
        lo,hi=max(0,i-smooth),min(len(sx),i+smooth+1)
        c=sum(sx[lo:hi])/(hi-lo)
        x0=int(min(1920-900,max(0,c-450)))
        im=Image.open(f'{d}/{i:05d}.jpg').crop((x0,0,x0+900,1080))
        b=io.BytesIO(); im.save(b,'JPEG',quality=92); ff.stdin.write(b.getvalue())
    ff.stdin.close(); ff.wait()
    if ff.returncode==0: os.rename(tmp,out)
    return out
if __name__=='__main__':
    mkclip(sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4])
