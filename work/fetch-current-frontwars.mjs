import fs from 'node:fs';
import path from 'node:path';

const origin='https://frontwars.io';
const root=path.resolve(process.env.NATIVE_ASSET_ROOT??'work/frontwars-static-cache');
const assetDir=path.join(root,'assets');
const mapDir=path.join(root,'maps','world');
fs.mkdirSync(assetDir,{recursive:true});fs.mkdirSync(mapDir,{recursive:true});
async function get(relative){const url=new URL(relative,origin);if(url.origin!==origin)throw Error('Unexpected asset origin');const response=await fetch(url,{headers:{'User-Agent':'Lorkan1-native-evaluation/1.0'}});if(!response.ok)throw Error(`${url.pathname}: HTTP ${response.status}`);return new Uint8Array(await response.arrayBuffer());}
const text=bytes=>new TextDecoder().decode(bytes);
const html=text(await get('/'));
const entry=html.match(/<script[^>]*type=["']module["'][^>]*src=["'](\/assets\/[^"']+\.js)["']/)?.[1]??html.match(/\/assets\/[A-Za-z0-9_-]+\.js/)?.[0];
if(!entry)throw Error('Current game entry script not found');
const entrySource=text(await get(entry));
const candidates=[...new Set([...entrySource.matchAll(/\.\/([A-Za-z0-9_-]+\.js)/g)].map(x=>x[1]))];
let clientSource=null,clientName=null;
for(const name of candidates.slice(0,80)){const source=text(await get('/assets/'+name));if(source.includes('playerBorderTiles(this.id())')&&source.includes('new Worker')){clientSource=source;clientName=name;break;}}
if(!clientSource)throw Error('Current native client chunk not found');
const workerName=clientSource.match(/new Worker\(new URL\(new URL\(`([^`]+\.js)`/)?.[1];
if(!workerName)throw Error('Current worker chunk not found');
const workerSource=text(await get('/assets/'+workerName));
const wasmName=workerSource.match(/new URL\(`([^`]+\.wasm)`/)?.[1];
if(!wasmName)throw Error('Current WASM asset not found');
const imports=[...clientSource.matchAll(/import\{[^}]+\}from"\.\/([A-Za-z0-9_-]+\.js)"/g)].map(x=>x[1]);
let sharedSource=null,sharedName=null;
for(const name of imports){const source=text(await get('/assets/'+name));if(source.includes('TransportShip=`Transport`')&&source.includes('FakeHuman=`FAKEHUMAN`')){sharedSource=source;sharedName=name;break;}}
if(!sharedSource)throw Error('Current game enums chunk not found');
for(const [name,bytes] of [['entry.js',new TextEncoder().encode(entrySource)],['client.js',new TextEncoder().encode(clientSource)],['worker.js',new TextEncoder().encode(workerSource)],['shared.js',new TextEncoder().encode(sharedSource)],['engine.wasm',await get('/assets/'+wasmName)]])fs.writeFileSync(path.join(assetDir,name),bytes);
for(const name of ['manifest.json','map.bin','mini_map.bin'])fs.writeFileSync(path.join(mapDir,name),await get('/maps/world/'+name));
fs.writeFileSync(path.join(root,'asset-manifest.json'),JSON.stringify({entry,clientName,workerName,sharedName,wasmName,downloadedAt:new Date().toISOString()},null,2));
console.log(JSON.stringify({entry,clientName,workerName,sharedName,wasmName}));

