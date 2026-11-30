import fs from 'node:fs';
import path from 'node:path';
import * as core from './current-native-core.mjs';
import {Ni,wi,N} from './current-native-view.mjs';
const root=path.resolve(process.env.NATIVE_ASSET_ROOT??'work/frontwars-static-cache');
globalThis.fetch=async input=>{const u=String(input),p=u.startsWith('file:')?new URL(u).pathname.replace(/^\/(?=[A-Za-z]:)/,''):path.join(root,new URL(u,'http://local/assets/').pathname.replace(/^\//,''));const real=p.endsWith('.wasm')?path.join(root,'assets','KUhgm66a.wasm'):p;if(!fs.existsSync(real))throw Error('Uncached native asset: '+real);return new Response(fs.readFileSync(real),{headers:{'Content-Type':real.endsWith('.json')?'application/json':'application/octet-stream'}})};
core.At(core.Pt('prod'));await core.Vt(fs.readFileSync(path.join(root,'assets/KUhgm66a.wasm')));
export const baselineConfig={difficulty:'Impossible',gameType:'Singleplayer',gameMode:'Free For All',gameMap:'World',gameMapSize:'Compact',economyMode:'Classic',bots:0,nations:12,gameLengthMinutes:10};
export const encode=v=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x);
export async function createNativeGame(config,gameID,extraPlayers=[],options={}){
 const clientID='LORKAN_LOCAL_AI',players=[options.primaryPlayer??{clientID,username:'Lorkan AI',name:'Lorkan AI',cosmetics:{}},...extraPlayers],info={gameID,config,players},loader=new core.lt(new core.T('../maps','42.5'));
 const run=await core.br(info,clientID,loader,()=>{}),maps=await core.an(config.gameMap,loader,undefined,{compact:config.gameMapSize==='Compact'}),cfg=await core.jt(config,null);cfg.setRules(run.rules());
 const worker={attackAveragePosition:(id,attackID)=>Promise.resolve(run.attackAveragePosition(id,attackID)),playerProfile:id=>Promise.resolve(run.playerProfile(id)),reservedNameOf:()=>undefined,playerInteraction:(id,x,y)=>Promise.resolve(run.playerActions(id,x,y)),playerBorderTiles:id=>Promise.resolve(run.playerBorderTiles(id)),playerStats:id=>Promise.resolve(run.playerStats(id)),ghostRailPaths:(type,tile)=>Promise.resolve(run.ghostRailPaths(type,tile)),transportShipSpawn:(id,tile)=>Promise.resolve(run.bestTransportShipSpawn(id,tile))};
 const view=new Ni(worker,cfg,maps,clientID,gameID,players,{});const views=new Map([[clientID,view]]);let winnerEvent=null,last=null,turn=0;
 run.callBack=packet=>{if(packet.errMsg)throw Error(packet.errMsg);if(packet.bytes){last=wi(packet.bytes);for(const v of views.values())v.update(last);if(last.updates[N.Win]?.length)winnerEvent=last.updates[N.Win][0];}};
 const game={gameView:view,worker,clientID,gameStartInfo:info,isReplay:false,isWatchOnly:()=>false,socket:{isLocal:true}};
 return {game,run,view,viewFor(id){if(!players.some(p=>p.clientID===id))throw Error('Unknown local player');if(!views.has(id)){if(turn)throw Error('Create player views before first tick');views.set(id,new Ni(worker,cfg,maps,id,gameID,players,{}));}return views.get(id)},rules:run.rules(),step(intents=[]){run.addTurn({turnNumber:turn++,intents});run.executeNextTick(true);return last},get winnerEvent(){return winnerEvent},get turn(){return turn},close(){run.free()}};
}

