import './style.css';
import { fromHash, groups, neutral, presets, sources, toHash, valuesFrom } from './sources';
import { background, compose, drift, height, sculpture, width } from './portrait';

const app = document.querySelector<HTMLElement>('#app')!;
const storage = 'what-keeps-us-going-v1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let title = '';
let values: number[] = [...presets[0].values];
try {
  const saved = JSON.parse(localStorage.getItem(storage) ?? 'null');
  values = valuesFrom(saved?.values) ?? values;
  if (typeof saved?.title === 'string') title = saved.title.slice(0, 60);
} catch { /* Local storage can be disabled. */ }
values = fromHash(location.hash) ?? values;
let playing = !reduced.matches;

let offset = 0;
app.innerHTML = `
  <header class="masthead">
    <a class="identity" href="./"><span class="seal" aria-hidden="true"></span>What Keeps Us Going</a>
    <p>An interactive portrait of human energy</p>
  </header>
  <div class="exhibit">
    <section class="intro" aria-labelledby="heading">
      <h1 id="heading">What Keeps<br> <em>Us Going</em></h1>
      <p>Some things restore us. Others quietly take something away.</p>
      <button id="create" type="button" class="primary">Create my portrait <span aria-hidden="true">↘</span></button>
    </section>
    <figure class="gallery" aria-label="Generative portrait">
      <div class="stage">
        <canvas id="portrait" role="img" aria-label="Abstract energy portrait formed from flowing ribbons and geometric lines"></canvas>
        <div class="art-caption"><span class="status-dot"></span><span id="portrait-name">The Artist</span></div>
        <button id="full" class="art-button" type="button" aria-label="Fullscreen" title="Fullscreen"><span aria-hidden="true" class="corners"></span></button>
      </div>
      <figcaption class="art-tools">
        <div class="influences" aria-label="Strongest influences"><div><i class="positive">+</i><span>Restores<strong id="positive"></strong></span></div><div><i class="negative">−</i><span>Drains<strong id="negative"></strong></span></div></div>
        <div class="art-actions">
          <button id="pause" class="secondary" type="button" aria-pressed="false">Pause animation</button>
          <button id="download" class="primary" type="button">Download artwork <span aria-hidden="true">↓</span></button>
        </div>
      </figcaption>
    </figure>

    <section id="controls" class="controls" aria-label="Portrait controls">
      <div class="section-top"><h2>Preset portraits</h2><button id="randomize" class="text-button" type="button">Randomize <span aria-hidden="true">↻</span></button></div>
      <div class="presets">${presets.map((preset,i) => `<button data-preset="${i}" type="button" aria-pressed="false"><i aria-hidden="true"></i>${preset.name}</button>`).join('')}</div>
      <div class="section-top instrument"><h2>Energy sources</h2><button id="reset" class="text-button" type="button">Reset</button></div>
      <div class="scale" aria-hidden="true"><span>−100 · drains</span><span>0</span><span>+100 · restores</span></div>
      <div class="groups">
        ${groups.map((group,i) => `<details ${i===0?'open':''} style="--group:${group.tone}">
          <summary><span class="group-dot"></span><span>${group.title}</span><b aria-hidden="true"></b></summary>
          <div class="sliders">${group.sources.map(([label, hint]) => {
            const id=offset++;
            return `<div class="slider"><div><label for="source-${id}">${label}</label><output for="source-${id}"></output></div>
              <input type="range" min="-100" max="100" step="1" value="0" id="source-${id}" data-source="${id}" title="${hint}"></div>`;
          }).join('')}</div>
        </details>`).join('')}
      </div>
      <div class="title-field"><label for="local-title">First name or artwork title <small>Optional</small></label><input id="local-title" type="text" maxlength="60" autocomplete="off" placeholder="Untitled"></div>
      <button id="share" type="button" class="secondary share">Share configuration <span aria-hidden="true">↗</span></button>
      <p class="footnote">An artistic interpretation of how you feel.</p>
    </section>
  </div>

  <dialog id="download-dialog" aria-labelledby="print-heading">
    <form method="dialog" class="dialog-close"><button type="submit" class="art-button" aria-label="Close download options">×</button></form>
    <h2 id="print-heading">Take it with you.</h2>
    <p>A 2400 × 3000 PNG, ready to print.</p>
    <fieldset><legend>Format</legend><label><input type="radio" name="print" value="art" checked> Artwork only</label><label><input type="radio" name="print" value="poster"> Gallery poster</label></fieldset>
    <label id="include-label" class="include" hidden><input id="include-title" type="checkbox" checked> Include title</label>
    <button id="save-png" type="button" class="primary">Save PNG <span aria-hidden="true">↓</span></button>
    <div id="print-status" role="status"></div>
  </dialog>
  <dialog id="share-dialog" aria-labelledby="share-heading">
    <form method="dialog" class="dialog-close"><button type="submit" class="art-button" aria-label="Close sharing">×</button></form>
    <h2 id="share-heading">Share this portrait.</h2>
    <p>The link carries the 19 settings. Your title stays on this device.</p>
    <label for="share-url" class="sr-only">Configuration URL</label><input id="share-url" readonly>
    <button id="copy" type="button" class="primary">Copy link <span aria-hidden="true">↗</span></button>
    <div id="copy-status" role="status"></div>
  </dialog>
`;

const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = element<HTMLCanvasElement>('portrait');
const gallery = document.querySelector<HTMLElement>('.gallery')!;
const stage = document.querySelector<HTMLElement>('.stage')!;
const buffer = document.createElement('canvas');
const ctx = canvas.getContext('2d')!;
const layer = buffer.getContext('2d')!;
const sliders = [...document.querySelectorAll<HTMLInputElement>('[data-source]')];
const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-preset]')];
const groupsUI = [...document.querySelectorAll<HTMLDetailsElement>('.groups details')];
const label = element<HTMLInputElement>('local-title');
label.value = title;

let drawnValues = [...values];
let portrait = compose(drawnValues);
let drawId = 0;
let dirty = true;
let last = 0;
let painted = -Infinity;
let motion = 0;
let density = 116;
let ratio = 1;

function updateSize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  const scale = Math.min(1.45, devicePixelRatio, 1500/Math.max(1,w,h));
  const ww = Math.max(1, Math.round(w*scale)), hh = Math.max(1, Math.round(h*scale));
  if(canvas.width===ww && canvas.height===hh) return;
  canvas.width=buffer.width=ww;
  canvas.height=buffer.height=hh;
  ratio = Math.min(ww/width, hh/923);
  density = w<580?64:116;
  dirty=true;
  renderArtwork(performance.now());
  displayArtwork();
  kick();
}

function inPortrait(c: CanvasRenderingContext2D) {
  c.translate((canvas.width-width*ratio)/2,(canvas.height-height*ratio)/2);
  c.scale(ratio,ratio);
}

function renderArtwork(now: number) {
  const before=performance.now();
  const blend = reduced.matches ? 1 : .40;
  drawnValues = values.map((n,i) => {
    const shown=drawnValues[i]!;
    const next = shown+(n-shown)*blend;
    return Math.abs(n-next) <= .075 ? n : next;
  });
  portrait=compose(drawnValues);
  background(layer,canvas.width,canvas.height,portrait);
  layer.save();inPortrait(layer);sculpture(layer,portrait,140);layer.restore();
  if(performance.now()-before>32) density=Math.max(42,Math.round(density*.85));
  dirty=false;painted=now;
}

function displayArtwork() {
  ctx.drawImage(buffer,0,0);
  ctx.save();inPortrait(ctx);drift(ctx,portrait,motion,reduced.matches ? 52 : density);ctx.restore();
}

function frame(now: number) {
  drawId = 0;
  if(document.hidden) {last=0;return;}
  if(last && now-last<30 && !dirty) {kick();return;}
  const dt = last ? Math.min(.09,(now-last)/1000) : .016;
  last = now;
  const remaining = drawnValues.some((n,i)=>n!==values[i]);
  if(dirty || (remaining && now-painted>=54)) renderArtwork(now);
  if(playing) motion+=dt;
  displayArtwork();
  if(playing || remaining) kick(); else last=0;
}

function kick(){ if(!drawId && !document.hidden) drawId=requestAnimationFrame(frame); }

const signed = (n: number) => n>0 ? `+${n}` : n<0 ? `−${-n}` : '0';
function matchesPreset() {
  return presets.findIndex(preset=>preset.values.every((n,i)=>n===values[i]));
}
function caption() {
  const i=matchesPreset();
  return title.trim() || (i>=0 ? presets[i]!.name : 'My energy portrait');
}
function strongest(direction: 1 | -1) {
  let index=-1,value=0;
  for(const [i,n] of values.entries()) if(n*direction>value){index=i;value=n*direction;}
  return index<0 ? 'None marked' : `${sources[index]![0]} ${signed(values[index]!)}`;
}
function refresh() {
  const preset=matchesPreset();
  for (const [i,slider] of sliders.entries()){
    const n=values[i]!;
    slider.value=String(n);
    slider.style.setProperty('--extent',`${Math.abs(n)/2}%`);
    slider.dataset.side=n<0?'negative':'positive';
    slider.previousElementSibling!.querySelector('output')!.textContent=signed(n);
    slider.setAttribute('aria-valuetext', n===0 ? '0, neutral' : `${signed(n)}, ${n<0?'drains':'restores'}`);
  }
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===preset)));
  element('portrait-name').textContent=caption();
  element('positive').textContent=strongest(1);
  element('negative').textContent=strongest(-1);
  const pause=element('pause');
  pause.textContent=playing?'Pause animation':'Resume animation';
  pause.setAttribute('aria-pressed',String(!playing));
  gallery.dataset.playing=String(playing);
}
let saveTimer=0;
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer=window.setTimeout(persist,110);
}
function persist() {
  try {localStorage.setItem(storage,JSON.stringify({values,title}));} catch { /* Local storage can be disabled. */ }
}
function currentLink() {
  const link=new URL(location.href);
  link.hash=toHash(values);
  return link.href;
}
function replaceSharedHash() {
  if(fromHash(location.hash)) history.replaceState(null,'',currentLink());
}
function setValues(next: readonly number[]) {
  values=[...next];refresh();persist();replaceSharedHash();dirty=true;kick();
}

for(const slider of sliders){
  slider.addEventListener('input',()=>{
    values[Number(slider.dataset.source)]=Number(slider.value);
    refresh();saveSoon();kick();
  });
  slider.addEventListener('change',()=>{persist();replaceSharedHash();});
}
for(const [i,b] of buttons.entries()) b.addEventListener('click',()=>setValues(presets[i]!.values));
label.addEventListener('input',()=>{title=label.value;refresh();saveSoon();});
element('create').addEventListener('click',()=>{
  groupsUI[0]!.open=true;
  sliders[0]!.focus({preventScroll:true});
  sliders[0]!.scrollIntoView({block:'nearest',behavior:reduced.matches?'auto':'smooth'});
});
element('reset').addEventListener('click',()=>setValues(neutral()));
element('randomize').addEventListener('click',()=>{
  const draw=crypto.getRandomValues(new Uint8Array(sources.length));
  setValues(Array.from(draw,n=>Math.round(n/255*200-100)));
});
element('pause').addEventListener('click',()=>{playing=!playing;last=0;refresh();kick();});
reduced.addEventListener('change',()=>{playing=!reduced.matches;last=0;refresh();kick();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){cancelAnimationFrame(drawId);drawId=0;last=0;}
  else kick();
});
window.addEventListener('pagehide',persist);
window.addEventListener('hashchange',()=>{
  const incoming=fromHash(location.hash);
  if(incoming) setValues(incoming);
});

function onFullscreen() {
  const full=document.fullscreenElement===stage || stage.classList.contains('expanded');
  element('full').setAttribute('aria-label',full?'Exit fullscreen':'Fullscreen');
  element('full').title=full?'Exit fullscreen':'Fullscreen';
  updateSize();
}
element('full').addEventListener('click',async ()=>{
  if(document.fullscreenElement===stage) { await document.exitFullscreen();return; }
  if(stage.classList.contains('expanded')){stage.classList.remove('expanded');onFullscreen();return;}
  try {
    if(!stage.requestFullscreen) throw new Error('Fullscreen unavailable');
    await stage.requestFullscreen();
  } catch {
    stage.classList.add('expanded');onFullscreen();
  }
});
document.addEventListener('fullscreenchange',onFullscreen);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && stage.classList.contains('expanded')){stage.classList.remove('expanded');onFullscreen();}
});

const share=element<HTMLDialogElement>('share-dialog');
const download=element<HTMLDialogElement>('download-dialog');
element('share').addEventListener('click',()=>{
  const address=currentLink();
  history.replaceState(null,'',address);
  element<HTMLInputElement>('share-url').value=address;
  element('copy-status').textContent='';
  share.showModal();
});
element('copy').addEventListener('click',async ()=>{
  const input=element<HTMLInputElement>('share-url');
  try {
    await navigator.clipboard.writeText(input.value);
    element('copy-status').textContent='Configuration link copied.';
  } catch {
    input.focus();input.select();
    element('copy-status').textContent='Copy the selected link.';
  }
});
element('download').addEventListener('click',()=>{
  element('print-status').textContent='';
  download.showModal();
});
download.addEventListener('change',()=>{
  element('include-label').hidden=download.querySelector<HTMLInputElement>('input[name="print"]:checked')?.value!=='poster';
});

async function exportPng(poster: boolean, includeTitle: boolean) {
  const picture=document.createElement('canvas');
  picture.width=2400;picture.height=3000;
  const c=picture.getContext('2d')!;
  c.scale(3,3);
  const final=compose(values);
  background(c,width,height,final);
  c.save();
  if(poster){c.translate(50,16);c.scale(.875,.875);}
  sculpture(c,final,140);drift(c,final,1.8,130);
  c.restore();
  if(poster){
    c.strokeStyle='#d5b99947';c.lineWidth=.8;c.strokeRect(29,29,width-58,height-58);
    c.textAlign='center';
    if(includeTitle){
      const name=title.trim() || caption();
      c.font='italic 52px Georgia';
      const size=Math.max(22,Math.min(52,52*620/Math.max(1,c.measureText(name).width)));
      c.font=`italic ${size}px Georgia`;
      c.fillStyle='#eee1ce';c.fillText(name,width/2,881,640);
    }
    c.fillStyle='#c9a989';c.font='11px monospace';
    c.fillText('W H A T   K E E P S   U S   G O I N G',width/2,923);
  }
  const blob=await new Promise<Blob | null>(resolve=>picture.toBlob(resolve,'image/png'));
  if(!blob) throw new Error('PNG encoding failed');
  const src=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=src;a.download=poster?'what-keeps-us-going-poster.png':'what-keeps-us-going-artwork.png';
  a.click();setTimeout(()=>URL.revokeObjectURL(src),1800);
}
element('save-png').addEventListener('click',async ()=>{
  const button=element<HTMLButtonElement>('save-png');
  const status=element('print-status');
  const poster=download.querySelector<HTMLInputElement>('input[name="print"]:checked')?.value==='poster';
  button.disabled=true;status.textContent='Preparing PNG…';
  try {
    await exportPng(poster,element<HTMLInputElement>('include-title').checked);
    download.close();
  } catch { status.textContent='The PNG could not be saved. Try again.'; }
  finally {button.disabled=false;}
});

new ResizeObserver(updateSize).observe(stage);
updateSize();refresh();kick();
