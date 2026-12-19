const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const slug = 'advent-of-slop-13-energy-sources';
const url = process.env.PLAY_URL || `http://127.0.0.1:4173/${slug}/`;
const capture = !process.env.PLAY_URL;
const names = ['artist','engineer','explorer','quiet-morning'];
const hash = settings => '#energy-v1=' + Buffer.from(settings.map(v=>v+100)).toString('base64url');
const dimensions = bytes => [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || undefined,args:['--no-sandbox']});
  const errors = [];
  if(capture) await fs.mkdir('qa-output',{recursive:true});

  async function open(w,h,mobile=false,quiet=false,fragment=''){
    const page = await browser.newPage({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile,acceptDownloads:true,reducedMotion:quiet?'reduce':'no-preference'});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.clock.install();
    const response=await page.goto(url+fragment);assert.ok(response.ok());
    await page.clock.pauseAt(new Date(Date.now()+2200));
    await page.clock.runFor(90);
    await frame(page);
    return page;
  }
  async function frame(page){
    const viewport=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.querySelector('.stage').clientWidth,document.querySelector('.stage').clientHeight]);
    assert.ok(viewport[1]<=viewport[0],`Horizontal overflow ${viewport.join(' ')}`);
    assert.ok(viewport[2]>245 && viewport[3]>245);
  }
  async function pixels(page){
    return page.locator('#portrait').evaluate(canvas=>{
      const sample=document.createElement('canvas');
      sample.width=96;sample.height=96;
      const ctx=sample.getContext('2d');
      ctx.drawImage(canvas,0,0,96,96);
      const data=ctx.getImageData(0,0,96,96).data;
      let fingerprint=2166136261,bright=0;
      for(let i=0;i<data.length;i+=4){
        for(let k=0;k<3;k++)fingerprint=Math.imul(fingerprint^data[i+k],16777619)>>>0;
        if(data[i]+data[i+1]+data[i+2]>240) bright++;
      }
      return {fingerprint,bright};
    });
  }
  async function change(page,index,value){
    await page.locator(`#source-${index}`).evaluate((slider,v)=>{
      slider.value=String(v);
      slider.dispatchEvent(new Event('input',{bubbles:true}));
      slider.dispatchEvent(new Event('change',{bubbles:true}));
    }, value);
    await page.clock.runFor(80);
  }
  async function download(page){
    const pending=page.waitForEvent('download');
    await page.getByRole('button',{name:'Save PNG'}).click();
    const file=await pending;
    assert.equal(await file.failure(),null);
    const bytes=await fs.readFile(await file.path());
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.deepEqual(dimensions(bytes),[2400,3000]);
    return [file,bytes];
  }
  async function samplePoster(page,bytes){
    const jpg=await page.evaluate(async data=>{
      const photo=new Image();photo.src='data:image/png;base64,'+data;
      await photo.decode();
      if(photo.naturalWidth!==2400||photo.naturalHeight!==3000)throw Error('Incorrect export size');
      const proof=document.createElement('canvas');proof.width=640;proof.height=800;
      proof.getContext('2d').drawImage(photo,0,0,640,800);
      return proof.toDataURL('image/jpeg',.88).split(',')[1];
    },bytes.toString('base64'));
    if(capture)await fs.writeFile('qa-output/poster-review.jpg',Buffer.from(jpg,'base64'));
  }

  try{
    const desktop=await open(1440,900);
    assert.equal(await desktop.title(),'What Keeps Us Going');
    const badge=desktop.locator('advent-badge');
    assert.equal(await badge.getAttribute('day'),'13');
    assert.equal(await badge.getAttribute('name'),'Energy sources');
    await badge.getByRole('button',{name:'Share'}).click();
    assert.match(await badge.getByRole('link',{name:'LinkedIn'}).getAttribute('href'),/linkedin.com/);
    await desktop.keyboard.press('Escape');
    assert.ok((await pixels(desktop)).bright>75,'The opening portrait is already developed');
    if(capture){
      await desktop.screenshot({path:'qa-output/desktop.jpg',type:'jpeg',quality:92});
      await desktop.setViewportSize({width:1200,height:630});
      await desktop.evaluate(()=>scrollTo(0,0));
      await desktop.clock.runFor(150);
      await frame(desktop);
      await desktop.screenshot({path:'public/preview.png'});
      assert.deepEqual(dimensions(await fs.readFile('public/preview.png')),[1200,630]);
      assert.ok((await pixels(desktop)).bright>85,'The resized portrait is painted in the share preview');
      await desktop.setViewportSize({width:1440,height:900});
      await desktop.clock.runFor(100);
    }
    await desktop.getByRole('button',{name:'Create my portrait'}).click();
    assert.equal(await desktop.evaluate(()=>document.activeElement.id),'source-0');
    await desktop.getByRole('button',{name:'Pause animation'}).click();
    await desktop.clock.runFor(100);
    const held=await pixels(desktop);
    await desktop.clock.runFor(1300);
    assert.deepEqual(await pixels(desktop),held);
    await desktop.getByRole('button',{name:'Fullscreen',exact:true}).click();
    assert.ok(await desktop.evaluate(()=>document.fullscreenElement||document.querySelector('.expanded') ? true:false));
    await desktop.getByRole('button',{name:'Exit fullscreen'}).click();
    await desktop.close();

    const quiet=await open(1440,900,false,true);
    assert.equal(await quiet.locator('#pause').textContent(),'Resume animation');
    const distinct=new Set();
    for(let i=0;i<4;i++){
      await quiet.locator(`[data-preset="${i}"]`).click();
      await quiet.clock.runFor(110);
      distinct.add((await pixels(quiet)).fingerprint);
      if(capture) await quiet.locator('.stage').screenshot({path:`qa-output/${names[i]}.jpg`,type:'jpeg',quality:93});
    }
    assert.equal(distinct.size,4);
    await quiet.getByRole('button',{name:'Reset',exact:true}).click();
    await quiet.clock.runFor(100);
    const zero=await pixels(quiet);
    assert.equal(await quiet.locator('#positive').textContent(),'None marked');
    assert.equal(await quiet.locator('#negative').textContent(),'None marked');
    for(let i=0;i<19;i++){
      await change(quiet,i,96);
      const plus=await pixels(quiet);
      assert.notEqual(plus.fingerprint,zero.fingerprint,`Positive slider ${i} must affect pixels`);
      await change(quiet,i,-96);
      const minus=await pixels(quiet);
      assert.notEqual(minus.fingerprint,zero.fingerprint,`Negative slider ${i} must affect pixels`);
      assert.notEqual(minus.fingerprint,plus.fingerprint,`Slider ${i} must distinguish signs`);
      await change(quiet,i,0);
      assert.deepEqual(await pixels(quiet),zero,`Slider ${i} must return to the same neutral image`);
    }
    const restore=await open(1440,900,false,true,hash(Array(19).fill(100)));
    const drain=await open(1440,900,false,true,hash(Array(19).fill(-100)));
    assert.equal(await restore.locator('#positive').textContent(),'Sleep +100');
    assert.equal(await drain.locator('#negative').textContent(),'Sleep −100');
    assert.notEqual((await pixels(restore)).fingerprint,(await pixels(drain)).fingerprint);
    assert.ok((await pixels(drain)).bright>25);
    await restore.close();await drain.close();
    await quiet.getByRole('button',{name:'Randomize'}).click();
    await quiet.clock.runFor(100);
    assert.notEqual((await pixels(quiet)).fingerprint,zero.fingerprint);
    await quiet.locator('[data-preset="0"]').click();
    await quiet.clock.runFor(100);
    await quiet.locator('#local-title').fill('Still Becoming');
    await quiet.getByRole('button',{name:'Share configuration'}).click();
    const shared=await quiet.locator('#share-url').inputValue();
    assert.ok(!shared.includes('Still') && new URL(shared).hash.startsWith('#energy-v1='));
    await quiet.getByRole('button',{name:'Copy link'}).click();
    assert.match(await quiet.locator('#copy-status').textContent(),/copied|selected link/);
    await quiet.getByRole('button',{name:'Close sharing'}).click();
    const copied=await open(1440,900,false,true,new URL(shared).hash);
    assert.equal(await copied.locator('#local-title').inputValue(),'');
    assert.deepEqual(await pixels(copied),await pixels(quiet),'Shared settings reproduce the same picture');
    await copied.close();
    await quiet.reload();
    await quiet.clock.runFor(100);
    assert.equal(await quiet.locator('#local-title').inputValue(),'Still Becoming');
    await quiet.getByRole('button',{name:'Download artwork'}).click();
    const [art]=await download(quiet);
    assert.equal(art.suggestedFilename(),'what-keeps-us-going-artwork.png');
    await quiet.getByRole('button',{name:'Download artwork'}).click();
    await quiet.getByRole('radio',{name:'Gallery poster'}).check();
    assert.ok(await quiet.getByRole('checkbox',{name:'Include title'}).isVisible());
    const [poster,bytes]=await download(quiet);
    assert.equal(poster.suggestedFilename(),'what-keeps-us-going-poster.png');
    if(capture)await poster.saveAs('qa-output/gallery-poster.png');
    await samplePoster(quiet,bytes);
    await quiet.close();

    const mobile=await open(390,844,true);
    if(capture)await mobile.screenshot({path:'qa-output/mobile.jpg',type:'jpeg',quality:90});
    await mobile.locator('.groups summary').nth(1).tap();
    assert.equal(await mobile.locator('.groups details').nth(1).evaluate(d=>d.open),true);
    await mobile.locator('[data-preset="2"]').tap();
    await mobile.clock.runFor(500);
    assert.equal(await mobile.locator('#portrait-name').textContent(),'The Explorer');
    await frame(mobile);
    if(!capture){
      const og=await mobile.locator('meta[property="og:image"]').getAttribute('content');
      assert.equal(og,url+'preview.png');
      const picture=await mobile.request.get(og);assert.ok(picture.ok());
      assert.deepEqual(dimensions(await picture.body()),[1200,630]);
    }
    await mobile.close();
    assert.deepEqual(errors,[]);
    console.log('Chromium 1440 × 900 and 390 × 844: all 19 inputs visibly change both signs, four distinct presets, neutral/positive/negative endpoints, pause/fullscreen, local title, private deterministic sharing, both 2400 × 3000 PNGs, Advent sharing, and no browser errors.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
