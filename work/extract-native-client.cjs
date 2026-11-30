// Generate the local native test adapter from locally downloaded public game code.
// This file carries no bundled game code or map assets.
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(process.env.NATIVE_ASSET_ROOT??'work/frontwars-static-cache');
const output=path.resolve(process.env.NATIVE_OUTPUT_DIR??'work');
const read=name=>fs.readFileSync(path.join(root,'assets',name),'utf8');
const segment=(text,start,end)=>{const a=text.indexOf(start),b=text.indexOf(end,a+start.length);if(a<0||b<0||b<=a)throw Error(`Unsupported game bundle: ${start} / ${end}`);return text.slice(a,b)};
const worker=read('B3OmhgBB.js');
const core=segment(worker,'var e=Object.create','const J=self')+'\nexport {hr,Vt,lt,T,At,Pt,sn,ut,an,jt,g,x,m};\n';
const client=read('CCKcFdcI.js'),main=read('CeqeFc1j.js');
const enums=segment(main,'var b1=','function C1(').replace('var b1=','var N=');
const view=segment(client,'var mi=','},Pi=class')+'};';
const stubs="import {g as k,x as ue,m as me} from './current-native-core.mjs';const Ie={Engine:'Engine',Carriage:'Carriage'};const nt=[],ot=['Atom Bomb','Hydrogen Bomb','MIRV','MIRV Warhead'];const g=class{anonymousNames(){return false}},D=x=>x;const cr=class{constructor(){}toHex(){return '#777777'}brightness(){return .5}};";
fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(path.join(output,'current-native-core.mjs'),core);
fs.writeFileSync(path.join(output,'current-native-view.mjs'),stubs+enums+view+'\nMi.prototype.applyColors=function(){};export {Ni,wi,N};\n');
console.log(JSON.stringify({generated:true,coreBytes:core.length,viewBytes:view.length}));

