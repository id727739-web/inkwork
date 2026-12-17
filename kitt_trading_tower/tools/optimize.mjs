import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup,prune,meshopt,join,flatten,weld} from '@gltf-transform/functions';
import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer';
import fs from 'node:fs/promises';
import validator from 'gltf-validator';
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const name=process.argv[2]||'tower',input='office_assets/exported/'+name+'.glb',out='frontend/public/assets/'+name+'.glb';
const doc=await io.read(input);
const options={encoder:MeshoptEncoder,level:'medium',quantizePosition:16,quantizeNormal:10};
if(name==='tower')await doc.transform(dedup(),flatten(),join({keepNamed:false}),weld(),prune());
await doc.transform(meshopt(options));
await io.write(out,doc);
const rt=await io.read(out);
const info={name,bytes:(await fs.stat(out)).size,meshes:rt.getRoot().listMeshes().length,primitives:rt.getRoot().listMeshes().reduce((s,m)=>s+m.listPrimitives().length,0)};
for(const [f,label] of [[input,'input'],[out,'runtime']]){
 const report=await validator.validateBytes(new Uint8Array(await fs.readFile(f)),{maxIssues:12});
 info[label]=report.issues;
}
await fs.writeFile('evidence/'+name+'-runtime.json',JSON.stringify(info,null,2));
console.log(info.bytes,info.meshes,info.primitives,info.input.numErrors,info.runtime.numErrors);
if(info.input.numErrors+info.runtime.numErrors)process.exitCode=1;
