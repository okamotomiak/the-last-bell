// Mages against so many of a kind, eight battles: node --experimental-strip-types tests/mountain.lab.ts <mages> <kind> <how many> [metres away]
import { stage } from './reinforce.lab.ts';
const M='mountainMage' as any, seeds=8; const [n,foe,k,z]=[+process.argv[2],process.argv[3],+process.argv[4],+(process.argv[5]??14)];
let win=0,left=0,rocks=0,hits=0;for(let i=0;i<seeds;i++){const g=stage(null,Array.from({length:n},(_,j)=>[M,j*1.6-n*.8,-4] as any),{seed:i*7+3} as any);for(let j=0;j<k;j++)g.us.recruit(foe as any,(j%5)*1.2-2.4,z+Math.floor(j/5)*1.2);
 g.step(60*60,()=>{const m=g.us.home.filter(u=>u.type===M&&u.hp>0&&u.state!=='down').length,r=g.us.list.filter(u=>u.side==='raid'&&!u.b.gone&&u.state!=='down'&&u.state!=='retreat').length;return !m||!r});
 const m=g.us.home.filter(u=>u.type===M&&u.state!=='down').length,r=g.us.list.filter(u=>u.side==='raid'&&!u.b.gone&&u.state!=='down'&&u.state!=='retreat').length;win+=+(m>0&&r===0);left+=r;rocks+=g.said(/threw a rock/);hits+=g.log.filter(e=>e.type==='hurt'&&/rock from/.test(e.inferred??'')).length;}
console.log(n,'mage vs',k,foe,'won',win,'/',seeds,'raiders left',left/seeds,'rocks',rocks/seeds,'hits',hits/seeds);
