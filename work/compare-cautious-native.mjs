import fs from 'node:fs';
import vm from 'node:vm';
import {createNativeGame,baselineConfig} from './current-native-runtime.mjs';
import {chooseSpawn} from './current-spatial-strategy.mjs';
import {N} from './current-native-view.mjs';

const total=Number(process.argv[2]??100);
const start=Number(process.argv[3]??1);
const maxTicks=6500;
const output=process.env.COMPARE_OUT??'outputs/cautious-medium-comparison.jsonl';
const teamMode=process.env.COMPARE_TEAM==='1';
const difficulty=process.env.COMPARE_DIFFICULTY??'Medium';
const aiCount=Number(process.env.COMPARE_AI_COUNT??10);
const allCautious=process.env.COMPARE_ALL_CAUTIOUS==='1';
const protectOwner=process.env.COMPARE_PROTECT_OWNER==='1';
const basicHost=process.env.COMPARE_HOST_BASIC==='1';
if(!Number.isInteger(aiCount)||aiCount<1||aiCount>25)throw Error('COMPARE_AI_COUNT must be 1-25');
const source=fs.readFileSync(process.env.COMPARE_EXTENSION_SOURCE??'outputs/Lorkan1-open-source/extension/native-bridge.js','utf8');
let now=Date.UTC(2026,10,23,12);
class GameDate extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
const encode=value=>JSON.stringify(value,(_,v)=>typeof v==='bigint'?String(v):v);

async function oneGame(index){
 const seed=`LORKAN-CAUTIOUS-MEDIUM-${String(index).padStart(3,'0')}`;
 const cautiousFirst=index%2===1;
 const players=Array.from({length:aiCount},(_,i)=>({clientID:`TESTAI${String(i+1).padStart(3,'0')}`,username:`LorkanGuestAI${i+1}`,cosmetics:{}}));
 const config={...baselineConfig,gameType:'Private',difficulty,bots:30,nations:10,gameLengthMinutes:10};
 const ctx=await createNativeGame(config,seed,players);
 const views=players.map(p=>ctx.viewFor(p.clientID));
 const queue=[],controllers=[],bus=[],observedUnits=new Map();
 now=Date.UTC(2026,10,23,12);
 try{
  ctx.step();
  const hostTile=await chooseSpawn(ctx.view);
  ctx.step([{type:'spawn',tile:hostTile,clientID:ctx.game.clientID}]);
  for(let i=0;i<4;i++)ctx.step();
  for(let role=1;role<=aiCount;role++){
   const cautious=allCautious||(cautiousFirst?role<=5:role>5);
   const listeners={},timers=[],store=new Map(),counts={},live={status:null,guardInterventions:0,initialDistance:null};
   const game={...ctx.game,clientID:players[role-1].clientID,gameView:views[role-1],initialized:true,lobby:{gameID:seed},socket:{isLocal:false,send(packet){if(packet.type==='ping')return;queue.push(packet.intent);counts[packet.intent.type]=(counts[packet.intent.type]??0)+1;if(packet.intent.unit)counts[packet.intent.type+':'+packet.intent.unit]=(counts[packet.intent.type+':'+packet.intent.unit]??0)+1;}}};
   const settings={getSession:()=>null,setSession(){},markSessionStarted(){},getCreatingLobby(){}};
   const location={href:`https://frontwars.io/?game=${seed}&lorkanRole=${role}${cautious?'&lorkanVariant=cautious':''}`,origin:'https://frontwars.io'};
   const cohort=players.filter((_,i)=>allCautious||(cautiousFirst?i<5:i>=5)===cautious).map(p=>p.clientID);
   const window={__lorkanGuestBootstrap:{ready:true,room:seed,role,guestID:`guest-${role}`},addEventListener:(name,fn)=>listeners[name]=fn,postMessage(data){if(data?.source==='lorkan-private05-status'){live.status=data;live.guardInterventions=Math.max(live.guardInterventions,data.guardOwner?.interventions??0)}if(process.env.COMPARE_DEBUG==='1'&&role===1&&data?.source==='lorkan-private05-status')console.error('STATUS_DEBUG '+encode({reason:data.reason,enabled:data.enabled,stage:data.initStage,health:data.controllerHealth,compat:data.clientCompatibility}));}};
   const document={querySelectorAll:()=>[{src:'https://frontwars.io/assets/CeqeFc1j.js'}],documentElement:{append(){}},createElement:()=>({style:{},remove(){}})};
   const context=vm.createContext({window,document,location,URL,Date:GameDate,Map,Set,WeakMap,Promise,Error,Int32Array,Uint8Array,Math,Number,BigInt,sessionStorage:{getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)},crypto:{randomUUID:()=>`${seed}-tab${role}`},BroadcastChannel:class{constructor(){this.cautious=cautious;bus.push(this)}postMessage(data){for(const channel of bus)if(channel!==this&&(!teamMode||channel.cautious===this.cautious))channel.onmessage?.({data})}},setInterval:fn=>timers.push(fn),setTimeout,clearTimeout});
   new vm.Script(source,{importModuleDynamically:async spec=>{const module=spec.endsWith('rQRgbkBy.js')?new vm.SyntheticModule(['Ut','I','G'],function(){this.setExport('Ut',settings);this.setExport('I',{getState:()=>({user:null,accessToken:null})});this.setExport('G',()=>`guest-${role}`)},{context}):new vm.SyntheticModule(['kr'],function(){this.setExport('kr',()=>game)},{context});await module.link(()=>{});await module.evaluate();return module;}}).runInContext(context);
   for(let i=0;i<20;i++)await new Promise(resolve=>setImmediate(resolve));
   const fire=data=>listeners.message({source:window,origin:location.origin,data:{source:'lorkan-private05-control',room:seed,...data}});
    fire({action:'protection',protection:{protectSquad:teamMode,protectOwner,ownerClientID:ctx.game.clientID,managedClientIDs:teamMode?cohort:players.map(p=>p.clientID)}});
   fire({action:'start',confirmedOwnFive:true});
    if(process.env.COMPARE_DEBUG==='1')console.error('CONTROL_DEBUG '+encode({role,armed:window.__lorkanPrivateRoute053,listener:!!listeners.message,status:window.__lorkanPrivate05?.status?.()}));
    controllers.push({role,cautious,game,timers,counts,live});
  }
   let auditedWarship=false,ownerEliminatedTick=null,hostAttacks=0;
   const opponentEvidence=new Map(),ownerThreats=new Map();
  for(let tick=0;tick<maxTicks;tick++){
   now=Date.UTC(2026,10,23,12)+ctx.view.ticks()*100;
   if(tick%10===0){const host={kind:'peer',room:seed,role:0,armed:false,clientID:ctx.game.clientID,tabID:'host',at:now};for(const channel of bus)channel.onmessage?.({data:host});await Promise.all(controllers.map(c=>c.timers[0]()));}
   if(tick%10===0){const ownerPos=ctx.view.myPlayer().nameLocation?.();if(Number.isFinite(ownerPos?.x)&&Number.isFinite(ownerPos?.y))for(const c of controllers){if(c.live.initialDistance!==null)continue;const ai=c.game.gameView.myPlayer(),pos=ai?.nameLocation?.();if(ai?.hasSpawned()&&Number.isFinite(pos?.x)&&Number.isFinite(pos?.y))c.live.initialDistance=Math.round(Math.hypot(pos.x-ownerPos.x,pos.y-ownerPos.y));}}
   if(basicHost&&tick%20===0){const owner=ctx.view.myPlayer();if(owner.isAlive()&&owner.hasSpawned()&&owner.troops()>500&&!owner.outgoingAttacks().some(a=>a.targetID===0&&!a.retreating)){const rawBorder=await owner.borderTiles(),border=Array.isArray(rawBorder)?rawBorder:rawBorder?.borderTiles??[],neighbors=new Map();let open=null;for(const b of border){for(const tile of ctx.view.neighbors(b)){if(!ctx.view.isLand(tile)||ctx.view.isImpassable?.(tile)||ctx.view.ownerID(tile)===owner.smallID())continue;const q=ctx.view.owner(tile);if(!q.isPlayer()){open??=tile;continue}if(q.isAlive()&&!owner.isFriendly(q)&&!neighbors.has(q.id()))neighbors.set(q.id(),{q,tile})}}const target=open===null?[...neighbors.values()].filter(x=>owner.troops()>=x.q.troops()*1.8).sort((a,b)=>a.q.troops()-b.q.troops())[0]:null,tile=open??target?.tile;if(tile!=null){const actions=await owner.actions(tile);if(actions.canAttack){queue.push({type:'attack',targetID:target?.q.id()??null,troops:Math.floor(owner.troops()*(target ? .5 : .3)),clientID:ctx.game.clientID});hostAttacks++}}}}
   if(process.env.AUDIT_WARSHIP==='1'&&!auditedWarship){const intent=queue.find(x=>x.type==='build_unit'&&x.unit==='Warship');if(intent){const controller=controllers.find(c=>c.game.clientID===intent.clientID),view=controller?.game.gameView,p=view?.myPlayer(),actions=await p?.actions(intent.tile);console.error('WARSHIP_AUDIT '+encode({tick:view?.ticks(),intent,water:view?.isWater(intent.tile),ownerID:view?.ownerID(intent.tile),smallID:p?.smallID(),ports:p?.units('Port').length,gold:String(p?.gold()),action:actions?.buildableUnits?.find(x=>x.type==='Warship')}));auditedWarship=true;}}
   const update=ctx.step(queue.splice(0));
   if(tick%100===0){for(const opponent of ctx.view.players().filter(p=>p.isAlive()&&!players.some(x=>x.clientID===p.clientID())&&p.clientID()!==ctx.game.clientID)){let evidence=opponentEvidence.get(opponent.id());if(!evidence){evidence={name:opponent.name(),attacks:new Set(),landAt1000:null,peakLand:0,peakTroops:0};opponentEvidence.set(opponent.id(),evidence)}for(const attack of opponent.outgoingAttacks())evidence.attacks.add(attack.id);if(ctx.view.ticks()>=1000&&evidence.landAt1000===null)evidence.landAt1000=opponent.numTilesOwned();evidence.peakLand=Math.max(evidence.peakLand,opponent.numTilesOwned());evidence.peakTroops=Math.max(evidence.peakTroops,opponent.troops());}}
   for(const attack of ctx.view.myPlayer().incomingAttacks())ownerThreats.set(attack.attackerID,(ownerThreats.get(attack.attackerID)??0)+1);
   if(ownerEliminatedTick===null&&ctx.view.myPlayer().hasSpawned()&&!ctx.view.myPlayer().isAlive())ownerEliminatedTick=ctx.view.ticks();
   for(const unit of update?.updates?.[N.Unit]??[])observedUnits.set(unit.id,{ownerID:unit.ownerID,type:unit.unitType});
   if(ctx.winnerEvent)break;
  }
  const winner=ctx.winnerEvent?.winnerDisplayName??null;
  const managedIDs=new Set(players.map(p=>p.clientID));
  const topOpponents=ctx.view.players().filter(p=>p.isAlive()&&!managedIDs.has(p.clientID())&&p.clientID()!==ctx.game.clientID).sort((a,b)=>b.numTilesOwned()-a.numTilesOwned()).slice(0,5).map(p=>({name:p.name(),kind:p.type(),land:p.numTilesOwned(),troops:p.troops(),gold:String(p.gold()),cities:p.units('City').length,factories:p.units('Factory').length,defenses:p.units('Defense Post').length,sams:p.units('SAM Launcher').length,warships:p.units('Warship').length,nukes:p.units('Atom Bomb','Hydrogen Bomb','MIRV').length,observedAttacks:opponentEvidence.get(p.id())?.attacks.size??0,landAt1000:opponentEvidence.get(p.id())?.landAt1000??null,peakTroops:opponentEvidence.get(p.id())?.peakTroops??0}));
  const winningController=controllers.find(c=>players[c.role-1].username===winner);
  const metrics=type=>{const selected=controllers.filter(c=>c.cautious===type),sum=key=>selected.reduce((n,c)=>n+(c.counts[key]??0),0),owners=new Set(selected.map(c=>c.game.gameView.myPlayer().smallID())),accepted=type=>[...observedUnits.values()].filter(u=>u.type===type&&owners.has(u.ownerID)).length;return{alive:selected.filter(c=>c.game.gameView.myPlayer().isAlive()).length,tiles:selected.reduce((n,c)=>n+c.game.gameView.myPlayer().numTilesOwned(),0),guardInterventions:selected.reduce((n,c)=>n+c.live.guardInterventions,0),attacks:sum('attack'),boats:sum('boat'),builds:sum('build_unit'),warships:sum('build_unit:Warship'),defenses:sum('build_unit:Defense Post'),sams:sum('build_unit:SAM Launcher'),silos:sum('build_unit:Missile Silo'),nukes:sum('build_unit:Atom Bomb')+sum('build_unit:Hydrogen Bomb')+sum('build_unit:MIRV'),acceptedWarships:accepted('Warship'),endWarships:selected.reduce((n,c)=>n+c.game.gameView.myPlayer().units('Warship').length,0),acceptedDefenses:accepted('Defense Post'),acceptedSAMs:accepted('SAM Launcher'),acceptedSilos:accepted('Missile Silo'),acceptedNukes:accepted('Atom Bomb')+accepted('Hydrogen Bomb')+accepted('MIRV'),spawned:selected.filter(c=>(c.counts.spawn??0)>0).length};};
  return{index,seed,difficulty,teamMode,protectOwner,basicHost,hostAttacks,bodyguardDistances:controllers.map(c=>({role:c.role,distance:c.live.initialDistance})),ownerAlive:ctx.view.myPlayer().isAlive(),ownerEliminatedTick,ownerTiles:ctx.view.myPlayer().numTilesOwned(),ownerThreats:[...ownerThreats.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([smallID,ticks])=>({name:ctx.view.players().find(p=>p.smallID()===smallID)?.name()??String(smallID),ticks})),winner,winningGroup:winningController?(winningController.cautious?'cautious':'baseline'):'other-or-none',completed:!!ctx.winnerEvent,ticks:ctx.view.ticks(),cautious:metrics(true),baseline:metrics(false),topOpponents,observedUnitTypes:[...new Set([...observedUnits.values()].map(u=>u.type))]};
 }finally{ctx.close();}
}

for(let index=start;index<start+total;index++){
 const began=Date.now();
 try{const result=await oneGame(index);result.elapsedMs=Date.now()-began;fs.appendFileSync(output,encode(result)+'\n');console.log(encode(result));}
 catch(error){const result={index,error:String(error?.stack??error)};fs.appendFileSync(output,encode(result)+'\n');console.error(encode(result));}
 global.gc?.();
}

