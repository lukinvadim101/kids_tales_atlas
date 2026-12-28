"""Convert Natural Earth's equirectangular physical relief raster to the atlas palette."""
from sys import argv
from pathlib import Path
from PIL import Image
import numpy as np
source=Image.open(argv[1]).convert('RGB').resize((3000,1500),Image.Resampling.LANCZOS)
rgb=np.asarray(source).astype(float)
r,g,b=rgb.transpose(2,0,1)
water=(b-r>16)&(b-g>6)
light=.3*r+.59*g+.11*b
# Preserve bathymetric and terrestrial relief in two restricted colour ramps.
land=np.stack([214+(light-184)*.48,212+(light-184)*.49,183+(light-184)*.51],axis=-1)
sea=np.stack([188+(light-153)*.30,211+(light-153)*.25,209+(light-153)*.23],axis=-1)
pixels=np.where(water[:,:,None],sea,land)
target=Path(__file__).resolve().parents[1]/'public/assets/relief.jpg'
Image.fromarray(np.uint8(np.clip(pixels,0,255))).save(target,quality=90,optimize=True)
