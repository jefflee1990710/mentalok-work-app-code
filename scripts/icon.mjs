/** @module workcode/icon — draw an original code bracket glyph at build time. */
import {PNG} from 'pngjs';
import {writeFileSync} from 'node:fs';
const image=new PNG({width:128,height:128});
for(let y=0;y<128;y++) for(let x=0;x<128;x++) {
  const dx=Math.abs(x-64),dy=Math.abs(y-64);
  if(Math.hypot(Math.max(dx-36,0),Math.max(dy-36,0))>27) continue;
  const bracket=dy<=23 && Math.abs(dx+dy-44)<7;
  const slash=dy<34 && Math.abs(x-64+(y-64)*0.28)<5;
  image.data.set(bracket?[255,255,255,255]:slash?[130,243,217,255]:[48,58+Math.floor(y/4),191,255],4*(y*128+x));
}
writeFileSync('dist/icon.png',PNG.sync.write(image));
