// node games/hockey/calibration/run-gameplay-audit.mjs [output-directory]
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {runAudit,summarize} from './gameplay-audit.mjs';
const dir=process.argv[2]||'gameplay-audit-output';mkdirSync(dir,{recursive:true});
const a=runAudit(),s=summarize(a);writeFileSync(join(dir,'summary.json'),JSON.stringify(s,null,2));writeFileSync(join(dir,'traces.json'),JSON.stringify(a));console.log(JSON.stringify(s,null,2));
// SVG trajectory contact sheet: engine coordinates, not fabricated animations.
const cases=[...a.moves.map(x=>[x.motion+' '+x.kind,x.trace]),...a.pokes.map(x=>['poke facing '+(x.away?'away':'toward'),x.example.trace]),...a.chases.map(x=>[x.motion+' chase '+x.velocity+' m/s',x.example.trace]),['carry turn',a.carry.trace]];
const W=300,H=200,colors=['#2166ac','#b2182b'];let svg='<svg xmlns="http://www.w3.org/2000/svg" width="900" height="'+Math.ceil(cases.length/3)*H+'" viewBox="0 0 900 '+Math.ceil(cases.length/3)*H+'"><rect width="100%" height="100%" fill="white"/>';
for(let k=0;k<cases.length;k++){const [name,t]=cases[k],ox=k%3*W,oy=Math.floor(k/3)*H,points=t.flatMap(f=>[f.puck,...f.players,...f.players.map(p=>p.stick.C)]),xs=points.map(p=>p.x),zs=points.map(p=>p.z),x0=Math.min(...xs)-1,x1=Math.max(...xs)+1,z0=Math.min(...zs)-1,z1=Math.max(...zs)+1,scale=Math.min(260/(x1-x0),145/(z1-z0)),X=p=>ox+20+(p.x-x0)*scale,Y=p=>oy+32+(p.z-z0)*scale;
svg+='<rect x="'+ox+'" y="'+oy+'" width="300" height="200" fill="none" stroke="#bbb"/><text x="'+(ox+10)+'" y="'+(oy+18)+'" font-family="sans-serif" font-size="13">'+name+'</text>';
function path(ps,c,dash=''){svg+='<polyline points="'+ps.map(p=>X(p)+','+Y(p)).join(' ')+'" fill="none" stroke="'+c+'" stroke-width="1.5" '+dash+'/>';}
path(t.map(f=>f.puck),'#111');for(const p of t[0].players){const q=t.map(f=>f.players.find(x=>x.id===p.id)).filter(Boolean);path(q,colors[p.team]);path(q.map(x=>x.stick.C),colors[p.team],'stroke-dasharray="3 3"');}
for(const f of t.filter((_,i)=>i===0||i===t.length-1||i%30===0)){for(const p of f.players){svg+='<circle cx="'+X(p)+'" cy="'+Y(p)+'" r="3" fill="'+colors[p.team]+'"/>';path([p.stick.H,p.stick.E],colors[p.team]);}svg+='<circle cx="'+X(f.puck)+'" cy="'+Y(f.puck)+'" r="2" fill="black"/>';}
svg+='<text x="'+(ox+10)+'" y="'+(oy+190)+'" font-family="sans-serif" font-size="10">solid: body/puck; dashed: blade contact · 0.5 s markers</text>';}
writeFileSync(join(dir,'trajectories.svg'),svg+'</svg>');
