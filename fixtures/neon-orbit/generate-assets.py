from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, math, os
D=os.path.join(os.path.dirname(__file__),'assets'); os.makedirs(D,exist_ok=True)
random.seed(27)
im=Image.new('RGB',(480,320)); p=im.load()
for y in range(320):
 for x in range(480):
  glow=max(0,1-math.hypot((x-240)/300,(y-150)/230))
  p[x,y]=(int(5+8*glow),int(8+13*glow),int(25+32*glow))
d=ImageDraw.Draw(im)
for i in range(160):
 x=random.randrange(480); y=random.randrange(320); c=random.choice([(37,70,105),(60,99,139),(112,167,196)])
 d.point((x,y),fill=c)
for x in range(20,461,20): d.line((x,20,x,300),fill=(15,38,63))
for y in range(20,301,20): d.line((20,y,460,y),fill=(15,38,63))
d.rectangle((19,19,461,301),outline=(30,151,185),width=2)
d.rectangle((22,22,458,298),outline=(23,68,92))
for x,y in [(20,20),(460,20),(20,300),(460,300)]:
 d.ellipse((x-3,y-3,x+3,y+3),fill=(99,240,247))
font='C:/Windows/Fonts/arial.ttf'; bold='C:/Windows/Fonts/arialbd.ttf'
f=ImageFont.truetype(bold,10); tiny=ImageFont.truetype(font,8)
d.rectangle((27,25,190,46),fill=(8,19,37)); d.text((34,27),'N E O N   O R B I T',font=f,fill=(133,238,249))
d.text((34,39),'ENERGY ROUTE  /  ARROW KEYS',font=tiny,fill=(75,143,166))
d.text((332,285),'COLLECT  /  SURVIVE',font=tiny,fill=(87,155,172))
im.save(os.path.join(D,'background.png'))
def glow_icon(kind):
 s=Image.new('RGBA',(80,80)); a=ImageDraw.Draw(s)
 if kind=='snake':
  a.polygon([(40,5),(67,62),(40,53),(13,62)],fill=(34,220,239,255),outline=(196,255,255,255),width=2)
  a.polygon([(40,14),(49,45),(40,41),(31,45)],fill=(235,255,255,255))
  a.line((20,61,40,52,60,61),fill=(56,108,255),width=3)
 else:
  pts=[]
  for i in range(16):
   ang=-math.pi/2+i*math.pi/8; r=30 if i%2==0 else 13; pts.append((40+math.cos(ang)*r,40+math.sin(ang)*r))
  a.polygon(pts,fill=(255,194,52,255),outline=(255,251,195,255),width=2); a.ellipse((31,31,49,49),fill=(255,255,230,255))
 glow=s.filter(ImageFilter.GaussianBlur(7)); out=Image.new('RGBA',(80,80));out.alpha_composite(glow);out.alpha_composite(s);out.save(os.path.join(D,kind+'.png'))
glow_icon('snake');glow_icon('food')
