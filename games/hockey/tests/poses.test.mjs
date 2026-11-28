import { HOCKEY, poseAt } from '../src/poses.js';
import { gripPoint } from '../../shared/rig/ik.js';
import { gripErrors, STICK_SPEC } from '../../shared/stick/rigid-stick.js';
let n=0,fall=0,fb=0,max=0;
for(const [name,a] of Object.entries(HOCKEY))for(let i=0;i<a.frames;i++){
 const {pose,J,stick:s,g}=poseAt(name,a.dur*(a.loop?i/a.frames:a.frames===1?0:i/(a.frames-1)));
 const L=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
 if(Math.abs(L(s.T,s.H)-STICK_SPEC.shaft)>1e-8||Math.abs(L(s.H,s.E)-STICK_SPEC.blade)>1e-8)throw Error(name+' rigid length');
 if(Math.min(s.H[1],s.E[1],s.T[1])<g-.005)throw Error(name+' ice penetration');
 const err=Math.max(0,...Object.values(gripErrors(pose,s)));if(err>.03)throw Error(name+' disconnected grip '+err);
 if(['hReady','hGlide','hSkate','hBack','hTurnL','hTurnR','hStopL','hStopR'].includes(name)){
  const F=[J.chest.R[0],J.chest.R[3],J.chest.R[6]];
  for(const side of ['L','R']){
   const grip=gripPoint(J,side),front=grip.reduce((sum,v,j)=>sum+(v-J.chest.p[j])*F[j],0);
   if(front<.08||grip[0]<J.pelvis.p[0]+.10)throw Error(name+' grip behind torso: '+front);
  }
 }
 max=Math.max(max,err);n++;if(s.fallback)fb++;if(s.mode==='released')fall++;
}
if(fb)throw Error('unexpected grounded fallbacks: '+fb);
console.log('PASS '+n+' frames, max grip '+max.toFixed(4)+' m; fallback '+fb+'; released '+fall);

const locomotion=['hReady','hGlide','hSkate','hBack','hTurnL','hTurnR','hStopL','hStopR','hBrake'];
const base=poseAt('hReady',0);
const flat=(s,g)=>[...s.T.map((v,i)=>i===1?v-g:v),...s.H.map((v,i)=>i===1?v-g:v),...s.E.map((v,i)=>i===1?v-g:v)];
const reference=flat(base.stick,base.g);
let checked=0;
for(const name of locomotion){
 const a=HOCKEY[name];
 for(let i=0;i<a.frames;i++){
  const r=poseAt(name,a.dur*(a.loop?i/a.frames:a.frames===1?0:i/(a.frames-1)));
  if(flat(r.stick,r.g).some((v,j)=>Math.abs(v-reference[j])>1e-9))throw Error(name+' unexpected stick rotation/translation');
  checked++;
 }
}
for(const name of ['hShoot','hSlap','hPass']){
 const a=HOCKEY[name],r=poseAt(name,a.dur*a.release);
 if(flat(r.stick,r.g).some((v,j)=>Math.abs(v-reference[j])>1e-9))throw Error(name+' release is not at the neutral contact');
}
console.log('PASS '+checked+' locomotion frames: fixed stick across clips; all shot/pass release frames use same contact');

for(const name of ['hShoot','hSlap','hPass','hCheck']){
 const a=HOCKEY[name];
 for(const t of [0,a.dur]){
  const r=poseAt(name,t);
  if(flat(r.stick,r.g).some((v,j)=>Math.abs(v-reference[j])>1e-9))throw Error(name+' abrupt stick transition at '+t);
 }
}
console.log('PASS authored actions begin and end in locomotion stick geometry');
