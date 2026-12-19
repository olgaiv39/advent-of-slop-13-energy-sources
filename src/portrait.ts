export const width = 800;
export const height = 1000;
const TAU = Math.PI * 2;
const sin = Math.sin;
const cos = Math.cos;
const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
type Point = [number, number];
type Color = [number, number, number];
type Context = CanvasRenderingContext2D;

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function mean(values: readonly number[], from: number, to: number) {
  return values.slice(from, to).reduce((a, b) => a + b, 0) / (to - from);
}

const mix = (a: Color, b: Color, t: number): Color =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ink = (a: Color, opacity = 1) => `rgba(${a.map(Math.round).join(',')}, ${opacity})`;
const ivory: Color = [235, 213, 176];
const amber: Color = [247, 178, 104];
const terra: Color = [237, 118, 100];
const jade: Color = [98, 197, 153];
const violet: Color = [161, 136, 213];
const turquoise: Color = [95, 188, 192];
const night: Color = [65, 81, 114];
export type Portrait = ReturnType<typeof properties> & { fit: number };

function properties(values: readonly number[]) {
  const [sleep, food, coffee, tea, exercise, nature, music, art, cinema, travel, love, friends,
    solitude, reading, learning, chess, problems, create, achievement] = values.map(v => v / 100) as
    [number,number,number,number,number,number,number,number,number,number,number,number,number,number,number,number,number,number,number];
  const physical = mean(values, 0, 6) / 100;
  const emotional = mean(values, 6, 13) / 100;
  const intellect = mean(values, 13, 19) / 100;
  const charge = mean(values, 0, 19) / 100;
  const material = mean(values.map(Math.abs), 0, 19) / 100;
  const warm = clamp(.49 + emotional*.37 + charge*.23 + coffee*.13 - tea*.08);
  const gold = mix(mix([157, 125, 196], amber, warm), ivory, clamp(.18 + sleep*.15));
  const ember = mix(mix(turquoise, terra, clamp(.62 + art*.24 + love*.09)), violet, clamp(.12 - art*.12 + cinema*.08));
  const canopy = mix(mix(jade, turquoise, clamp(.53 - nature*.28 + tea*.15)), violet, clamp(.21 + intellect*.32));
  const shadow = mix(night, mix(jade, violet, .38), clamp(.55 + travel*.18 + art*.14));
  return { sleep,food,coffee,tea,exercise,nature,music,art,cinema,travel,love,friends,solitude,reading,learning,chess,problems,
    create,achievement,physical,emotional,intellect,charge,material, warm, colors: [gold,ember,canopy,shadow] };
}

export function compose(values: readonly number[]): Portrait {
  const model = { ...properties(values), fit: 1 };
  let fit = 1;
  for (let i=0;i<96;i++) for (const s of [-1.22,1.22]) {
    const [x,y]=vertex(model,i*TAU/96,s);
    fit=Math.min(fit,355/Math.max(1,Math.abs(x-401)),391/Math.max(1,Math.abs(y-486)));
  }
  model.fit=fit;
  return model;
}

function vertex(m: Portrait, theta: number, s: number, phase = 0): Point {
  const form = Math.max(.83,1 + .21 * m.physical + .16 * m.charge);
  const width = 194 * form * Math.max(.79,1 + .16*m.food + .17*m.nature - .13*m.solitude + .13*m.travel);
  const height = 292 * form * Math.max(.80,1 + .15*m.exercise + .11*m.sleep + .08*m.love);
  const symmetry = clamp(.43 + m.intellect*.41 + m.chess*.18);
  const a = theta + phase;
  const lean = -.30 - m.exercise*.18 - m.travel*.19 + m.chess*.08;
  const common = sin(a*2 + .75) * (.34 - symmetry*.12 + m.love*.12) + cos(a*3 + 1.24) * (.10 + m.create*.10);
  const wave = sin(6*a + s*.9) * (m.music*.036 + .018) + sin(11*a + s*1.6) * m.coffee*.018;
  const bend = sin(a)*(.79 + m.tea*.12) + common + wave;
  const vertical = cos(a) + sin(2*a+.83)*(.12 + m.travel*.08) + cos(4*a+.24)*(.032 + m.learning*.031);
  const wrap = (1 + .26*cos(3*a + .28) + m.food*.16 + m.problems*.13*cos(4*a)) * s;
  const nx = .78*sin(a+.45) + .26*cos(3*a + m.solitude*.4);
  const ny = cos(a-.26)*.77 - .31*sin(3*a);
  const x = width*bend + wrap*(47 + 17*m.food + 15*m.create)*nx + (m.exercise*23 + m.travel*11)*sin(a+.8)
    + m.nature*11*sin(5*a + s)*sin(a) + m.chess*5*Math.sign(cos(4*a))*Math.abs(cos(4*a))**.45;
  const y = height*vertical + wrap*(56 + 17*m.food)*ny
    + m.reading*10*sin(3*a+s*.61) + m.problems*7*sin(7*a+.2);
  return [401 + (x*cos(lean)-y*sin(lean)+4*m.emotional)*m.fit,486+(x*sin(lean)+y*cos(lean))*m.fit];
}

function curve(ctx: Context, samples: number, point: (t: number) => Point) {
  ctx.beginPath();
  for (let k=0;k<=samples;k++) {
    const p=point(k/samples);
    if(k===0) ctx.moveTo(...p); else ctx.lineTo(...p);
  }
  ctx.stroke();
}

let grain: HTMLCanvasElement | undefined;
export function background(ctx: Context, w: number, h: number, model: Portrait) {
  ctx.fillStyle = '#0d0e10';
  ctx.fillRect(0,0,w,h);
  const at = Math.max(w,h);
  const glimmer = ctx.createRadialGradient(w*.49,h*.51,0,w*.5,h*.51,at*.52);
  glimmer.addColorStop(0,ink(mix([24,32,33],[33,26,27],model.warm),.86));
  glimmer.addColorStop(1,'#0d0e1000');
  ctx.fillStyle=glimmer;ctx.fillRect(0,0,w,h);
  grain ??= (() => {
    const paper=document.createElement('canvas');
    paper.width=128;paper.height=128;
    const c=paper.getContext('2d')!;
    const dots=c.createImageData(128,128);
    const rand=seeded(2819);
    for(let i=0;i<dots.data.length;i+=4){
      const on=rand()>.42, a=rand();
      dots.data[i]=on?223:7;dots.data[i+1]=on?205:11;dots.data[i+2]=on?176:16;dots.data[i+3]=a*(on?7:16);
    }
    c.putImageData(dots,0,0);return paper;
  })();
  const surface=ctx.createPattern(grain,'repeat');
  if(surface){ctx.fillStyle=surface;ctx.fillRect(0,0,w,h);}
}

function halo(ctx: Context,x:number,y:number,r:number,c:Color,alpha:number) {
  const light=ctx.createRadialGradient(x,y,0,x,y,r);
  light.addColorStop(0,ink(c,alpha));
  light.addColorStop(.4,ink(c,alpha*.29));
  light.addColorStop(1,ink(c,0));
  ctx.fillStyle=light;
  ctx.fillRect(x-r,y-r,r*2,r*2);
}

function perimeter(ctx: Context, m: Portrait) {
  const extent = Math.min(1.13,1 + m.achievement*.10 + m.solitude*.21 + m.charge*.08);
  ctx.save();
  ctx.translate(399,483);
  ctx.rotate(-.30 - m.travel*.065);
  for (let i=0;i<8;i++){
    const size = extent + i*.027;
    ctx.strokeStyle = ink(i%3===0?ivory:m.colors[2]!,i%3===0?.12:.056);
    ctx.lineWidth=i===2?.8:.52;
    ctx.setLineDash(i===2?[1,6]:i===4?[17,10,1,7]:[]);
    ctx.beginPath();ctx.ellipse(0,1.3, (236+i*3)*size, (319+i*3.3)*size, 0, .35+i*.15, 5.86-i*.095);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const marks=Math.round(24+Math.abs(m.achievement)*29+Math.max(0,m.learning)*18);
  for(let i=0;i<marks;i++){
    const a=TAU*i/marks+.135;
    const r = i%5===0 ? 9 : 3.1;
    const x=cos(a)*252*extent,y=sin(a)*359*extent;
    ctx.strokeStyle=ink(ivory,i%5===0?.34:.16);
    ctx.lineWidth=.68;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+cos(a)*r,y+sin(a)*r);ctx.stroke();
  }
  ctx.restore();
}

function lattices(ctx: Context,m:Portrait) {
  const weight = Math.abs(m.chess)*.7+Math.abs(m.problems)*.3;
  const columns = 4+Math.round(weight*6);
  const cell=31 + 9*m.chess;
  const tilt=.75+m.chess*.14;
  ctx.save();
  ctx.translate(403-51*m.solitude,478+25*m.learning);
  ctx.rotate(tilt);
  ctx.strokeStyle=ink(m.colors[2]!,.069+weight*.29);
  ctx.lineWidth=.65;
  for(let i=-columns;i<=columns;i++){
    const x=i*cell;
    const limit=cell*(columns*.85-Math.abs(i)*.56);
    ctx.beginPath();ctx.moveTo(x,-limit);ctx.lineTo(x,limit);ctx.stroke();
    ctx.beginPath();ctx.moveTo(-limit,x);ctx.lineTo(limit,x);ctx.stroke();
    if(i%2===0){
      ctx.fillStyle=ink(ivory,.17+weight*.37);
      ctx.fillRect(x-1,-1,2,2);
    }
  }
  ctx.restore();

  const rings=3+Math.floor(Math.abs(m.problems)*6);
  const size=120+m.problems*25+m.learning*19;
  ctx.lineWidth=.65;
  for(let i=0;i<rings;i++){
    const k=1+i*.11;
    ctx.strokeStyle=ink(m.colors[i%3]!, .077+Math.abs(m.problems)*.09);
    curve(ctx, 6, t => {
      const a=TAU*t -1.02+i*.1;
      return [399+cos(a)*size*k,471+sin(a)*size*k*1.7];
    });
  }
}

function signature(ctx: Context,m:Portrait) {
  const rng=seeded(8108);
  const branch=Math.abs(m.nature);
  const color=m.colors[2]!;
  // Branches continue the tangent of the main current. Their direction reverses with the sign.
  for(let i=0;i<46;i++){
    const a=rng()*TAU;
    const side=rng()<.5?-1:1;
    const s=side*(.35+rng()*.5), k=rng();
    const p=vertex(m,a,s), next=vertex(m,a+.025,s);
    const scale=7+k*41*branch;
    const dx=next[0]-p[0], dy=next[1]-p[1], norm=Math.hypot(dx,dy)||1;
    const sign=(m.nature<0?-1:1)*side;
    const end:Point=[p[0]+(dx+dy*sign*.7)/norm*scale,p[1]+(dy-dx*sign*.7)/norm*scale];
    ctx.strokeStyle=ink(color,.09+branch*.23);ctx.lineWidth=.62;
    ctx.beginPath();ctx.moveTo(...p);ctx.quadraticCurveTo(p[0]+dx*1.5,p[1]+dy*1.5,...end);
    if(i%2===0){ctx.lineTo(end[0]-(dx-dy*sign)/norm*scale*.43,end[1]-(dy+dx*sign)/norm*scale*.43);}
    ctx.stroke();
  }
  for(let i=0;i<8;i++){
    ctx.strokeStyle=ink(m.colors[i%2===0?0:2]!, .06 + .10*Math.abs(m.reading));
    ctx.lineWidth=.58;
    curve(ctx, 54, t=>{
      const a=1.46+t*1.92+i*.035;
      const p=vertex(m,a,.64 + i*.055 + m.reading*.17);
      return [p[0]+(m.reading*12+i*.8)*sin(t*Math.PI),p[1]+i*2.35*sin(t*Math.PI)];
    });
  }
  const learning=Math.abs(m.learning);
  for(let i=0;i<3;i++){
    ctx.strokeStyle=ink(m.colors[(i+1)%3]!, .075 + .15*learning);ctx.lineWidth=.7;
    curve(ctx,92,t=>{
      const a=TAU*t*(.81+learning*.54)+i*.8;
      const r=(31+t*(86+m.learning*40))*(1-i*.10);
      return [427+cos(a)*r,469+sin(a)*r*1.36];
    });
  }
}

function veil(ctx: Context, m: Portrait) {
  const count=51;
  const [gold,rust,green,blue]=m.colors as [Color,Color,Color,Color];
  const rand=seeded(91207);
  const twist=1.28 + m.create*.25 + m.music*.14 - m.chess*.18 - m.sleep*.10;
  const amplitude=(143 + m.create*39 + m.travel*37 + m.love*15) * (.89 + m.charge*.31) * m.fit;
  const height=(625 + m.sleep*21 + m.exercise*49) * (.88 + m.charge*.24) * m.fit;
  const offset=.68+ m.travel*.59-m.love*.24 + m.chess*.61 - m.tea*.38;
  const sweep = (u:number, band:number, shift:number):Point => {
    const a=TAU*(u*twist+offset)+shift;
    const thickness=(.23+.72*sin(Math.PI*u)**.65)*(1+.36*m.food);
    const x=401 + amplitude*sin(a)*(.55+.45*sin(u*Math.PI)) + cos(a+.64)*band*61*thickness
      + (u-.5)*(39+57*m.travel-21*m.chess) + m.problems*11*sin(a*3+band*.18);
    const y=476+(u-.5)*height + (32+m.music*21)*sin(a*.88)
      + band*39*thickness*sin(a-1.6)+15*m.tea*cos(a*1.6+band*.51);
    return [x,y];
  };
  const threads=[gold,rust,green,blue].map((pigment,i)=>{
    const g=ctx.createLinearGradient(380,175,427,793);
    g.addColorStop(0,ink(pigment,0));
    g.addColorStop(.14,ink(mix(pigment,rust,.30),.57));
    g.addColorStop(.33,ink(pigment,.92));
    g.addColorStop(.51,ink(mix(pigment,green,.48),.43));
    g.addColorStop(.67,ink(mix(pigment,gold,.34),.91));
    g.addColorStop(.83,ink(mix(pigment,ivory,i===0?.34:.13),.71));
    g.addColorStop(1,ink(pigment,.015));
    return g;
  });
  for(let i=0;i<11;i++){
    const band=(i/10-.5)*2;
    ctx.strokeStyle=threads[i%3]!;
    ctx.lineWidth=3.0+5.25*(1-Math.abs(band));
    ctx.globalAlpha=.105+.027*Math.abs(m.create);
    curve(ctx,101,u=>sweep(u,band,band*.014));
  }
  for(let i=0;i<count;i++){
    const band=(i/(count-1)-.5)*2.22, r=rand(), slip=rand()*.044;
    ctx.strokeStyle=threads[(Math.floor(i/14)+Math.round(m.art*.5)+4)%4]!;
    ctx.lineWidth=i%8===0 ? 1.65 + r*.60 : .55+r*.63;
    ctx.globalAlpha=.20+r*.35+(i%9===0?.13:0);
    curve(ctx,99,t=>sweep(slip+t*(1-slip*1.47),band,(r-.5)*(.081-.039*m.sleep)));
  }
  ctx.globalAlpha=1;
  for(let i=0;i<155;i++){
    const u=.1+rand()*.77;
    const p=sweep(u,(rand()-.5)*2.48,rand()*.12);
    ctx.fillStyle=ink(i%4===0 ? ivory : i%2===0 ? gold : green,.14+rand()*.54);
    const r=.5+rand()*(i%9===0?2.16:.96);ctx.fillRect(p[0],p[1],r,r);
  }
}

export function sculpture(ctx: Context, m: Portrait, strands: number) {
  const [gold, ember, canopy, shadow]=m.colors as [Color,Color,Color,Color];
  halo(ctx,444,343,234,ember,.116+Math.max(0,m.art)*.098);
  halo(ctx,368,612,259,canopy,.127+Math.abs(m.tea)*.061);
  halo(ctx,525,562,147,gold,.04+Math.abs(m.coffee)*.086);
  const eclipse = .045 + Math.abs(m.cinema)*.084;
  halo(ctx,311+m.cinema*46,440-m.cinema*30,265,[8,10,15],eclipse*2);

  perimeter(ctx,m);
  lattices(ctx,m);
  const random=seeded(92161);
  const gradients = m.colors.map((c,i) => {
    const g=ctx.createLinearGradient(237+37*i,177,554-24*i,812);
    g.addColorStop(0,ink(mix(c,ivory,.23),.13));
    g.addColorStop(.19,ink(c,.78));
    g.addColorStop(.37,ink(mix(c,m.colors[(i+1)%3]!,.24),.83));
    g.addColorStop(.58,ink(c,.64));
    g.addColorStop(.79,ink(mix(c,ivory,.32),.73));
    g.addColorStop(1,ink(c,.10));
    return g;
  });

  // Translucent cross-sections define the surface before the finer filaments pass over it.
  for(let i=0;i<18;i++){
    const a=i/17-.5;
    ctx.lineWidth=2.8+9*Math.abs(a)+Math.max(0,m.food)*4;
    ctx.globalAlpha=.075+Math.max(0,m.sleep)*.046;
    ctx.strokeStyle=gradients[(i+1)%4]!;
    curve(ctx,121,t=>vertex(m,TAU*(t*.90+a*.076),a*1.8,a*.046));
  }
  const count = Math.round(strands*(.82+.31*m.material+.24*m.physical));
  for(let i=0;i<count;i++){
    const band=(i/(count-1)-.5)*2;
    const dice = random();
    const a=(random()-.5)*.62+band*.13;
    const len=.68+random()*.32+.09*m.travel;
    const phase=(random()-.5)*(.09 + .078 * (1-m.sleep));
    const pigment=(Math.floor((i/count)*4.0+dice*.61)+(m.art>.6?(i%9===0?1:0):0))%4;
    ctx.strokeStyle=gradients[pigment]!;
    const fine=i%8!==0;
    ctx.lineWidth=(fine?.49+dice*.55:1.55+dice*.81)*(1+m.food*.11);
    ctx.globalAlpha=(fine?.25+dice*.42:.43+dice*.34)*(1+Math.max(0,m.charge)*.15);
    curve(ctx,126,t=>vertex(m,TAU*(t*len+a),band+sin(t*TAU*(1.21+m.music*.16)+dice*13)*(.033+m.tea*.021),phase));
  }
  ctx.globalAlpha=1;
  signature(ctx,m);
  veil(ctx,m);

  // Finely etched duet and split contours, lifted from the same field.
  for(let i=0;i<13;i++){
    const band=.97-i*.154;
    ctx.lineWidth=.55;
    ctx.strokeStyle=ink(i%2===0?gold:ember,.12+Math.abs(m.love)*.13+Math.abs(m.create)*.04);
    curve(ctx,73,t=>{
      const a=t*3.5+3.46+i*.058;
      const p=vertex(m,a,band+.15, i*.009);
      return [p[0]+sin(a*2.1)*12*m.love+(i-4)*m.create*.8, p[1]+cos(a*3)*11*m.create];
    });
  }
  const dust=seeded(710051);
  for(let i=0;i<Math.round(strands*5.2);i++){
    const a=dust()*TAU;
    const p=vertex(m,a,(dust()-.5)*2.49);
    const spread=(dust()-.5)*(10+26*Math.abs(m.exercise)+12*Math.abs(m.solitude));
    const color=i%11===0?ivory:i%3===0?gold:canopy;
    const size=.35+dust()*(i%13===0?2.45:1.32);
    ctx.fillStyle=ink(color,.09+dust()*.50);
    ctx.fillRect(p[0]+cos(a)*spread,p[1]+sin(a)*spread,size,size);
  }
  const nodes=12+Math.round(Math.abs(m.friends)*23);
  for(let i=0;i<nodes;i++){
    const a=(i+.17+sin(i*4.12)*.17)/nodes*TAU;
    const p=vertex(m,a,.08+m.friends*.27);
    const side=vertex(m,a+.085+Math.abs(m.friends)*.08,.64-m.friends*.19);
    ctx.strokeStyle=ink(ivory,.085+Math.abs(m.friends)*.17);
    ctx.lineWidth=.67;ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...side);ctx.stroke();
    ctx.fillStyle=ink(i%3===0?ivory:gold,.34+Math.abs(m.friends)*.28);
    ctx.fillRect(p[0]-1,p[1]-1,i%4===0?2.9:1.7,i%4===0?2.9:1.7);
  }
  if(Math.abs(m.cinema)>.01){
    const r=seeded(24136);
    ctx.strokeStyle=ink(shadow,.095+Math.abs(m.cinema)*.079);ctx.lineWidth=1.7;
    for(let i=0;i<19;i++){
      const n=r(), y=213+r()*573;
      ctx.beginPath();ctx.moveTo(81+n*60,y);ctx.lineTo(647+n*56,y-(m.cinema*47+18));ctx.stroke();
    }
  }
}

export function drift(ctx: Context,m:Portrait,time:number,count:number) {
  const rand=seeded(51581);
  const direction=1+m.charge*1.8;
  const speed=.065 + Math.abs(m.exercise)*.085 + Math.abs(m.coffee)*.036;
  for(let i=0;i<count;i++){
    const t=rand()*TAU+time*speed*direction*(i%3===0?-.78:1);
    const s=(rand()-.5)*(2.06+m.charge*.28)+sin(time*.34+i)*.034;
    const tide=(time*(.21+speed)+i*.381)%1-.5;
    const radial=1+m.charge*.14*tide;
    const screen=(p:Point,scale:number):Point=>[400+(p[0]-400)*scale,485+(p[1]-485)*scale];
    const p=screen(vertex(m,t,s),radial);
    const guide=screen(vertex(m,t-.018*direction,s),radial-m.charge*.010);
    const phase=.55+.45*sin(i*1.91+time*(1.05+m.music*.46+m.coffee*.40-m.sleep*.31));
    ctx.strokeStyle=ink(m.colors[i%3]!, .18+phase*.47);
    ctx.lineWidth=i%13===0?1.7:.77;
    ctx.beginPath();ctx.moveTo(...guide);ctx.lineTo(...p);ctx.stroke();
    if(i%11===0){
      ctx.fillStyle=ink(ivory,.38 + phase*.57);
      ctx.fillRect(p[0],p[1],1.65,1.65);
    }
  }
}
