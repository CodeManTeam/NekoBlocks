from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, math, os
out=os.path.join(os.path.dirname(__file__),'assets');os.makedirs(out,exist_ok=True);random.seed(15)
im=Image.new('RGB',(480,320)); pix=im.load()
for y in range(320):
 for x in range(480):
  r=math.hypot((x-240)/260,(y-160)/180); pix[x,y]=(int(4+8*max(0,1-r)),int(8+15*max(0,1-r)),int(20+20*max(0,1-r)))
d=ImageDraw.Draw(im)
for i in range(160):
 x=random.randrange(480);y=random.randrange(320);d.point((x,y),fill=random.choice([(34,66,83),(61,103,119),(113,165,176)]))
for r in [42,68,93,119,144]: d.ellipse((240-r,160-r,240+r,160+r),outline=(19,52,68),width=1)
for i in range(0,360,30):
 t=i*math.pi/180;d.line((240+20*math.cos(t),160+20*math.sin(t),240+145*math.cos(t),160+145*math.sin(t)),fill=(18,42,56))
d.rectangle((8,8,471,311),outline=(38,100,115),width=1)
for x in (12,468):
 for y in (12,308):d.ellipse((x-2,y-2,x+2,y+2),fill=(92,244,232))
f=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',15);small=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',9)
d.rectangle((18,16,208,48),fill=(5,16,27));d.text((24,18),'AEGIS PROTOCOL',font=f,fill=(161,255,241));d.text((25,36),'ORBITAL DEFENSE  /  SECTOR 09',font=small,fill=(65,156,170))
d.rectangle((279,278,459,303),fill=(5,16,27));d.text((286,282),'CLICK INTRUDERS TO DEFEND',font=small,fill=(104,207,204));d.text((286,293),'SURVIVE 45 SECONDS',font=small,fill=(75,137,153))
im.save(os.path.join(out,'stage.png'))
for name,color in [('core',(71,244,220)),('red',(255,80,112)),('gold',(255,190,69)),('violet',(185,105,255))]:
 layer=Image.new('RGBA',(100,100));q=ImageDraw.Draw(layer)
 if name=='core':
  q.ellipse((18,18,82,82),outline=(*color,210),width=4);q.ellipse((28,28,72,72),outline=(175,255,249,230),width=3);q.polygon([(50,26),(74,50),(50,74),(26,50)],fill=(15,110,129,245),outline=(197,255,244,255),width=3);q.ellipse((43,43,57,57),fill=(239,255,255,255))
 else:
  q.polygon([(50,9),(82,32),(74,72),(50,91),(26,72),(18,32)],fill=(*color,190),outline=(255,240,235,245),width=3);q.polygon([(50,24),(67,42),(50,65),(33,42)],fill=(13,18,37,255));q.ellipse((43,37,57,51),fill=(255,255,255,255))
 glow=layer.filter(ImageFilter.GaussianBlur(9));glow.alpha_composite(layer);glow.save(os.path.join(out,name+'.png'))
