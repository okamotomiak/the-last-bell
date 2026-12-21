import type { Piece, V3 } from './model.ts';
import type { Solid } from './nav.ts';
import { bayAt, railPoint, railDeck, railSizes } from './rail.ts';

export const DUCK_ROOM = 1.23;
export type Track = ReturnType<typeof buildTrack>;
const cache = new WeakMap<Piece, Track>();

// The track stays at the mounting point even when its carriage moves.
// Navigation-only strips leave the wheel joint, cargo and projectiles alone.
function buildTrack(p: Piece, [w,h,d]: V3, broken?: number[]) {
  const g = p.gear!, {points, legs, stations} = railDeck(g), sizes = railSizes(g,w,d);
  const yaw = p.yaw * Math.PI / 180, co = Math.cos(yaw), si = Math.sin(yaw);
  const base = p.y - h/2, solids: Solid[] = [];
  function strip(x: number, y: number, z: number, half: V3, slope: number, rail: Solid['rail']='runner') {
    const a = Math.cos(slope), b = Math.sin(slope);
    solids.push({
      id:'rock', rail, fixed:true, moving:false, h:half,
      c:[p.x + co*x + si*z, base+y, p.z - si*x + co*z],
      ax:[[co,0,-si], [si*b,a,co*b], [si*a,-b,co*a]],
    });
  }
  for (const lane of [-1,0,1]) {
    const over = lane ? sizes.outer : sizes.centre;
    for(let i=1; i<points.length; i++) {
      const a=points[i-1], b=points[i], angle=Math.atan2(a.y-b.y,b.x-a.x);
      const left=i===1 ? over : 0, right=i===points.length-1 ? over : 0;
      if (broken?.includes(bayAt(stations,(a.x+b.x)/2))) continue;
      const shift=(right-left)/2;
      strip(lane*sizes.offset, (a.y+b.y)/2-shift*Math.sin(angle)-.055,
        (a.x+b.x)/2+shift*Math.cos(angle), [.049,.06,(b.distance-a.distance+left+right)/2], angle);
    }
  }
  for (const leg of legs) {
    strip(0,leg.y-.135,leg.x,[w/2+.29,.0725,.095],0);
    // Leave shoulders room between posts during takeoff and landing.
    if (leg.y + base < DUCK_ROOM+.1) {
      for (const side of [-1,1]) strip(side*(w/2+.19),leg.y,leg.x,[.24,.52,.26],0,'foot');
    }
  }
  return { id:p.id, stations, broken, x:p.x, z:p.z, base, co, si, points, sizes, solids, length:g.travel! };
}

export function trackFor(p: Piece, dims: V3, broken = p.motion?.brokenRails) {
  let t = cache.get(p);
  if (!t || t.broken!==broken) { t=buildTrack(p,dims,broken); cache.set(p,t); }
  return t;
}

export type RailPose = {track: Track; bay: number; across: number; along: number; vault:boolean; duck:boolean; weight:number; height:number; phase:number; spacing:number; transverse:number};
const smooth = (x:number) => x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);

// Sample at the boots, in track space. Rewinding or changing playback rate
// must put the same boot over the same runner, with no animation timer.
export function railPose(tracks: readonly Track[], x:number, y:number, z:number, fx:number, fz:number, tall:number) {
  let best: RailPose | undefined;
  for(const t of tracks) {
    const dx=x-t.x, dz=z-t.z, along=dx*t.si+dz*t.co, across=dx*t.co-dz*t.si;
    const spacing=t.sizes.offset, side=Math.abs(across)-spacing;
    if(side>1.25 || along < -2 || along>t.length+2) continue;
    const beyond=Math.max(-along,along-t.length);
    const end=beyond-(Math.abs(across)<spacing*.5 ? t.sizes.centre : t.sizes.outer);
    const height=t.base+railPoint(t.points,along).y-y;
    if(height<.035 || height>tall+.35) continue;
    const bay=bayAt(t.stations,along);
    if(t.broken?.includes(bay)) continue;
    const duck=height >= DUCK_ROOM+.1;
    const vault=!duck && height>.445;
    if (vault && (beyond>0 || side>1.05)) continue;
    const gap=Math.max(side,end);
    const weight=vault ? 1 : duck ? smooth((1.23-gap)/.61) * smooth((tall+.35-height)/.28) : smooth((.72-gap)/.53);
    if(!weight || best && best.weight>=weight) continue;
    const transverse=fx*t.co-fz*t.si;
    const sign=transverse<0 ? -1 : 1;
    const phase=across*sign/(2*spacing);
    best={track:t,bay,along,across,vault,duck,weight,height,phase:phase-Math.floor(phase),spacing,transverse:Math.abs(transverse)};
  }
  return best;
}
