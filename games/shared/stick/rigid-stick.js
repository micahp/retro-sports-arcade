// Rigid stick and IK attachment; body-space metres, +x forward +y up +z right.
import { fk } from '../../hockey/vendor/stack/skeleton.js';
import { solveArms, gripPoint } from '../rig/ik.js';
export const STICK_SPEC=Object.freeze({shaft:1.52,blade:.30,top:.06,bottom:.36,lie:40*Math.PI/180,puckRadius:.0381,halfBlade:.006});
const S=STICK_SPEC,D=Math.PI/180,sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,s)=>a.map(x=>x*s),len=a=>Math.hypot(...a),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),unit=a=>mul(a,1/(len(a)||1));
export function solveStick(pose,heel,g,opts={}){
 const J=fk(pose),goalie=!!opts.goalie,topSide=goalie?'R':opts.handed==='L'?'R':'L',other=topSide==='L'?'R':'L',old=gripPoint(J,topSide),low=gripPoint(J,other),theta=S.lie;
 let best=null;
 function attempt(H,U,V){
  const T=add(H,mul(U,S.shaft)),E=add(H,mul(V,S.blade));
  if(Math.min(H[1],E[1],T[1])<g-.004)return;
  const targets={[topSide]:add(T,mul(U,-(goalie?S.bottom:S.top)))};
  if(!goalie)targets[other]=add(T,mul(U,-S.bottom));
  const forward=[J.chest.R[0],J.chest.R[3],J.chest.R[6]];
  if(!goalie && !opts.fall && heel[1]-g<=.085 && Object.values(targets).some(t=>dot(sub(t,J.chest.p),forward)<.10 || t[0]<J.pelvis.p[0]+.12))return;
  const r=solveArms(pose,targets,{stay:.008,iters:20}),error=Math.max(...Object.values(r.residual)),score=error+len(sub(H,heel))*.025+len(sub(targets[topSide],old))*.008;
  if(!best||score<best.score)best={score,error,pose:r.pose,T,H,E,targets,mode:'held'};
 }
 function grounded(H){
  if(goalie||opts.fall||heel[1]-g>.085){
   const base=Math.atan2(H[2]-J.pelvis.p[2],H[0]-J.pelvis.p[0]);
   for(const yaw of [0,20,-20,40,-40,65,-65,90,-90]){
    const a=base+yaw*D,V=[Math.cos(a),0,Math.sin(a)],side=[-V[2],0,V[0]];
    for(const roll of [0,20,-20,40,-40,60,-60,75,-75]){
     const U=add(mul(V,-Math.sin(theta)),add([0,Math.cos(theta)*Math.cos(roll*D),0],mul(side,Math.cos(theta)*Math.sin(roll*D))));
     attempt(H,U,V);if(best?.error<.009)return;
    }
   }return;
  }
  const forward=[J.chest.R[0],J.chest.R[3],J.chest.R[6]],sign=topSide==='L'?1:-1;
  const candidates=[];
  for(const dx of [0,.12,.24,.36,-.12])for(const z of [.60,.45,.75,.9,.3])for(const yaw of [60,75,45,90,30,105])for(const roll of [0,20,-20,35,-35]){
   const heel2=[Math.max(.8,H[0])+dx,H[1],sign*z];
   const a=sign*yaw*D,V=[Math.cos(a),0,Math.sin(a)],side=[-V[2],0,V[0]];
   const U=add(mul(V,-Math.sin(theta)),add([0,Math.cos(theta)*Math.cos(roll*D),0],mul(side,Math.cos(theta)*Math.sin(roll*D))));
   const top=add(heel2,mul(U,S.shaft-S.top)),bot=add(heel2,mul(U,S.shaft-S.bottom));
   if([top,bot].some(t=>dot(sub(t,J.chest.p),forward)<.10||t[0]<J.pelvis.p[0]+.12))continue;
   if(len(sub(top,J['sh'+topSide].p))>.595||len(sub(bot,J['sh'+other].p))>.595)continue;
   const wantTop=[J.chest.p[0]+.25,J.chest.p[1]-.12,-sign*.18],wantBot=[J.chest.p[0]+.38,J.chest.p[1]-.32,sign*.15];
   const score=len(sub(top,wantTop))+len(sub(bot,wantBot))+.25*len(sub(heel2,H));
   candidates.push({heel2,U,V,score});
  }
  candidates.sort((a,b)=>a.score-b.score);
  for(const q of candidates.slice(0,25)){attempt(q.heel2,q.U,q.V);if(best?.error<.012)return;}
 }
 if(opts.drop){const H=[.85,g+.035,.35],U=[-1,0,0],V=[Math.sin(theta),0,Math.cos(theta)];return {pose,T:add(H,mul(U,S.shaft)),H,E:add(H,mul(V,S.blade)),targets:{},error:0,mode:'released',fallback:false};}
 if(heel[1]-g<=.085)grounded(heel);
 else {
  // Rotate the rigid prop about a reachable grip, not about an unreachable blade target.
  grounded([.85,g+.035,.25]);
  const carry=best;best=null;
  if(carry&&carry.error<=.03){
   const grip=goalie?S.bottom:S.top,anchor=carry.targets[topSide],reach=S.shaft-grip;
   const tilt=Math.acos(Math.max(-.8,Math.min(.77,(anchor[1]-heel[1])/reach)));
   const base=Math.atan2(carry.H[2]-anchor[2],carry.H[0]-anchor[0]);
   const target=Math.atan2(heel[2]-anchor[2],heel[0]-anchor[0]);
   const delta=Math.atan2(Math.sin(target-base),Math.cos(target-base));
   for(const scale of [1,.8,.6,.4,.2,0]){
    const az=base+delta*scale;
    for(const th of [tilt,theta+(tilt-theta)*.8,theta+(tilt-theta)*.6,theta]){
     const d=[Math.cos(az)*Math.sin(th),-Math.cos(th),Math.sin(az)*Math.sin(th)];
     const v=[Math.cos(az)*Math.cos(th),Math.sin(th),Math.sin(az)*Math.cos(th)];
     const H=add(anchor,mul(d,reach)),V=add(mul(d,Math.sin(theta)),mul(v,Math.cos(theta)));
     attempt(H,mul(d,-1),V);
     if(best?.error<.009)break;
    }
    if(best?.error<.009)break;
   }
  }
 }
 let fallback=false;
 if(!best||best.error>.03){fallback=true;best=null;for(const H of [[.85,g+.035,.25],[.65,g+.035,.4],[.55,g+.035,.2],[.35,g+.035,.5]]){grounded(H);if(best?.error<=.03)break;}}
 if(!best||best.error>.03)throw Error('unreachable hockey stick grip: '+(best?.error??'no candidate'));
 return {...best,fallback};
}
export function stickContact(r){const d=unit(sub(r.E,r.H));let n=unit([d[2],0,-d[0]]);if(n[0]<0)n=mul(n,-1);return add(add(r.H,mul(sub(r.E,r.H),.55)),mul(n,S.puckRadius+S.halfBlade));}
export function gripErrors(pose,stick){const J=fk(pose);return Object.fromEntries(Object.entries(stick.targets).map(([side,target])=>[side,len(sub(gripPoint(J,side),target))]));}

// Authored equipment tracks [phase, yaw degrees, elevation degrees].
// IK attaches hands to the track, never selects the stick orientation.
const TRACKS=Object.freeze({
 wrist:[[0,0,0],[.40,18,3],[.625,0,0],[.82,-20,16],[1,0,0]],
 slap:[[0,0,0],[.42,38,32],[.65,0,0],[.84,-28,26],[1,0,0]],
 pass:[[0,0,0],[.38,15,0],[.60,0,0],[.80,-12,5],[1,0,0]],
 check:[[0,0,0],[.50,10,10],[1,0,0]],
});
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function rotate(v,axis,t){return add(add(mul(v,Math.cos(t)),mul(cross(axis,v),Math.sin(t))),mul(axis,dot(axis,v)*(1-Math.cos(t))));}
function sampleTrack(name,t){
 const track=TRACKS[name];if(!track)return [0,0];
 let i=0;while(i<track.length-2&&t>track[i+1][0])i++;
 const [a,y,p]=track[i],[b,Y,P]=track[i+1],k=Math.max(0,Math.min(1,(t-a)/(b-a))),u=k*k*(3-2*k);
 return [y+(Y-y)*u,p+(P-p)*u];
}
export function authoredSkaterPose(pose,action,phase){
 const [yaw]=sampleTrack(action,phase);
 return {...pose,root:{...pose.root,pitch:24*D,roll:pose.root.roll*.4},
  spine:[6*D,0,0],chest:[4*D,0,-pose.root.yaw+yaw*.22*D],
  shL:[35*D,24*D,0],shR:[35*D,24*D,0],elL:70*D,elR:55*D,wrL:[0,0],wrR:[0,0]};
}
// Fixed neutral forehand, unchanged between skating clips. All deliberate
// actions rotate the shaft and blade together about the authored upper grip.
export function solveAuthoredStick(pose,g,action,phase){
 const yaw=95*D,roll=30*D,V0=[Math.cos(yaw),0,Math.sin(yaw)],side=[-V0[2],0,V0[0]];
 const U0=add(mul(V0,-Math.sin(S.lie)),add([0,Math.cos(S.lie)*Math.cos(roll),0],mul(side,Math.cos(S.lie)*Math.sin(roll))));
 const [heading,elevation]=sampleTrack(action,phase),axis=unit([-U0[2],0,U0[0]]);
 const transform=v=>rotate(rotate(v,axis,-elevation*D),[0,1,0],-heading*D);
 const U=transform(U0),V=transform(V0);
 const baseHeel=[.75,g+.035,.85],anchor=add(baseHeel,mul(U0,S.shaft-S.top));
 let H=sub(anchor,mul(U,S.shaft-S.top)),E=add(H,mul(V,S.blade));
 const lift=Math.max(0,g+.035-Math.min(H[1],E[1]));
 H=add(H,[0,lift,0]);E=add(E,[0,lift,0]);
 const T=add(H,mul(U,S.shaft)),targets={L:add(T,mul(U,-S.top)),R:add(T,mul(U,-S.bottom))};
 const r=solveArms(pose,targets,{stay:.008,iters:20}),error=Math.max(...Object.values(r.residual));
 if(error>.03)throw Error('unreachable authored skater grip: '+error);
 return {pose:r.pose,T,H,E,targets,error,mode:'held',fallback:false};
}
