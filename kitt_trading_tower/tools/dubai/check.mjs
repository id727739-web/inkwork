import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {solar,localSolar} from '../../frontend/src/city/sun.js'
import {views} from '../../frontend/src/city/views.js'
const day=localSolar(new Date('2026-12-14T20:00:00Z'))
assert.equal(day.day,349);assert.equal(day.hour,0)
for(const n of [1,80,172,267,349,365]){
 const {rise,set,noon}=solar(12,n)
 assert(Math.abs(solar(rise,n).up)<1e-6&&Math.abs(solar(set,n).up)<1e-6)
 assert(solar(rise,n).east>0&&solar(set,n).east<0)
 assert(solar(noon,n).up>.64&&solar(0,n).up<0)
 for(let t=0;t<24;t+=.25){
  const {east,up,south}=solar(t,n);assert(Math.abs(1-Math.hypot(east,up,south))<1e-6)
 }
}
const meta=JSON.parse(readFileSync('frontend/dist/dubai/index.json'))
let msg
globalThis.self={postMessage:m=>msg=m}
globalThis.fetch=async p=>new Response(readFileSync('frontend/dist'+p))
await import('../../frontend/src/city/mesh.worker.js')
let totals={tiles:0,triangles:0,views:Object.keys(views).length,buildings:0,routes:0}
for(const stem of Object.keys(meta.tiles)){
 await self.onmessage({data:{id:0,stem,tier:0}})
 assert(!msg.error,msg.error);assert.equal(msg.stem,stem)
 for(const [p,uv,codes,indices] of [msg.blocks,msg.roads]){
  assert(p.length===codes.length*3&&uv.length===codes.length*2)
  assert(p.every(Number.isFinite)&&uv.every(Number.isFinite))
  assert(indices.length%3===0&&indices.every(i=>i<codes.length))
  totals.triangles+=indices.length/3
 }
 totals.tiles++;totals.buildings+=msg.count
 for(const list of Object.values(msg.routes))for(const [len,,,,,path] of list){
  assert(path.at(-1)===len)
  for(let i=5;i<path.length;i+=3)assert(path[i]>path[i-3])
  totals.routes++
 }
}
for(const tier of [1,2]){
 await self.onmessage({data:{id:1,stem:'t0_0',tier}})
 assert(msg.count>50&&!msg.roads&&!msg.routes)
 totals['tier'+tier]=msg.count
}
assert(totals.tier1>=totals.tier2)
await self.onmessage({data:{id:2,stem:'t99_99',tier:1}})
assert(msg.error)
console.log(totals)
writeFileSync('evidence/dubai-geometry.json',JSON.stringify(totals,null,2)+'\n')
