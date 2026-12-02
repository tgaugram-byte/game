import sys
from PIL import Image, ImageDraw
names=sys.argv[2:]; W,H=480,270
img=Image.new('RGB',(W*2,H*((len(names)+1)//2)))
for i,n in enumerate(names):
    im=Image.open(f'tests/e2e/out/{n}.png').convert('RGB').resize((W,H))
    ImageDraw.Draw(im).text((6,4),n,fill=(255,60,60))
    img.paste(im,((i%2)*W,(i//2)*H))
img.save(sys.argv[1])
