// Interior joinery and inlays are stamped into the existing room meshes.
// The coordinates are in sixteenths of a world unit, with +Z facing the door.
import { hash3, shade, mix } from './voxel.js';

const walnut = 0x552e23, oak = 0x985632, maple = 0xd9904a, brass = 0xf2b84d;
const pine = 0x184743, jade = 0x32796a, cream = 0xffebb0, ink = 0x152e35;

// Weave into the floor itself, so there is no step, overlap or floating edge.
export function weave(m, cx, cz, y, w, d, base, border, motif) {
  for (let i = -w; i < w; i++) for (let j = -d; j < d; j++) {
    const x = Math.abs(i + 0.5), z = Math.abs(j + 0.5);
    const edge = Math.min(w-x, d-z);
    const repeat = Math.abs((z + 9) % 18 - 9);
    const diamond = x + repeat;
    let c = base;
    if (edge < 1 || edge > 4 && edge < 6) c = shade(base, 0.54);
    else if (edge < 2 || edge > 3 && edge < 4) c = border;
    else if (edge < 3) c = (x+z)%4 < 2 ? motif : base;
    else if (diamond < 2 || (diamond > 4 && diamond < 6)) c = motif;
    else if (diamond < 8) c = border;
    else if (Math.abs(x - w + 9) + Math.abs(repeat-8) < 3) c = motif;
    else if ((x+z)%5 === 0) c = shade(base, 1.13);
    m.set(cx+i, y, cz+j, c, 0.025);
  }
}

function trailingPot(m, x, y, z) {
  m.box(x-3,y,z,x+3,y+5,z+5,0xc65b35);
  m.box(x-4,y+4,z-1,x+4,y+6,z+6,0xf19856);
  m.box(x-3,y+5,z,x+3,y+6,z+5,walnut);
  for (let i = -4; i <= 4; i++) {
    const length = 4 + Math.floor(hash3(x+i,y,z)*10);
    m.box(x+i,y+6,z+1,x+i+1,y+7+length%4,z+6,i%2 ? 0x598b38 : 0xa2bc4a);
    if (i%3 === 0) for (let j = 0; j < length; j++) {
      const u = x+i+(j%4 < 2 ? 0 : 1);
      m.set(u,y+6-j,z+6,j%3 ? 0x437438 : 0x88b740);
      if (j%2 === 0) m.set(u-1,y+6-j,z+6,0x699b44);
    }
  }
}

// A framed landscape of layered hills, a lake and sunlit pines.
function landscape(m, cx, y, z, w, h, dusk) {
  m.box(cx-w-2,y-2,z,cx+w+2,y+h+2,z+2,walnut);
  m.box(cx-w-1,y-1,z+2,cx+w+1,y+h+1,z+3,brass);
  for (let u = -w; u < w; u++) for (let v = 0; v < h; v++) {
    const x = u/w, t = v/h;
    const mountain = 0.51 + 0.20*Math.sin(x*5) + 0.08*Math.cos(x*10);
    const ridge = 0.37 + 0.12*Math.cos(x*4+1.5);
    let col = mix(dusk ? 0xffad61 : 0xffe7a7, dusk ? 0x9f5864 : 0x529faf, t*t);
    if (Math.hypot(u+w*0.25,v-h*0.67) < h*0.19) col = 0xffef99;
    if (t < mountain) col = dusk ? 0x805064 : 0x4a8290;
    if (t < ridge) col = 0x245564;
    if (t < 0.26) col = Math.abs(x+0.25) < hash3(u,v,1)*0.32 ? 0xf6c477 : v%2 ? 0x55a19b : 0x347e82;
    m.set(cx+u,y+v,z+2,col,0.018);
  }
  for (const side of [-1,1]) for (let j=0; j<3; j++) {
    const px = cx + side*(w-4-5*j);
    for (let v=0; v<14-j*3; v++) {
      const a = Math.max(0,Math.floor((13-j*3-v)/4) - (v%4 === 0 ? 1 : 0));
      m.box(px-a,y+v,z+2,px+a+1,y+v+1,z+3,0x173e3e);
    }
  }
}

function nursery(m, cx, y, z, width, wall, mat, upper) {
  const height = upper ? 35 : 41;
  const top = y + height;
  // Painted boards, brass picture rail and a pair of framed mountain prints.
  m.box(cx-width,y,z,cx+width,top,z+1,x => (x-cx)%8 ? wall : shade(wall,0.74),0.025);
  m.box(cx-width,y,z+1,cx+width,y+4,z+2,walnut);
  m.box(cx-width,y+9,z+1,cx+width,y+11,z+2,oak);
  m.box(cx-width,top-4,z+1,cx+width,top-1,z+3,walnut);
  m.box(cx-width,top-2,z+3,cx+width,top-1,z+4,brass);
  for (const side of [-1,1]) {
    const x = cx + side*(width-5);
    m.box(x-2,y,z+1,x+2,top,z+4,oak);
    for (const b of [y+4,top-6]) m.box(x-2,b,z+1,x+2,b+2,z+5,brass);
    landscape(m,cx+side*51,y+13,z+1,16,upper?15:19,cx>0);
    const hook = cx+side*31;
    m.box(hook-5,y+15,z+1,hook+5,y+17,z+7,maple);
    trailingPot(m,hook,y+17,z+1);
    // Shallow lit cornices replace the unsupported ceiling panels.
    m.box(cx+side*46-20,top-5,z+2,cx+side*46+20,top-3,z+9,pine);
    m.box(cx+side*46-18,top-5,z+9,cx+side*46+18,top-4,z+10,cream);
  }
  m.box(cx-24,y+12,z+1,cx+24,top-6,z+3,walnut);
  m.box(cx-23,y+13,z+3,cx+23,top-7,z+4,brass);
  m.box(cx-22,y+14,z+3,cx+22,top-8,z+4,ink);
  weave(m,cx,-307,y-1,19,49,mat,0xd8863d,0xffdc87);
}

function saucer(m, cx, cz, y, size) {
  for (let x=-size; x<size; x++) for (let z=-size; z<size; z++) {
    const r = Math.hypot(x+0.5,z+0.5);
    if (r > size) continue;
    const c = r > size-1 ? 0x47362b : r > size-2 ? brass : r > size-4 ? jade : 0x203d3b;
    m.set(cx+x,y-1,cz+z,c,0.018);
  }
}

export function finishDownstairs(m, paintWall) {
  const z = -372;
  nursery(m,-176,12,z,81,0x37655b,0x903d32,false);
  nursery(m,176,12,z,80,0x365369,0x1c6266,false);
  paintWall(m,'MOTHER',-176,37,z+4,1,cream);
  paintWall(m,'VEG',176,37,z+4,1,cream);
  for (const side of [-1,1]) for (const x of [130,219]) {
    saucer(m,side*x,-345,12,side < 0 ? 15 : 13);
    if (side > 0) saucer(m,x,-302,12,13);
  }
  // Enclose the existing service panels and route their leads to the trays.
  m.box(-82,17,z,82,47,z+1,(x,y)=> x%10 && y%10 ? 0x375866 : 0x213e50);
  m.box(-25,25,z+1,25,45,z+3,ink);
  for (const y of [25,43]) m.box(-23,y,z+3,23,y+1,z+4,0x71cfd1);
  paintWall(m,'CLONE',0,35,z+3,1,0xbefff0);
  for (const side of [-1,1]) {
    const x=side*52;
    for (let j=0; j<3; j++) {
      const a=x+side*j*5;
      m.box(a,12,z+1,a+2,46,z+3,j===1?0xc97c40:0x759a9d);
      for (const b of [18,34,42]) m.box(a-1,b,z+1,a+3,b+2,z+4,ink);
    }
    m.box(side*35-11,46,z,side*35+11,51,z+5,0x203f4e);
    for (let i=-9;i<10;i+=3) m.box(side*35+i,47,z+5,side*35+i+1,50,z+6,0x729296);
  }
  weave(m,0,-265,11,49,13,0x164850,0x43ada7,0x97ebd4);
}

export function finishLoft(m, paintWall) {
  const y=58, z=-364;
  nursery(m,-173,y,z,75,0x395664,0x2a5770,true);
  paintWall(m,'VEG',-173,y+21,z+4,1,cream);
  for (const x of [-211,-136]) for (const cz of [-347,-321]) saucer(m,x,cz,y,11);
  // A walnut reading nook frames the order terminal.
  m.box(94,y,z,251,y+35,z+1,x => x%6 ? 0x27504d : 0x1b393b);
  for (const b of [y+2,y+31]) m.box(94,b,z+1,251,b+3,z+3,oak);
  for (const x of [96,154,217,247]) {
    m.box(x,y,z+1,x+3,y+34,z+4,walnut);
    m.box(x,y+29,z+1,x+3,y+31,z+5,brass);
  }
  landscape(m,187,y+10,z+1,26,18,true);
  for (const x of [101,222]) {
    const w=x===101 ? 48 : 23;
    for (const b of [y+5,y+17]) {
      if (x===101 && b===y+17) continue;
      m.box(x,b,z+1,x+w,b+2,z+7,maple);
      for (let i=0;i<w-7;i+=3) {
        const h=5+Math.floor(hash3(x+i,b,0)*5);
        m.box(x+i,b+2,z+2,x+i+3,b+2+h,z+6,[0xa84c34,0xc5893b,jade,0x416081][(i+b)%4]);
        m.box(x+i,b+3,z+6,x+i+2,b+4,z+7,cream);
      }
    }
  }
  trailingPot(m,241,y+19,z+1);
  weave(m,178,-294,y-1,37,36,0x853832,0xf0ac56,0xffdf99);
}

export function shedFloor(m, beams) {
  // Clear aisle between the curing shelves, with a separate threshold inlay.
  weave(m,0,74,2,18,32,0x205451,0xd57d3c,0xffcc7e);
  // Removable reed mats below each rack, with stitched edges and fallen leaves.
  for (const z of beams) for (const cx of [-20,19]) {
    for (let u=-13;u<13;u++) for (let v=-6;v<6;v++) {
      const edge = Math.min(13-Math.abs(u+0.5),6-Math.abs(v+0.5));
      const reed = (u+v)%3 === 0 ? 0x96582f : 0xb77640;
      const binding = (u+v)%4 === 0 ? 0xeab661 : 0x19524c;
      m.set(cx+u,2,z+v,edge<1 ? ink : edge<2 ? binding : reed);
    }
    for (const [u,v] of [[-8,1],[-4,-2],[6,2],[8,-1]]) {
      m.set(cx+u,2,z+v,0x455127);
      m.set(cx+u+1,2,z+v,0x709137);
      m.set(cx+u,2,z+v+1,0x9baf46);
    }
  }
  for (const z of [37,40]) m.box(-44,2,z,44,3,z+1,z===37 ? walnut : brass);
  for (const side of [-1,1]) {
    for (const z of beams) {
      const x=side*36;
      m.box(x-4,2,z-4,x+4,3,z+4,walnut);
      for (const k of [-3,2]) m.set(x+k,2,z+2,brass);
    }
  }
}

export const SHED_LANTERNS = [-27,17,64,94];

// Full-width tool board, labelled tins, drawer pulls and a recessed work light.
export function workshop(m, lit) {
  const z = -38;
  m.box(-44,3,z,44,54,z+1,(x,y)=> y%6 ? (x%11 ? 0x416458 : 0x38534d) : 0x30433a);
  m.box(-44,48,z+1,44,51,z+4,walnut);
  for (const x of [-42,-17,15,40]) {
    m.box(x,3,z+1,x+3,50,z+4,oak);
    m.box(x,45,z+1,x+3,47,z+5,brass);
  }
  for (const x of [-38,19]) {
    for (const y of [17,31]) {
      m.box(x,y,z+1,x+20,y+2,z+8,oak);
      m.box(x,y+1,z+8,x+20,y+2,z+9,maple);
      lit.box(x+1,y-1,z+6,x+19,y,z+8,0xffcb71,0);
      for (let i=0;i<4;i++) {
        const a=x+1+i*5, top=y+7+(i+y)%4;
        m.box(a,y+2,z+3,a+4,top,z+7,[0x237978,0xb44d35,0xdea235,0x41648a][i]);
        m.box(a,top,z+3,a+4,top+1,z+7,brass);
        m.box(a+1,y+4,z+7,a+3,y+6,z+8,cream);
      }
    }
  }
  m.box(-14,20,z+1,15,43,z+3,walnut);
  m.box(-13,21,z+3,14,42,z+4,(x,y)=>x%3 || y%3 ? 0xa46638 : walnut);
  for (const x of [-10,-4,3,10]) {
    m.box(x-1,23,z+4,x+1,31,z+6,x<0 ? 0xcf4926 : pine);
    m.box(x-1,31,z+4,x+1,36,z+6,0xa5b5b8);
    m.box(x-1,26,z+6,x+1,27,z+7,brass);
    if (x===-10) m.box(x-2,34,z+4,x+2,39,z+6,0xcdd6cf);
    if (x===-4) m.box(x-3,35,z+4,x+4,38,z+6,0x728791);
    if (x===3) for (const dx of [-2,0,2]) m.box(x+dx,35,z+4,x+dx+1,40,z+6,0xd5d6be);
    if (x===10) m.box(x-2,35,z+4,x+2,37,z+6,brass);
  }
  m.box(-15,43,z+1,16,46,z+8,ink);
  lit.box(-13,42,z+7,14,44,z+9,0xffe99e,0);
  for (const x of [-17,7]) {
    m.box(x,3,z+1,x+10,15,z+9,pine);
    for (let y=4;y<14;y+=4) {
      m.box(x,y,z+9,x+10,y+3,z+10,jade);
      m.box(x+3,y+1,z+10,x+7,y+2,z+11,brass);
    }
  }
  m.box(-19,15,z+1,19,17,z+11,oak);
  m.box(-19,17,z+1,19,18,z+11,maple);
  m.box(-9,18,z+4,8,19,z+11,ink);
  m.box(-7,19,z+5,5,20,z+10,cream);
  m.box(-2,19,z+5,-1,20,z+10,walnut);
  m.box(11,18,z+4,16,22,z+9,0xc44e32);
  m.box(12,21,z+5,15,22,z+8,walnut);
  // Wall lanterns and ledges are outside the hook and jar footprints.
  for (const side of [-1,1]) {
    const x = side<0 ? -44 : 40;
    for (const cz of SHED_LANTERNS) {
      const mount = side < 0 ? -46 : 44;
      m.box(mount,28,cz-3,mount+2,38,cz+3,0x553321);
      m.box(x,36,cz-4,x+4,38,cz+4,walnut);
      m.box(x,28,cz-3,x+4,30,cz+3,oak);
      lit.box(x,30,cz-2,x+4,36,cz+2,0xffd179,0);
      for (const dz of [-3,2]) m.box(x,30,cz+dz,x+4,36,cz+dz+1,0x433729);
    }
    const a=side<0 ? -45:43;
    for (const y of [9,24,42]) m.box(a,y,52,a+2,y+2,109,y===24 ? maple : walnut);
    for (let cz=54;cz<=106;cz+=9) {
      m.box(a,11,cz-2,a+2,22,cz+2,pine);
      m.box(a,18,cz-2,a+2,19,cz+2,brass);
    }
  }
}
