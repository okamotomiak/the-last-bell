import { Vector3, type Camera } from 'three';

export type Tone = '' | 'good' | 'danger' | 'danger impact' | 'schedule';
type Box = { x: number; y: number; w: number; h: number };
const project = new Vector3();
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

// Pack labels around their projected points. Only measure changed strings, never
// read layout in response to a camera movement. Keep an arrow for hidden impacts.
export class Labels {
  private host: HTMLElement;
  private items: { node: HTMLDivElement; lead: HTMLElement; key: string; bounds: Box }[] = [];
  private n = 0;
  constructor(host: HTMLElement) { this.host = host; }
  begin() { this.n = 0; }
  put(x: number, y: number, z: number, text: string, tone: Tone, cam: Camera, w: number, h: number, above = false) {
    if (!text || this.n >= 24 || w < 1 || h < 1) return;
    const v = project.set(x, y, z).project(cam);
    const behind = v.z > 1, off = behind || Math.max(Math.abs(v.x), Math.abs(v.y)) > 1;
    if (off && tone !== 'danger impact') return;
    const dx = behind ? -v.x : v.x, dy = behind ? v.y : -v.y;
    const edge = !off ? '' : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '→' : '←') : (dy > 0 ? '↓' : '↑');
    const scale = off ? Math.max(0.001, Math.abs(dx), Math.abs(dy)) : 1;
    const ax = (1 + dx / scale) * w / 2, ay = (1 + dy / scale) * h / 2;
    const i = this.n++;
    if (!this.items[i]) {
      const node = document.createElement('div'), lead = document.createElement('i');
      node.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;will-change:transform';
      lead.className = 'lead';
      node.append(document.createTextNode(''), lead);
      this.host.appendChild(node);
      this.items.push({ node, lead, key: '', bounds: { x: 0, y: 0, w: 0, h: 0 } });
    }
    const item = this.items[i], { node, lead, bounds: box } = item;
    const key = tone + edge + text + '/' + w + '/' + h + document.documentElement.dataset.big;
    if (key !== item.key) {
      node.hidden = false;
      node.firstChild!.nodeValue = text;
      node.className = `tag ${tone}`;
      if (edge) node.dataset.edge = edge; else delete node.dataset.edge;
      item.key = key;
      box.w = node.offsetWidth;
      box.h = node.offsetHeight;
    }
    const half = box.w / 2, height = box.h / 2;
    // Hold the price clear of the soldier even at the widest zoom.
    const centerY = above ? ay - height - 10 : ay;
    box.x = clamp(ax, half + 4, w - half - 4);
    // Keep the timer to the side of the impact lane, with a leader back
    // to its first target. Tight screens stack vertically as a fallback.
    const side = tone === 'schedule' && Math.max(ax,w-ax) > box.w + 82 ? (ax < w/2 ? 1 : -1) : 0;
    if (side) box.x = ax + side * (half + 72);
    // On a landscape phone, keep the approach marker clear of the tutorial.
    if (tone === 'danger' && ay > h * 0.55 && h < 500 && this.host.closest('.stage')?.querySelector('.coach')) {
      box.x = clamp(box.x, 262 + half, w - half - 4);
    }
    for (let j = 0; j <= 2 * i; j++) {
      const row = Math.ceil(j / 2) * (j % 2 ? -1 : 1);
      box.y = clamp(centerY + row * (box.h + 6), height + 4, h - height - 4);
      let busy = false;
      for (let k = 0; k < i; k++) {
        const b = this.items[k].bounds;
        if (Math.abs(box.x - b.x) < (box.w + b.w) / 2 + 3 && Math.abs(box.y - b.y) < (box.h + b.h) / 2 + 3) { busy = true; break; }
      }
      if (!busy) break;
    }
    node.style.transform = `translate(${Math.round(box.x - half)}px,${Math.round(box.y - height)}px)`;
    const shift = ay - box.y;
    if (side) {
      const dx = ax - box.x + side * half;
      lead.hidden = false;
      lead.style.cssText = `left:${side > 0 ? 0 : 100}%;top:50%;width:${Math.hypot(dx,shift)}px;height:1px;transform:rotate(${Math.atan2(shift,dx)}rad)`;
      return;
    }
    if (lead.style.width) lead.style.cssText = '';
    lead.hidden = !!edge || Math.abs(shift) < height + 4;
    if (!lead.hidden) {
      lead.style.height = `${Math.abs(shift) - height}px`;
      lead.style.top = shift > 0 ? '100%' : 'auto';
      lead.style.bottom = shift < 0 ? '100%' : 'auto';
    }
  }
  end() {
    for (let i = this.n; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.key) { item.node.hidden = true; item.key = ''; }
    }
  }
}
