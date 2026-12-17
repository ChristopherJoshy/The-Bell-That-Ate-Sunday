import {execFileSync} from 'node:child_process'
import {mkdirSync} from 'node:fs'
mkdirSync('public/scene', {recursive:true})
// Source-space cut lines preserve the oversize wings and the silhouettes of both costumes.
const sheets = {
  relics:{portal:[46,0,553,624],streetlamp:[803,0,330,624],envelope:[96,657,480,578],chimney:[659,628,571,622]},
  aprons:{parapet:[11,144,1230,319],corbel:[11,479,1230,321],brass:[17,889,1224,300]},
  kit:{wall:[42,108,554,482],pillar:[805,0,285,633],arch:[21,687,590,535],plant:[626,660,628,593]},
  cast:{crow:[18,35,575,510],warden:[595,0,659,574],owl:[36,611,529,636],nell:[611,640,643,605]},
  props:{bell:[85,11,281,391],watch:[453,0,339,405],vial:[888,5,357,402],gear:[24,420,389,375],
    cake:[455,409,338,405],crystal:[932,414,212,396],lamp:[110,801,222,448],flag:[457,816,343,438],chest:[847,820,407,423]}
}
for(const name of ['title','city','market','boss','below']) sheets[name] = {[name]:null}
for(const [sheet,items] of Object.entries(sheets)){
  if(process.argv.length>2&&!process.argv.slice(2).includes(sheet))continue
  for(const [item,crop] of Object.entries(items)){
    const filter=crop ? ['-vf','crop='+[crop[2],crop[3],crop[0],crop[1]].join(':')+':exact=1'] : []
    execFileSync('ffmpeg',['-v','error','-y','-i','sources/game/'+sheet+'.png',...filter,
      '-c:v','libwebp','-quality',item==='title'?'94':'89','public/scene/'+item+'.webp'])
  }
}
