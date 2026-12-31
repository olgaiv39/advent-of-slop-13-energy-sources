import './style.css';
import { fromHash, groups, neutral, presets, sources, toHash } from './sources';
import { background, compose, drift, height, sculpture, width } from './portrait';
import { copyLink } from './clipboard';
import { PortraitStorage, sessionKey } from './session';
import type { PortraitDraft, SaveProblem } from './session';

const app = document.querySelector<HTMLElement>('#app')!;
const storage = new PortraitStorage(() => localStorage);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const recovered = 'draft' in storage.startup ? storage.startup.draft : undefined;
let localDraft: PortraitDraft = { values: recovered?.values ?? [...presets[0].values], title: recovered?.title ?? '' };
const incoming = fromHash(location.hash);
let previewing = incoming !== null;
let title = previewing ? '' : localDraft.title;
let values = incoming ?? [...localDraft.values];
let motionChoice: boolean | undefined;
const playing = () => motionChoice ?? !reduced.matches;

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
      <section id="session-notice" class="session-notice" aria-label="Portrait storage" hidden>
        <p id="preview-message" hidden>You’re viewing a shared portrait. Edits here stay in this tab until you save them.</p>
        <p id="storage-status" role="status"></p>
        <div class="session-actions">
          <button type="button" class="secondary" id="adopt-portrait" hidden>Save as my portrait</button>
          <button type="button" class="secondary" id="return-portrait" hidden>Return to my portrait</button>
          <button type="button" class="secondary" id="retry-portrait" hidden>Retry saving</button>
          <button type="button" class="secondary" id="review-storage" hidden>Review storage</button>
        </div>
      </section>
      <p id="fullscreen-status" class="session-status" role="status" hidden></p>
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
  <dialog id="storage-dialog" aria-labelledby="storage-heading">
    <form method="dialog" class="dialog-close"><button type="submit" class="art-button" aria-label="Cancel storage review">×</button></form>
    <h2 id="storage-heading">Review portrait storage</h2>
    <p id="review-description"></p>
    <p id="review-status" role="status"></p>
    <div class="session-actions">
      <button type="button" class="secondary" id="restore-portrait">Use saved portrait</button>
      <button type="button" class="primary" id="replace-portrait">Replace saved portrait</button>
    </div>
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
  if(playing()) motion+=dt;
  displayArtwork();
  if(playing() || remaining) kick(); else last=0;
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
  pause.textContent=playing()?'Pause animation':'Resume animation';
  pause.setAttribute('aria-pressed',String(!playing()));
  gallery.dataset.playing=String(playing());
}
const storageMessages: Record<SaveProblem, string> = {
  conflict: 'Saved portrait storage changed in another tab. Review storage to load or replace it.',
  damaged: 'Your saved portrait is damaged. Review storage to recover any readable details.',
  unsupported: 'This saved portrait uses an unsupported format. Review storage before replacing it.',
  unavailable: 'Portrait storage is unavailable. Your changes can stay open in this tab.',
  write: 'Your portrait could not be saved. Your changes are still open here.',
};
const storageDialog = element<HTMLDialogElement>('storage-dialog');
const restoreButton = element<HTMLButtonElement>('restore-portrait');
const replaceButton = element<HTMLButtonElement>('replace-portrait');
let reviewed: ReturnType<PortraitStorage['review']> | undefined;
let saveProblem = storage.problem;
let unsaved = false;
let saveTimer = 0;
const pendingLocalWarning = 'Unsaved edits to your local portrait are still in this tab. Return to your portrait before reloading or closing.';

function showSession() {
  element('preview-message').hidden = !previewing;
  element('adopt-portrait').hidden = !previewing;
  element('return-portrait').hidden = !previewing;
  element('session-notice').hidden = !previewing && !saveProblem;
  element('retry-portrait').hidden = previewing || !unsaved || storage.problem !== undefined
    || (saveProblem !== 'write' && saveProblem !== 'unavailable');
  element('review-storage').hidden = !saveProblem;
  const problem = saveProblem ? storageMessages[saveProblem] : '';
  const pending = previewing && unsaved ? pendingLocalWarning : '';
  element('storage-status').textContent = [problem, pending].filter(Boolean).join(' ');
}

function persist() {
  clearTimeout(saveTimer);
  if (!unsaved || previewing || storageDialog.open) return;
  const result = storage.save(localDraft);
  unsaved = result !== true;
  saveProblem = result === true ? undefined : result;
  showSession();
}

function setProblem(problem: SaveProblem) {
  saveProblem = problem;
  showSession();
}

function configurationLink() {
  const link = new URL(location.href);
  link.search = '';
  link.hash = toHash(values);
  return link.href;
}
function writeViewHash(hash: string) {
  const address = new URL(location.href);
  address.hash = hash;
  history.replaceState(null, '', address);
}
function applyDraft(draft: PortraitDraft) {
  values = [...draft.values];
  title = label.value = draft.title;
  refresh();
  showSession();
  dirty = true;
  kick();
}
function edit(immediately: boolean) {
  if (previewing) {
    if (immediately) writeViewHash(toHash(values));
    return;
  }
  localDraft = { values: [...values], title };
  unsaved = true;
  if (immediately) persist();
  else {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(persist, 110);
  }
}
function setValues(next: readonly number[]) {
  values = [...next];
  refresh();
  edit(true);
  dirty = true;
  kick();
}

function invalidateReview(message: string) {
  reviewed = undefined;
  restoreButton.disabled = replaceButton.disabled = true;
  element('review-status').textContent = message;
}
function reviewStorage() {
  const record = reviewed = storage.review();
  const canRestore = 'draft' in record && Boolean(record.draft);
  restoreButton.hidden = !canRestore;
  restoreButton.disabled = false;
  replaceButton.disabled = record.kind === 'unavailable';
  replaceButton.textContent = record.kind === 'missing' ? 'Save this portrait' : 'Replace saved portrait';
  const descriptions = {
    missing: 'There is no saved portrait in this browser.',
    saved: 'There is a saved portrait in this browser. You can load it or replace it with the portrait on screen.',
    damaged: 'The saved portrait is damaged. Replacing it removes the original record.',
    unsupported: 'The saved portrait uses an unsupported format. Replacing it removes the original record.',
    unavailable: 'Storage could not be read. Close this review and try again when storage is available.',
  };
  element('review-description').textContent = descriptions[record.kind];
  element('review-status').textContent = record.kind !== 'unavailable' && 'draft' in record && record.draft?.title
    ? 'Saved title: ' + record.draft.title : '';
  storageDialog.showModal();
}
function finishRecovery(draft: PortraitDraft) {
  clearTimeout(saveTimer);
  localDraft = draft;
  previewing = unsaved = false;
  saveProblem = storage.problem;
  if (fromHash(location.hash)) writeViewHash('');
  applyDraft(localDraft);
  storageDialog.close();
  element('create').focus();
}

element('adopt-portrait').addEventListener('click', reviewStorage);
element('review-storage').addEventListener('click', reviewStorage);
element('retry-portrait').addEventListener('click', persist);
element('return-portrait').addEventListener('click', () => {
  previewing = false;
  if (fromHash(location.hash)) writeViewHash('');
  applyDraft(localDraft);
  element('create').focus();
});
restoreButton.addEventListener('click', () => {
  if (!reviewed || !('draft' in reviewed) || !reviewed.draft) return;
  const result = storage.restore(reviewed);
  if (result === true) finishRecovery({
    values: reviewed.draft.values ?? [...presets[0].values], title: reviewed.draft.title ?? '',
  });
  else {
    setProblem(result);
    invalidateReview('The reviewed portrait is no longer available. Open a new review.');
  }
});
replaceButton.addEventListener('click', () => {
  if (!reviewed) return;
  const draft = { values: [...values], title };
  const result = storage.replace(draft, reviewed);
  if (result === true) finishRecovery(draft);
  else {
    setProblem(result);
    invalidateReview('The portrait was not saved. Open a new review before trying again.');
  }
});
window.addEventListener('storage', event => {
  if (event.key !== null && event.key !== sessionKey) return;
  try { if (event.storageArea === sessionStorage) return; }
  catch { /* Treat an unidentified storage event conservatively. */ }
  storage.externalChange();
  setProblem('conflict');
  if (storageDialog.open) invalidateReview('Storage changed during this review. Open a new review to continue.');
});

for (const slider of sliders) {
  slider.addEventListener('input', () => {
    values[Number(slider.dataset.source)] = Number(slider.value);
    refresh();
    edit(false);
    kick();
  });
  slider.addEventListener('change', () => edit(true));
}
for (const [i,b] of buttons.entries()) b.addEventListener('click', () => setValues(presets[i]!.values));
label.addEventListener('input', () => { title = label.value; refresh(); edit(false); });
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
element('pause').addEventListener('click',()=>{motionChoice=!playing();last=0;refresh();kick();});
reduced.addEventListener('change',()=>{last=0;refresh();kick();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){cancelAnimationFrame(drawId);drawId=0;last=0;}
  else kick();
});
window.addEventListener('pagehide',persist);
window.addEventListener('hashchange', () => {
  const incoming = fromHash(location.hash);
  if (!incoming && !previewing) return;
  if (storageDialog.open) {
    const changed = 'The portrait on screen changed. Open a new review.';
    invalidateReview(unsaved ? changed + ' ' + pendingLocalWarning : changed);
  }
  // The pending draft belongs to the local view we are leaving.
  if (!previewing) persist();
  previewing = incoming !== null;
  applyDraft(incoming ? { values: incoming, title: '' } : localDraft);
});

function onFullscreen() {
  const full=document.fullscreenElement===stage || stage.classList.contains('expanded');
  element('full').setAttribute('aria-label',full?'Exit fullscreen':'Fullscreen');
  element('full').title=full?'Exit fullscreen':'Fullscreen';
  updateSize();
}
let fullscreenPending = false;
element('full').addEventListener('click', async () => {
  if (fullscreenPending) return;
  const status = element('fullscreen-status');
  status.hidden = true;
  fullscreenPending = true;
  try {
    if (document.fullscreenElement === stage) await document.exitFullscreen();
    else if (stage.classList.contains('expanded')) { stage.classList.remove('expanded'); onFullscreen(); }
    else {
      try { await stage.requestFullscreen(); }
      catch { stage.classList.add('expanded'); onFullscreen(); }
    }
  } catch {
    status.textContent = 'Fullscreen could not be closed. Try again or press Escape.';
    status.hidden = false;
  } finally { fullscreenPending = false; }
});
document.addEventListener('fullscreenchange',onFullscreen);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && stage.classList.contains('expanded')){stage.classList.remove('expanded');onFullscreen();}
});

const share=element<HTMLDialogElement>('share-dialog');
const download=element<HTMLDialogElement>('download-dialog');
let copyRequest = 0;
element('share').addEventListener('click', () => {
  copyRequest++;
  element<HTMLInputElement>('share-url').value = configurationLink();
  element('copy-status').textContent = '';
  share.showModal();
});
element('copy').addEventListener('click', async () => {
  const request = ++copyRequest;
  const owns = () => share.open && request === copyRequest;
  const input = element<HTMLInputElement>('share-url');
  try {
    await copyLink(input.value, owns);
    if (owns()) element('copy-status').textContent = 'Configuration link copied.';
  } catch {
    if (!owns()) return;
    input.focus(); input.select();
    element('copy-status').textContent = 'Copy the selected link.';
  }
});
let downloadView = 0;
element('download').addEventListener('click', () => {
  downloadView++;
  element('print-status').textContent = '';
  download.showModal();
});
download.addEventListener('change',()=>{
  element('include-label').hidden=download.querySelector<HTMLInputElement>('input[name="print"]:checked')?.value!=='poster';
});

async function exportPng(snapshot: PortraitDraft, poster: boolean, includeTitle: boolean) {
  const picture=document.createElement('canvas');
  picture.width=2400;picture.height=3000;
  const c=picture.getContext('2d')!;
  c.scale(3,3);
  const final=compose(snapshot.values);
  background(c,width,height,final);
  c.save();
  if(poster){c.translate(50,16);c.scale(.875,.875);}
  sculpture(c,final,140);drift(c,final,1.8,130);
  c.restore();
  if(poster){
    c.strokeStyle='#d5b99947';c.lineWidth=.8;c.strokeRect(29,29,width-58,height-58);
    c.textAlign='center';
    if(includeTitle){
      const name=snapshot.title;
      c.font='italic 52px Georgia';
      const size=Math.max(22,Math.min(52,52*620/Math.max(1,c.measureText(name).width)));
      c.font=`italic ${size}px Georgia`;
      c.fillStyle='#eee1ce';c.fillText(name,width/2,881,640);
    }
    c.fillStyle='#c9a989';c.font='11px monospace';
    c.fillText('W H A T   K E E P S   U S   G O I N G',width/2,923);
  }
  let blob: Blob | null;
  try { blob = await new Promise<Blob | null>(resolve => picture.toBlob(resolve, 'image/png')); }
  finally { picture.width = picture.height = 0; }
  if (!blob) throw new Error('PNG encoding failed');
  const src = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = src;
    a.download = poster ? 'what-keeps-us-going-poster.png' : 'what-keeps-us-going-artwork.png';
    a.click();
  } finally { setTimeout(() => URL.revokeObjectURL(src), 1800); }
}
element('save-png').addEventListener('click', async () => {
  const button = element<HTMLButtonElement>('save-png');
  if (button.disabled) return;
  const view = downloadView;
  const owns = () => download.open && view === downloadView;
  const status = element('print-status');
  const poster = download.querySelector<HTMLInputElement>('input[name="print"]:checked')?.value === 'poster';
  const snapshot = { values: [...values], title: caption() };
  button.disabled = true;
  status.textContent = 'Preparing PNG…';
  try {
    await exportPng(snapshot, poster, element<HTMLInputElement>('include-title').checked);
    if (owns()) download.close();
  } catch {
    if (owns()) status.textContent = 'The PNG could not be saved. Try again.';
  } finally { button.disabled = false; }
});

new ResizeObserver(updateSize).observe(stage);
updateSize();refresh();showSession();kick();
