const SPATIAL_KNOWLEDGE={revision:'1.0',maxAnalysisCells:180000,minimumAllySpacing:35,maximumAllySpacing:95,relocationImprovement:0.2,maxRelocations:2,rules:['优先有多条发展方向的大块可用陆地，避开小岛和被占领地包围的小口袋','强敌密度和兵力计入出生风险，弱人机不能与强国等价','给友军保留扩张距离和通路，出生预留点互相错开','仅在原版选点阶段，出现显著更优位置时有限次重新选点','开启己方保护时才组织共同目标，至少两个AI有真实接触面及足够合计兵力','保留驻军，优先夺取敌方控制的通道，避免抢占友军唯一出口']};
const spawnTerrainCache=new WeakMap();
function enemyPassageValue(g,tile){const land=g.neighbors(tile).filter(z=>g.isLand(z)&&!g.isImpassable?.(z)).length;return land<=2?1:land===3?.35:0}
function terrainForSpawn(g){
 const w=g.width(),h=g.height(),step=Math.max(2,Math.ceil(Math.sqrt(w*h/SPATIAL_KNOWLEDGE.maxAnalysisCells))),cols=Math.ceil(w/step),rows=Math.ceil(h/step),count=cols*rows;
 const cached=spawnTerrainCache.get(g);if(cached?.w===w&&cached?.h===h)return cached;
 const pass=new Uint8Array(count),tiles=new Int32Array(count);
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const i=y*cols+x,tile=g.ref(Math.min(w-1,x*step+Math.floor(step/2)),Math.min(h-1,y*step+Math.floor(step/2)));tiles[i]=tile;pass[i]=g.isLand(tile)&&!g.isImpassable?.(tile)?1:0;}
 const terrain={w,h,step,cols,rows,count,pass,tiles};spawnTerrainCache.set(g,terrain);return terrain;
}
function labelSpawnComponents(mask,cols,rows,step){
 const labels=new Int32Array(mask.length),sizes=[0],queue=new Int32Array(mask.length);let id=0;
 for(let i=0;i<mask.length;i++){if(!mask[i]||labels[i])continue;id++;let head=0,tail=1;queue[0]=i;labels[i]=id;while(head<tail){const z=queue[head++],x=z%cols;for(const n of [x>0?z-1:-1,x+1<cols?z+1:-1,z>=cols?z-cols:-1,z+cols<mask.length?z+cols:-1])if(n>=0&&mask[n]&&!labels[n]){labels[n]=id;queue[tail++]=n;}}sizes[id]=tail*step*step;}
 return{labels,sizes,largest:sizes.reduce((max,size)=>Math.max(max,size),1)};
}
async function rankSpawnCandidates(g,profile={}){
 const terrain=terrainForSpawn(g),{w,h,step,cols,rows,count,pass,tiles}=terrain,me=g.myPlayer(),mySmall=me?.smallID?.(),open=new Uint8Array(count);
 for(let i=0;i<count;i++)open[i]=pass[i]&&(!g.hasOwner(tiles[i])||mySmall!==undefined&&g.ownerID(tiles[i])===mySmall)?1:0;
 const areas=labelSpawnComponents(open,cols,rows,step),minimumArea=Math.max(250,Math.min(18000,areas.largest*.10)),spacing=Math.max(35,Math.min(95,Math.hypot(w,h)*.11)),radius=Math.max(30,Math.min(85,Math.sqrt(areas.largest)/6)),friends=new Set(profile.teammateClientIDs??[]),actors=[];
 const known=g.players().filter(p=>p.id()!==me?.id()&&p.hasSpawned()&&p.numTilesOwned()>0);
 await Promise.all(known.map(async p=>{let pos=p.nameLocation?.();if(!Number.isFinite(pos?.x)||!Number.isFinite(pos?.y)){if(typeof p.borderTiles!=='function')return;const raw=await p.borderTiles(),border=Array.isArray(raw)?raw:raw?.borderTiles??[];if(!border.length)return;const sample=border.filter((_,i)=>i%Math.max(1,Math.floor(border.length/80))===0);pos={x:sample.reduce((s,z)=>s+g.x(z),0)/sample.length,y:sample.reduce((s,z)=>s+g.y(z),0)/sample.length};}actors.push({x:pos.x,y:pos.y,friendly:friends.has(p.clientID()),strength:p.type()==='BOT'?.2:Math.max(1,Math.min(5,p.troops()/Math.max(10000,me?.troops?.()??0))),reserved:false});}));
 for(const p of profile.reservations??[]){if(!Number.isInteger(p.tile)||p.tile<0||p.tile>=w*h||p.clientID===me?.clientID())continue;actors.push({x:g.x(p.tile),y:g.y(p.tile),friendly:friends.has(p.clientID),strength:1,reserved:true});}
 const sampleFree=(x,y)=>{if(x<0||x>=w||y<0||y>=h)return false;return open[Math.min(rows-1,Math.floor(y/step))*cols+Math.min(cols-1,Math.floor(x/step))]===1;};
 const scorePoint=tile=>{
  if(!Number.isInteger(tile)||tile<0||tile>=w*h||!g.isLand(tile)||g.isImpassable?.(tile))return null;
  if(g.hasOwner(tile)&&g.ownerID(tile)!==mySmall)return null;
  const x=g.x(tile),y=g.y(tile),index=Math.floor(y/step)*cols+Math.floor(x/step),area=areas.sizes[areas.labels[index]]??0;if(area<minimumArea)return null;
  let free=0,total=0,water=0;for(let dy=-radius;dy<=radius;dy+=Math.max(6,step*2))for(let dx=-radius;dx<=radius;dx+=Math.max(6,step*2)){if(dx*dx+dy*dy>radius*radius)continue;total++;if(sampleFree(x+dx,y+dy))free++;else if(g.isValidCoord(Math.round(x+dx),Math.round(y+dy))&&g.isWater(g.ref(Math.round(x+dx),Math.round(y+dy))))water++;}
  let exits=0,reach=0;for(const [dx,dy]of[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[.707,-.707],[-.707,.707],[-.707,-.707]]){let distance=0;for(let r=step*2;r<=radius;r+=Math.max(4,step*2)){if(!sampleFree(x+dx*r,y+dy*r))break;distance=r;}reach+=distance/radius;if(distance>=radius*.45)exits++;}
  let threat=0,crowding=0,overlap=0,nearestEnemy=Infinity,nearestFriend=Infinity;
  for(const a of actors){const d=Math.hypot(a.x-x,a.y-y);if(a.friendly){nearestFriend=Math.min(nearestFriend,d);crowding+=Math.max(0,1-d/(spacing*1.8))**2*2;}else{nearestEnemy=Math.min(nearestEnemy,d);threat+=a.strength*Math.max(0,1-d/(radius*2.1*Math.sqrt(a.strength)))**2;}if(a.reserved)overlap+=Math.max(0,1-d/(spacing*1.5))*2;}
  const freeRatio=free/Math.max(1,total),coastal=water/Math.max(1,total),bottleneck=exits<3?(3-exits)*12:0;
  const score=60*Math.log1p(area)/Math.log1p(areas.largest)+freeRatio*45+exits*5+reach*3+(coastal>.05&&coastal<.4?5:0)-threat*65-crowding*80-overlap*70-bottleneck;
  return{tile,x,y,score,freeArea:area,freeRatio,exits,threat,nearestEnemy:Number.isFinite(nearestEnemy)?nearestEnemy:null,nearestFriend:Number.isFinite(nearestFriend)?nearestFriend:null,spacing};
 };
 const candidates=[],stride=Math.max(2,Math.round(14/step));for(let cy=1;cy<rows-1;cy+=stride)for(let cx=1;cx<cols-1;cx+=stride){const i=cy*cols+cx;if(!open[i])continue;const candidate=scorePoint(tiles[i]);if(candidate)candidates.push(candidate);}
 candidates.sort((a,b)=>b.score-a.score||a.tile-b.tile);const diverse=[],pool=candidates.slice(0,Math.max(100,Math.ceil(candidates.length*.35))),slot=Math.max(0,Math.min(3,profile.spawnSlot??Math.floor((profile.spawnRank??0)/4)));
 for(let i=0;i<=slot;i++){let best=null,bestScore=-Infinity;for(const c of pool){if(diverse.some(p=>p.tile===c.tile))continue;const distance=diverse.length?Math.min(...diverse.map(p=>Math.hypot(p.x-c.x,p.y-c.y))):Infinity,penalty=Number.isFinite(distance)?Math.max(0,1-distance/(spacing*1.6))*120:0,value=c.score-penalty;if(value>bestScore){bestScore=value;best=c;}}if(best)diverse.push(best);}
 const chosen=diverse.at(-1)??candidates[0],pos=me?.nameLocation?.(),current=Number.isFinite(pos?.x)&&Number.isFinite(pos?.y)?scorePoint(g.ref(Math.max(0,Math.min(w-1,Math.round(pos.x))),Math.max(0,Math.min(h-1,Math.round(pos.y))))):null;
 const improvement=chosen&&current?chosen.score-current.score:null,shouldRelocate=!!(chosen&&current&&Math.hypot(chosen.x-current.x,chosen.y-current.y)>spacing*.8&&improvement>Math.max(12,Math.abs(current.score)*SPATIAL_KNOWLEDGE.relocationImprovement));
 return{chosen,current,shouldRelocate,improvement,reason:chosen?'可用陆地 '+Math.round(chosen.freeArea)+' 格，开放方向 '+chosen.exits+'，已扣除强敌密度和邻近落点风险':'没有足够发展空间的合法候选点'};
}
async function chooseSpawn(g,publicNations=[],profile={}){const report=await rankSpawnCandidates(g,profile);profile.onDecision?.(report);return report.chosen?.tile;}
async function chooseSquadObjective(g,controlledIDs,protectedIDs){
 const mine=new Set(controlledIDs),safe=new Set(protectedIDs),allies=g.players().filter(p=>mine.has(p.clientID())&&p.hasSpawned()&&p.isAlive()),enemies=g.players().filter(p=>!safe.has(p.clientID())&&!mine.has(p.clientID())&&p.hasSpawned()&&p.isAlive()&&p.type()!=='BOT'),fronts=new Map();
 if(allies.length<2)return null;
 await Promise.all(allies.map(async p=>{const raw=await p.borderTiles(),border=Array.isArray(raw)?raw:raw?.borderTiles??[],seen=new Set();for(const tile of border.filter((_,i)=>i%Math.max(1,Math.floor(border.length/300))===0))for(const n of g.neighbors(tile)){const q=g.owner(n);if(!q.isPlayer()||!enemies.some(e=>e.id()===q.id())||p.isFriendly(q))continue;seen.add(q.id());}for(const id of seen){if(!fronts.has(id))fronts.set(id,[]);const incoming=p.incomingAttacks().reduce((s,a)=>s+a.troops,0),free=Math.max(0,p.troops()-Math.max(p.maxTroops()*.5,incoming*1.3));const budget=Math.min(free*.8,p.troops()*.35);if(budget>=100)fronts.get(id).push({clientID:p.clientID(),budget});}}));
 const plans=[];for(const q of enemies){const participants=fronts.get(q.id())??[],budget=participants.reduce((s,p)=>s+p.budget,0);if(participants.length<2||budget<q.troops()*1.5)continue;plans.push({targetID:q.id(),targetName:q.name(),participants:participants.map(p=>p.clientID),budget,targetTroops:q.troops(),score:q.numTilesOwned()/Math.max(1,g.numLandTiles())*100+participants.length*12,reason:'至少两个AI有真实接触面，合计保守进攻预算超过目标兵力1.5倍'});}return plans.sort((a,b)=>b.score-a.score||String(a.targetID).localeCompare(String(b.targetID)))[0]??null;
}



export{SPATIAL_KNOWLEDGE,rankSpawnCandidates,chooseSpawn,chooseSquadObjective,enemyPassageValue};

