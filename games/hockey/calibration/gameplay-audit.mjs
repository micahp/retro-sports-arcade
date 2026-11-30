// Browser-free interaction audit: runs real fixed-step game and records state/events.
import {createGame,addSkater,step,bladeOf,stickWorld,DT} from '../src/sim.js';
const r=v=>Number.isFinite(v)?+v.toFixed(3):null;
const d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const speed=p=>Math.hypot(p.vx,p.vz);
const still=()=>({mx:0,mz:0});
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))*180/Math.PI;
function gap(p,pk){const s=stickWorld(p),dx=s.E.x-s.H.x,dz=s.E.z-s.H.z,t=Math.max(0,Math.min(1,((pk.x-s.H.x)*dx+(pk.z-s.H.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(pk.x-s.H.x-t*dx,pk.z-s.H.z-t*dz);}
const game=(seed,motion='edges')=>createGame('lab',seed,{auto:false,penalties:false,engine:{motion,skating:'rated',roster:'neutral'}});
const sk=(S,team,at={})=>addSkater(S,team,'C',{act:'hReady',ph:0,...at});
function own(S,p){const b=bladeOf(p);Object.assign(S.puck,{owner:p,x:b.x,z:b.z,y:0,vx:p.vx,vz:p.vz,lock:0,lastTouch:p});}
function frame(S){return {t:r(S.t),puck:{x:r(S.puck.x),z:r(S.puck.z),y:r(S.puck.y),vx:r(S.puck.vx),vz:r(S.puck.vz),owner:S.puck.owner?.id??null},players:S.skaters.map(p=>({id:p.id,team:p.team,x:r(p.x),z:r(p.z),vx:r(p.vx),vz:r(p.vz),yaw:r(p.yaw),action:p.one?.name||p.act,stick:stickWorld(p),intent:p.intent?{mx:p.intent.mx,mz:p.intent.mz,check:!!p.intent.check}:null})),events:S.events.map(e=>({...e}))};}
function tick(S,input,trace){step(S,input);trace.push(frame(S));}
function movement(motion,kind){const S=game('movement',motion),p=sk(S,0,{x:-12,z:-7,vx:kind==='accel'?0:6,yaw:0});S.user=p;Object.assign(S.puck,{x:20,z:10,lock:99});let trace=[frame(S)],peak=0,aligned=null,stop=null,reverse=null,changes=0,prev=p.act;
 for(let i=0;i<120;i++){tick(S,{active:true,x:kind==='accel'?1:kind==='reverse'?-1:0,z:kind==='turn'?1:0},trace);if(p.act!==prev){changes++;prev=p.act;}if(speed(p)>1.5)peak=Math.max(peak,angle(p.yaw,Math.atan2(p.vz,p.vx)));if(aligned===null&&kind==='turn'&&p.vz>1&&Math.abs(p.vx)<.2*p.vz)aligned=S.t;if(stop===null&&speed(p)<.12&&kind!=='accel')stop=S.t;if(reverse===null&&kind==='reverse'&&p.vx<-.1)reverse=S.t;}
 return {motion,kind,peakFacingTravelErrorDeg:r(peak),alignedSec:r(aligned??NaN),stoppedSec:r(stop??NaN),reverseSec:r(reverse??NaN),finalSpeed:r(speed(p)),dx:r(p.x+12),dz:r(p.z+7),clipChanges:changes,trace};}
function poke(k,away){const S=game('poke-'+k),a=sk(S,0),b=sk(S,1,{yaw:Math.PI/3});S.user=a;b.script=still;const A=bladeOf(a),B=bladeOf(b);b.x+=A.x-B.x;b.z+=A.z-B.z;if(away)a.yaw=Math.PI;own(S,b);const bladeGap=gap(a,S.puck),bodyGap=d(a,b),puckBehind=(S.puck.x-a.x)*Math.cos(a.yaw)+(S.puck.z-a.z)*Math.sin(a.yaw)<0,trace=[frame(S)];tick(S,{active:true,shootDown:true},trace);return {away,bladeGap:r(bladeGap),bodyGap:r(bodyGap),puckBehind,loose:S.puck.owner===null,attempted:S.log.some(e=>e.type==='poke'),trace};}
function pickup(k,offset,height){const S=game('pickup-'+k),p=sk(S,0);S.user=p;const b=bladeOf(p);Object.assign(S.puck,{x:b.x,z:b.z+offset,y:height,lock:0});const bladeGap=gap(p,S.puck),trace=[frame(S)];tick(S,{active:true},trace);return {bladeGap:r(bladeGap),picked:S.puck.owner===p,trace};}
function pursuit(k,motion,velocity){const S=game('pursuit-'+k,motion),p=sk(S,0,{x:-6});S.auto=true;Object.assign(S.puck,{x:0,z:0,vx:0,vz:velocity,y:0,lock:0});let trace=[frame(S)],got=null,nearest=Infinity,body=Infinity,missed=0;for(let i=0;i<360;i++){tick(S,{},trace);if(S.puck.owner===p){got=S.t;break;}let g=gap(p,S.puck);nearest=Math.min(nearest,g);body=Math.min(body,d(p,S.puck));if(d(p,S.puck)<.5&&g>.5)missed++;}return {got:r(got??NaN),nearestBladeGap:r(nearest),nearestBodyGap:r(body),bodyNearBladeFarFrames:missed,trace};}
function carry(){const S=game('carry'),p=sk(S,0,{vx:6});S.user=p;own(S,p);let trace=[frame(S)],max=0;for(let i=0;i<120;i++){const x=S.puck.x,z=S.puck.z;tick(S,{active:true,z:1},trace);max=Math.max(max,Math.hypot((S.puck.x-x)/DT-S.puck.vx,(S.puck.z-z)/DT-S.puck.vz));}return {maxPositionVelocityDisagreement:r(max),retained:S.puck.owner===p,trace};}
const strip=({trace,...x})=>x;
export function runAudit(n=32){const moves=['legacy','edges'].flatMap(m=>['accel','coast','reverse','turn'].map(k=>movement(m,k)));
const pokes=[false,true].map(away=>{let a=Array.from({length:n},(_,k)=>poke(k,away));return {away,n,attempted:a.filter(x=>x.attempted).length,loose:a.filter(x=>x.loose).length,bladeGap:a[0].bladeGap,bodyGap:a[0].bodyGap,puckBehind:a[0].puckBehind,example:a.find(x=>x.loose)||a[0]};});
const pickups=[[0,0],[.65,0],[0,.5]].map(([offset,height])=>{let a=Array.from({length:n},(_,k)=>pickup(k,offset,height));return {offset,height,n,bladeGap:a[0].bladeGap,picked:a.filter(x=>x.picked).length,example:a.find(x=>x.picked)||a[0]};});
const chases=['legacy','edges'].flatMap(motion=>[0,3].map(velocity=>{let a=Array.from({length:8},(_,k)=>pursuit(k,motion,velocity));return {motion,velocity,n:a.length,picked:a.filter(x=>x.got!==null).length,results:a.map(strip),example:a.find(x=>x.got===null)||a[0]};}));
return {n,moves,pokes,pickups,chases,carry:carry()};}
export function summarize(a){return {n:a.n,moves:a.moves.map(strip),pokes:a.pokes.map(({example,...x})=>x),pickups:a.pickups.map(({example,...x})=>x),chases:a.chases.map(({example,...x})=>x),carry:strip(a.carry)};}
