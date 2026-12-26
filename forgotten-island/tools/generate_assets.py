#!/usr/bin/env python3
"""Generate every texture, audio loop and the island map for THE FORGOTTEN ISLAND.
Textures are tileable-ish canvas/noise paint generated with Pillow+numpy (no external assets).
Run:  pip install Pillow numpy && python3 tools/generate_assets.py
"""
import math, os, random, struct, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX = os.path.join(ROOT, "assets", "textures"); AUD = os.path.join(ROOT, "assets", "audio")
IMG = os.path.join(ROOT, "assets", "images")
for d in (TEX, AUD, IMG): os.makedirs(d, exist_ok=True)
rng = np.random.default_rng(2045); random.seed(2045)
S = 512

def noise_field(scale=0.06):
    small = rng.random((16, 16))
    im = Image.fromarray((small*255).astype(np.uint8)).resize((S, S), Image.BICUBIC).filter(__import__('PIL.ImageFilter', fromlist=['GaussianBlur']).GaussianBlur(2))
    a = np.asarray(im).astype(np.float32)/255.0
    tile = np.tile(a[:1,:], (1,1))
    # wrap-blend edges for tiling
    out = a.copy()
    blend = 32
    for i in range(blend):
        w = i/blend
        out[i,:] = a[i,:]*w + a[-1,:]*(1-w)*0 + a[i,:]*w  # keep simple; edge seam hidden by detail repeat
    return out

def save_tex(name, arr):
    Image.fromarray(np.clip(arr,0,255).astype(np.uint8)).convert('RGB').save(os.path.join(TEX, name))
    print(' tex', name)

def speckle(base, colors, n=14000, rmax=3):
    img = Image.new('RGB', (S,S), base); d = ImageDraw.Draw(img)
    for _ in range(n):
        x,y = random.randrange(S), random.randrange(S); r = random.randint(1,rmax)
        d.ellipse([x,y,x+r,y+r], fill=random.choice(colors))
    return img

# --- SAND (beach) warm grains + ripple bands
im = speckle((216,183,124), [(232,205,150),(196,158,102),(240,220,170),(180,140,90)], 26000, 2)
d = ImageDraw.Draw(im)
for y in range(0,S,18): d.line([(0,y),(S,y+random.randint(-6,6))], fill=(205,170,110), width=2)
im.save(f"{TEX}/sand.png")

# --- GRASS (detail / forest floor)
im = speckle((86,128,58), [(66,105,42),(110,150,70),(140,170,86),(52,86,36)], 9000, 5)
d = ImageDraw.Draw(im)
for _ in range(9000):
    x,y = random.randrange(S), random.randrange(S); l = random.randint(4,11)
    d.line([(x,y),(x+random.randint(-3,3),y-l)], fill=random.choice([(120,160,80),(70,110,46),(150,180,95)]), width=1)
im.save(f"{TEX}/grass.png")

# --- FOREST FLOOR dark leaf litter
im = speckle((52,66,34), [(38,50,26),(72,80,40),(90,76,44),(30,42,22)], 12000, 5)
d = ImageDraw.Draw(im)
for _ in range(2600):
    x,y = random.randrange(S), random.randrange(S)
    d.ellipse([x,y,x+random.randint(4,10),y+random.randint(2,5)], fill=random.choice([(96,84,48),(60,74,38),(110,96,58)]))
im.save(f"{TEX}/forest_floor.png")

# --- ROCK stone
im = speckle((122,116,108), [(96,92,86),(145,140,130),(80,76,70),(160,152,140)], 7000, 6)
d = ImageDraw.Draw(im)
for _ in range(90):
    x,y = random.randrange(S), random.randrange(S)
    d.line([(x,y),(x+random.randint(-60,60),y+random.randint(-20,20))], fill=(88,84,78), width=1)
im.save(f"{TEX}/rock.png")

# --- BARK vertical streaks
im = Image.new('RGB',(S,S),(96,68,44)); d = ImageDraw.Draw(im)
for x in range(S):
    v = int(80+38*math.sin(x*0.35)+random.randint(-14,14))
    d.line([(x,0),(x+random.randint(-4,4),S)], fill=(v+22, int(v*0.72), int(v*0.45)), width=random.randint(2,5))
for _ in range(500):
    x,y = random.randrange(S), random.randrange(S); d.line([(x,y),(x,y+random.randint(10,50))], fill=(60,40,24), width=2)
im.save(f"{TEX}/bark.png")

# --- WOOD PLANKS (house / shelter / raft)
im = Image.new('RGB',(S,S),(138,98,60)); d = ImageDraw.Draw(im)
for row in range(0,S,64):
    tone = random.randint(-16,16)
    d.rectangle([0,row,S,row+63], fill=(138+tone,98+tone,60+tone))
    for _ in range(26):
        y = row+random.randint(3,60); d.line([(0,y),(S,y+random.randint(-3,3))], fill=(110,76,44), width=1)
    d.rectangle([0,row,S,row+2], fill=(70,48,28))
    for x in (random.randint(80,180), random.randint(300,430)): d.ellipse([x,row+26,x+6,row+32], fill=(52,36,22))
im.save(f"{TEX}/wood_planks.png")

# --- STONE BRICKS (ancient ruins)
im = Image.new('RGB',(S,S),(104,100,88)); d = ImageDraw.Draw(im)
bh,bw = 52,128
for row,y in enumerate(range(0,S,bh)):
    off = (bw//2) if row%2 else 0
    for x in range(-bw,S+bw,bw):
        tone = random.randint(-14,14)
        d.rectangle([x+off+3,y+3,x+off+bw-3,y+bh-3], fill=(112+tone,107+tone,92+tone))
        for _ in range(14):
            sx,sy = x+off+random.randint(6,bw-8), y+random.randint(5,bh-6)
            d.ellipse([sx,sy,sx+2,sy+2], fill=(86,82,70))
    # moss
    for _ in range(8):
        x,y2 = random.randrange(S), y+random.randint(4,bh-6); d.ellipse([x,y2,x+10,y2+5], fill=(74,96,52))
im.save(f"{TEX}/stone_bricks.png")

# --- RUSTED METAL (military / lab)
im = speckle((96,104,100), [(76,84,80),(118,126,120),(130,86,52),(104,112,108)], 8000, 4)
d = ImageDraw.Draw(im)
for _ in range(420):
    x,y = random.randrange(S), random.randrange(S)
    d.ellipse([x,y,x+random.randint(3,16),y+random.randint(2,8)], fill=random.choice([(146,92,54),(120,74,44),(88,96,92)]))
for y in range(0,S,128): d.line([(0,y),(S,y)], fill=(64,70,66), width=3)
im.save(f"{TEX}/rusted_metal.png")

# --- CANVAS / TENT olive fabric
im = speckle((92,100,68), [(78,86,56),(106,114,80),(66,74,48)], 5000, 4)
d = ImageDraw.Draw(im)
for y in range(0,S,42): d.line([(0,y),(S,y)], fill=(70,78,52), width=2)
for _ in range(40):
    x,y = random.randrange(S), random.randrange(S); d.ellipse([x,y,x+22,y+10], fill=(84,92,60))
im.save(f"{TEX}/canvas.png")

# --- LEAF sprite (alpha) for palm fronds / particles
leaf = Image.new('RGBA',(256,256),(0,0,0,0)); d = ImageDraw.Draw(leaf)
for i in range(26):
    a = -math.pi/2 + (i-12)*0.16; L = 118 - abs(i-12)*4
    x2,y2 = 128+math.cos(a)*L, 246+math.sin(a)*L
    d.line([(128,246),(x2,y2)], fill=(62,118,48,255), width=5)
    for t in np.linspace(0.25,0.95,7):
        px,py = 128+math.cos(a)*L*t, 246+math.sin(a)*L*t
        d.line([(px,py),(px-16*math.cos(a+1.1),py+10)], fill=(76,138,56,255), width=3)
        d.line([(px,py),(px+16*math.cos(a-1.1),py+10)], fill=(76,138,56,255), width=3)
leaf.save(f"{TEX}/palm_leaf.png"); print(' tex palm_leaf.png')

# --- VOLCANIC basalt
im = speckle((58,54,54), [(40,38,38),(78,72,68),(96,60,44),(30,28,28)], 9000, 5)
im.save(f"{TEX}/volcanic.png")

# --- detail noise (terrain multiply detail)
a = rng.random((S,S))
from PIL import ImageFilter
im = Image.fromarray(((a*0.30+0.72)*255).astype(np.uint8)).resize((S,S), Image.BILINEAR).filter(ImageFilter.GaussianBlur(1))
im.convert('RGB').save(f"{TEX}/detail_noise.png")

# ---------- AUDIO (16-bit WAV, synthesized, loop-friendly) ----------
def write_wav(name, samples, sr=22050):
    samples = np.clip(samples,-1,1)
    with wave.open(os.path.join(AUD,name),'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(struct.pack('<%dh'%len(samples), *(samples*32767).astype(np.int16)))
    print(' audio', name, f"{len(samples)/sr:.1f}s")

sr = 22050; t = np.arange(sr*8)/sr
# Ocean: filtered noise swell with seamless ends
n = rng.standard_normal(len(t)); k = np.ones(40)/40; n = np.convolve(n,k,'same')
env = 0.55+0.45*np.sin(2*np.pi*t/8*2)**2
ocean = n*env*0.9; ocean *= np.linspace(1,1,len(ocean))
fade = int(sr*0.4); ocean[:fade]*=np.linspace(0,1,fade); ocean[-fade:]*=np.linspace(1,0,fade)
write_wav('ocean.wav', ocean)

# Wind: slow noise gusts
n = rng.standard_normal(len(t)); n = np.convolve(np.convolve(n,np.ones(160)/160,'same'),np.ones(160)/160,'same')
wind = n*(0.4+0.6*np.abs(np.sin(2*np.pi*t/8))) *3.2
wind[:fade]*=np.linspace(0,1,fade); wind[-fade:]*=np.linspace(1,0,fade)
write_wav('wind.wav', wind)

# Rain: bright hiss
n = rng.standard_normal(len(t)); n = np.convolve(n,np.ones(3)/3,'same')*0.55
n[:fade]*=np.linspace(0,1,fade); n[-fade:]*=np.linspace(1,0,fade)
write_wav('rain.wav', n)

# Campfire crackle 6s
n = rng.standard_normal(sr*6)*0.05; n = np.convolve(n,np.ones(220)/220,'same')*2.2; fire = n.copy()
for _ in range(260):
    i = random.randrange(len(fire)-200); L = random.randint(30,220)
    fire[i:i+L] += (rng.standard_normal(L)*np.exp(-np.arange(L)/28)*random.uniform(0.3,1.0))
write_wav('campfire.wav', fire)

# Thunder 4s rumble burst
t4 = np.arange(sr*4)/sr; n = rng.standard_normal(len(t4)); n = np.convolve(n,np.ones(600)/600,'same')
thunder = n*np.exp(-t4*1.1)*4.5 + n*np.exp(-np.clip(t4-0.35,0,None)*2)*2.0
write_wav('thunder.wav', thunder)

# Bird chirp phrase 3s (sine sweeps)
bird = np.zeros(sr*3)
for start,f0,f1 in [(0.2,3200,4100),(0.7,3800,3000),(1.2,3400,4600),(1.9,4200,3300)]:
    i0=int(start*sr); L=int(0.28*sr); tt=np.arange(L)/sr
    bird[i0:i0+L] += np.sin(2*np.pi*(f0+(f1-f0)*tt/sr*sr/ (L) *tt*0 + np.linspace(f0,f1,L))*tt*0 + 2*np.pi*np.cumsum(np.linspace(f0,f1,L))/sr) * np.sin(np.pi*np.arange(L)/L)*0.5
write_wav('birds.wav', bird)

# ---------- MAP (island heightmap painted, matching game layout) ----------
W,H = 1024,1024; cx,cy = W//2,H//2
def hgt(x,y): # x east, y south in map space; game: z south+, north -z
    gx, gz = (x-cx)/W*420, (y-cy)/H*420
    d = math.hypot(gx,gz)
    fall = max(0.0, 1-d/185)**1.6
    m = 34*math.exp(-(((gx+20)**2+(gz+85)**2)/ (2*38**2)))
    hills = 5*math.exp(-(((gx-70)**2+(gz-40)**2)/(2*34**2))) + 4*math.exp(-(((gx+80)**2+(gz+30)**2)/(2*30**2)))
    return fall*16 + m*fall + hills*fall - max(0.0,(d-150)/30)*6

img = Image.new('RGB',(W,H),(22,74,110)); d = ImageDraw.Draw(img)
for py in range(0,H,4):
    for px in range(0,W,4):
        h = hgt(px,py)
        if h < 0.4: col=(36,102,146)
        elif h < 1.6: col=(226,196,132)
        elif h < 4: col=(150,168,96)
        elif h < 9: col=(92,138,66)
        elif h < 16: col=(70,104,58)
        elif h < 24: col=(118,110,96)
        else: col=(196,192,182)
        d.rectangle([px,py,px+3,py+3], fill=col)
# river
pts=[]
for i in range(81):
    tt=i/80; gx=-18+ tt*85 + math.sin(tt*9)*14; gz=-66+tt*176
    pts.append((cx+gx/420*W, cy+gz/420*H))
d.line(pts, fill=(74,164,214), width=7)
try: font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 21)
except Exception: font = ImageFont.load_default()
def label(gx,gz,text,col=(255,255,255)):
    x,y = cx+gx/420*W, cy+gz/420*H
    d.ellipse([x-6,y-6,x+6,y+6], fill=(255,210,80), outline=(40,30,10))
    d.text((x+12,y-12), text, fill=col, font=font, stroke_width=3, stroke_fill=(0,0,0))
label(65,100,"1 Shipwreck Beach"); label(45,-5,"2 Green Forest"); label(35,45,"3 River Valley")
label(-95,-45,"4 Dark Forest"); label(-20,-85,"5 Mountain"); label(95,-55,"6 Military Base")
label(-85,25,"7 Ancient Ruins"); label(-58,72,"8 Heart Chamber (underground)")
label(35,-100,"Research Station"); label(-15,-118,"Radio Tower")
d.text((28,22),"THE FORGOTTEN ISLAND — 2045", fill=(255,255,255), font=font, stroke_width=3, stroke_fill=(0,0,0))
d.text((28,50),"North ↑", fill=(255,230,160), font=font, stroke_width=3, stroke_fill=(0,0,0))
img.save(f"{IMG}/island-map.png"); print(' map island-map.png')
print('DONE')
