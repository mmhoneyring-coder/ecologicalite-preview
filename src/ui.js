(async()=>{
// View modules stay local to the UI. The game engine has no dependency on them.
const view={};
/* BEGIN ./renderer.mjs — preserve ecology/progression; renderer and score-view are display code. */
view["./renderer.mjs"]=(()=>{
const SCALES=Object.freeze({plant:1.2,herb:1.4,carn:1.8});
const MARKERS=Object.freeze({dormant:{relativeScale:.75,base:'plant',tint:[.52,.7,.5]},corpse:{relativeScale:.65,base:'carn',tint:[.6,.6,.6]}});
// Derived display buffers only: retain the original silhouette/alpha and assets.
function markerPixels(source,style){
  const out=new Uint8ClampedArray(source);
  for(let i=0;i<out.length;i+=4){const gray=.2126*source[i]+.7152*source[i+1]+.0722*source[i+2];for(let c=0;c<3;c++)out[i+c]=gray*style.tint[c];}
  return out;
}
// Shared draw/hit geometry in CSS pixels. ID tracking is separate from simulation state.
function spriteRect(p,type,images,scales,cell,ox=0,oy=0){
  const im=images[type],base=cell*scales[type],ratio=im.width/im.height;
  const w=ratio>=1?base:base*ratio,h=ratio>=1?base/ratio:base;
  return {x:Math.round(ox+(p.x+.5)*cell-w/2),y:Math.round(oy+(p.y+.5)*cell-h/2),w:Math.max(1,Math.round(w)),h:Math.max(1,Math.round(h))};
}
function hitAnimals(drawn,images,x,y){
  const hits=[];
  for(let i=drawn.length-1;i>=0;i--){const d=drawn[i],r=d.rect;
    if(x<r.x||y<r.y||x>=r.x+r.w||y>=r.y+r.h)continue;
    const im=images[d.type],sx=Math.floor((x-r.x)*im.width/r.w),sy=Math.floor((y-r.y)*im.height/r.h);
    if(!im.hitAlpha||im.hitAlpha[(sy*im.width+sx)*4+3]>0)hits.push(d);
  }
  return hits;
}
function hitAnimal(drawn,images,x,y){return hitAnimals(drawn,images,x,y)[0]||null;}
class AnimalObservation {
  constructor(){this.reset();}
  reset(){this.pinnedId=null;}
  pin(target){if(target)this.pinnedId=target.id;}
  resolve(world,cfg,hover){
    const animals=[...world.herbs,...world.carns],find=id=>animals.find(a=>a.alive&&a.id===id);
    const pinned=find(this.pinnedId);if(!pinned)this.pinnedId=null;
    const hovered=hover&&find(hover.id),a=hovered||pinned;
    return a?{id:a.id,type:a.type,hp:a.hp,maxHp:a.type==='herb'?cfg.herbMax:cfg.carnMax,mode:hovered?'hover':'pin',pinned:a.id===this.pinnedId}:null;
  }
}
function activityReading(world,effective){
  const current=world.activityPlantPool,threshold=effective.cfg.activityPlantThreshold;
  return {current,threshold,fraction:Math.max(0,Math.min(1,current/threshold))};
}
function paintActivity(meter,fill,label,reading){
  const {current,threshold,fraction}=reading;fill.style.height=`${fraction*100}%`;
  label.textContent=`${current} / ${threshold}`;meter.setAttribute('aria-valuemax',threshold);meter.setAttribute('aria-valuenow',current);meter.setAttribute('aria-valuetext',`${current} / ${threshold}`);
}
// Same sizing/centering rule as the unchanged reference tuner; rendering never accesses RNG or writes world state.
function drawWorld(canvas,world,cfg,images,scales=SCALES,dpr=Math.min(2,window.devicePixelRatio||1),pinnedId=null){
  const cssW=canvas.clientWidth||700,cssH=cssW*cfg.rows/cfg.cols;
  if(canvas.width!==Math.round(cssW*dpr)||canvas.height!==Math.round(cssH*dpr)){
    canvas.width=Math.round(cssW*dpr);canvas.height=Math.round(cssH*dpr);canvas.style.height=cssH+'px';
  }
  const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingEnabled=false;
  ctx.clearRect(0,0,cssW,cssH);ctx.fillStyle='#04070b';ctx.fillRect(0,0,cssW,cssH);
  const cell=Math.min(cssW/cfg.cols,cssH/cfg.rows),ox=(cssW-cell*cfg.cols)/2,oy=(cssH-cell*cfg.rows)/2;
  ctx.strokeStyle='rgba(150,170,195,.07)';ctx.lineWidth=1;
  for(let x=1;x<cfg.cols;x++){const p=Math.round(ox+x*cell)+.5;ctx.beginPath();ctx.moveTo(p,oy);ctx.lineTo(p,oy+cfg.rows*cell);ctx.stroke();}
  for(let y=1;y<cfg.rows;y++){const p=Math.round(oy+y*cell)+.5;ctx.beginPath();ctx.moveTo(ox,p);ctx.lineTo(ox+cfg.cols*cell,p);ctx.stroke();}
  const marker=(p,kind)=>{const style=MARKERS[kind],rect=spriteRect(p,style.base,images,{...scales,[style.base]:scales[style.base]*style.relativeScale},cell,ox,oy);ctx.drawImage(images.markers?.[kind]||images[style.base],rect.x,rect.y,rect.w,rect.h);};
  for(const p of world.plantSites.values())if(p.state!=='alive')marker(p,'dormant');
  for(const p of world.corpses)marker(p,'corpse');
  const drawn=[],draw=(p,type)=>{const rect=spriteRect(p,type,images,scales,cell,ox,oy);
    ctx.drawImage(images[type],rect.x,rect.y,rect.w,rect.h);
    if(type!=='plant')drawn.push({id:p.id,type,rect});};
  for(const p of world.plantSites.values())if(p.state==='alive')draw(p,'plant');
  for(const a of world.herbs)if(a.alive)draw(a,'herb');
  for(const a of world.carns)if(a.alive)draw(a,'carn');
  const pinned=drawn.find(d=>d.id===pinnedId);
  if(pinned){const r=pinned.rect;ctx.strokeStyle='#d4e5cc';ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.strokeRect(r.x-2,r.y-2,r.w+4,r.h+4);ctx.setLineDash([]);}
  return drawn;
}
async function loadImages(sources={}){const images={};await Promise.all([['plant','plant'],['herb','herbivore'],['carn','carnivore']].map(([type,file])=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{try{const mask=document.createElement('canvas');mask.width=im.width;mask.height=im.height;const ctx=mask.getContext('2d');ctx.drawImage(im,0,0);im.hitAlpha=ctx.getImageData(0,0,im.width,im.height).data;images[type]=im;resolve();}catch(error){reject(error);}};im.onerror=()=>reject(new Error('指定画像を読み込めません: '+file));im.src=sources[type]||'./assets/'+file+'.png';})));
  images.markers={};for(const [kind,style] of Object.entries(MARKERS)){
    const source=images[style.base],canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;
    const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(source.width,source.height);pixels.data.set(markerPixels(source.hitAlpha,style));ctx.putImageData(pixels,0,0);images.markers[kind]=canvas;
  }return images;
}

return {SCALES,MARKERS,markerPixels,spriteRect,hitAnimal,hitAnimals,AnimalObservation,activityReading,paintActivity,drawWorld,loadImages};
})();
/* END ./renderer.mjs */

/* BEGIN ./score-view.mjs — preserve ecology/progression; renderer and score-view are display code. */
view["./score-view.mjs"]=(()=>{
// Presentation only. Read settled Stage results and the existing live Set score;
// never award points or read/write the simulation RNG here.
const formatScore=n=>Math.round(Number(n)||0).toLocaleString('ja-JP');
function scoreView(d){
  const settled=d.results.filter(r=>r.set===d.set),points=[{x:0,y:0}],rows=[];
  let cumulative=0;
  for(let stage=1;stage<=6;stage++){
    const result=settled.find(r=>r.stage===stage);
    if(result){
      cumulative+=result.score.total;points.push({x:stage,y:cumulative});
      rows.push({stage,score:result.score.total,cumulative,state:'確定'});
    }else if(stage===d.stage&&d.phase==='running'){
      points.push({x:stage-1+Math.max(0,Math.min(1,d.stageTurn/d.stageLength)),y:d.setScore});
      rows.push({stage,score:d.score.total,cumulative:d.setScore,state:'進行中'});
    }else rows.push({stage,score:null,cumulative:null,state:'未開始'});
  }
  const raw=Math.max(100,d.setScore)/4,power=10**Math.floor(Math.log10(raw));
  const step=[1,2,2.5,5,10].find(n=>n*power>=raw)*power;
  return {set:d.set,total:d.setScore,points,rows,ceiling:step*4,live:d.phase==='running'};
}
function runTotals(results){
  const sets=[1,2].map(set=>results.filter(r=>r.set===set).reduce((n,r)=>n+r.score.total,0));
  return {sets,total:sets.reduce((a,b)=>a+b,0)};
}
function paintScoreGraph(svg,tbody,heading,d){
  const v=scoreView(d),x=n=>48+n*49,y=n=>160-132*n/v.ceiling;
  heading.textContent=`SET ${v.set} · 累計得点`;
  svg.dataset.set=v.set;svg.dataset.total=v.total;svg.dataset.live=v.live;
  svg.dataset.stagePosition=v.points.at(-1).x;
  svg.setAttribute('aria-label',`SET ${v.set} 累計得点 ${formatScore(v.total)}点。横軸STAGE、縦軸SET累計。${v.live?'進行中。':''}各STAGEの点数は下の詳細で確認できます。`);
  const grid=Array.from({length:5},(_,i)=>{const value=i*v.ceiling/4,py=y(value);return `<line x1="48" y1="${py}" x2="342" y2="${py}" class="score-grid"/><text x="40" y="${py+4}" text-anchor="end">${formatScore(value)}</text>`;}).join('');
  const labels=Array.from({length:7},(_,i)=>`<text x="${x(i)}" y="180" text-anchor="middle">${i}</text>`).join('');
  const coordinates=v.points.map(p=>`${x(p.x)},${y(p.y)}`).join(' '),last=v.points.at(-1);
  const dots=v.points.slice(1).map((p,i)=>`<circle cx="${x(p.x)}" cy="${y(p.y)}" r="${v.live&&i===v.points.length-2?4:3}" class="${v.live&&i===v.points.length-2?'score-live':'score-point'}"/>`).join('');
  svg.innerHTML=`<text x="48" y="14">SET累計</text>${grid}${labels}<text x="342" y="203" text-anchor="end">STAGE</text><polygon points="48,160 ${coordinates} ${x(last.x)},160" class="score-area"/><polyline points="${coordinates}" class="score-line"/>${dots}`;
  // Update cells only: do not replace the details element or steal focus while open.
  if(!tbody.children.length)for(let i=1;i<=6;i++){
    const tr=tbody.ownerDocument.createElement('tr'),th=tbody.ownerDocument.createElement('th');
    th.scope='row';th.textContent=`STAGE ${i}`;tr.append(th);
    for(let n=0;n<3;n++)tr.append(tbody.ownerDocument.createElement('td'));tbody.append(tr);
  }
  v.rows.forEach((r,i)=>{const row=tbody.children[i];row.dataset.state=r.state;row.children[1].textContent=r.score===null?'—':formatScore(r.score);row.children[2].textContent=r.cumulative===null?'—':formatScore(r.cumulative);row.children[3].textContent=r.state;});
  return v;
}

return {formatScore,scoreView,runTotals,paintScoreGraph};
})();
/* END ./score-view.mjs */

/* BEGIN ./pointer-input.mjs — preserve ecology/progression; renderer and score-view are display code. */
view["./pointer-input.mjs"]=(()=>{
// Pointer handling stays outside simulation state. A scrolling gesture is not a tap.
function bindAnimalPointer(canvas,{hit,hover,select,clearHover}){
  let down=null;
  canvas.onpointerdown=e=>{
    if(e.isPrimary===false||e.button!==0){down=null;return;}
    down={id:e.pointerId,x:e.clientX,y:e.clientY,target:hit(e.clientX,e.clientY),moved:false};
  };
  canvas.onpointermove=e=>{
    if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>10)down.moved=true;
    if(e.pointerType==='mouse'||e.pointerType==='pen')hover(e.clientX,e.clientY);
  };
  canvas.onpointerup=e=>{
    const tap=down;down=null;
    if(tap&&tap.id===e.pointerId&&!tap.moved&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=10){
      select(tap.target);if(e.pointerType==='touch')clearHover();
    }
  };
  canvas.onpointercancel=()=>{down=null;clearHover();};
  canvas.onpointerleave=()=>{down=null;clearHover();};
}

return {bindAnimalPointer};
})();
/* END ./pointer-input.mjs */


for (const [type, source] of Object.entries(assetSources)) {
  document.documentElement.style.setProperty('--'+type+'-img', 'url("'+source+'")');
}

const {createEngine}=V1R["./core.mjs"];
const {pairedWorld,worldState}=V1R["./pairing.mjs"];
const {offerAbilities,DEFAULT_SEED,SET_TEXT,FixedClock}=V1R["./session.mjs"];
const {createRunSession}=V1R["./set1-session.mjs"];
const {drawWorld,loadImages,hitAnimal,hitAnimals,AnimalObservation,activityReading,paintActivity}=view["./renderer.mjs"];
const {formatScore,paintScoreGraph,runTotals}=view["./score-view.mjs"];
const {loadConfig}=V1R["./environment.mjs"];
const {bindAnimalPointer}=view["./pointer-input.mjs"];
const $=id=>document.getElementById(id),api={createEngine,pairedWorld,worldState};
let base,images,session,clock,raf=0,selected=null,seed=DEFAULT_SEED,speed=1,paused=false;
const CHOICE_CONFIRM_MS=200;
const BEST_SCORE_VERSION='v1r-score-1';
const BEST_STORAGE_KEY=`ecologicalite.bestRuns.${BEST_SCORE_VERSION}`;
const MANUAL_STORAGE_KEY=`ecologicalite.savedRuns.${BEST_SCORE_VERSION}`;
const BEST_LIMIT=3,MANUAL_LIMIT=10;
let currentRunSnapshot=null,bestReturnView='best',resultMode='',currentBestOutcome=null;
const observation=new AnimalObservation();let pointer=null,drawn=[];
const previewButtons=[...document.querySelectorAll('[data-layout-preview]')];
function setSelectionInspecting(on){
  const overlay=document.querySelector('.ability-overlay'),button=$('selection-return');
  if(!overlay||!button)return;
  const hasVisibleSelection=[...overlay.querySelectorAll('section')].some(section=>!section.hidden);
  const active=Boolean(on&&hasVisibleSelection);
  overlay.classList.toggle('is-inspecting',active);
  button.hidden=!active;
}
function placeResultAction(mode){
  const card=document.querySelector('#result .restored-result-card'),details=card?.querySelector('details'),action=$('replay');
  if(!card||!details||!action)return;
  details.before(action);
}
function setLayoutPreview(mode){
  for(const b of previewButtons)b.setAttribute('aria-pressed',String(b.dataset.layoutPreview===mode));
  if(session)paint();
}

const number=n=>Number(n.toFixed(2)).toLocaleString('ja-JP');
const SCORE_TARGET_TEXT=Object.freeze({
  N_FEED_SCORE:'植物摂食・捕食',
  N_BIRTH_SCORE:'草食出生・肉食出生',
  N_SURV_SCORE:'草食生存・肉食生存',
  N_HERB_SCORE:'植物摂食・草食出生・草食生存',
  N_CARN_SCORE:'捕食・肉食出生・肉食生存'
});
function normalAbilityTip(id){
  const a=session.engine.NORMAL_ABILITIES[id],v=session.engine.values.normal[id];if(!a)return '';
  const cap=session.engine.values.normalStackCap;
  if(a.kind==='score')return `${SCORE_TARGET_TEXT[id]}の得点が1回の取得につき +${number(Number(v)*100)}%。最大${cap}回。`;
  if(a.kind==='oneShot')return `取得時に${id==='N_BURST_HERBS'?'草食':'植物'}を${number(Number(v))}${id==='N_BURST_HERBS'?'体':'個'}追加。最大${cap}回。`;
  const effects={N_HERB_GAIN:`植物摂食時のHP回復量 +${v}`,N_CARN_GAIN:`捕食時のHP回復量 +${v}`,N_HERB_CHILD:`生まれる草食の初期HP +${v}`,N_CARN_CHILD:`生まれる肉食の初期HP +${v}`,N_ACTIVITY_PLANTS:`植物1個の生成に必要な活動値 -${v}`};
  return `${effects[id]||a.name}（1回の取得につき）。最大${cap}回。`;
}
function normalChoiceSummary(id){
  const a=session.engine.NORMAL_ABILITIES[id],stack=(session.state.normalStacks[id]||0)+1,cap=session.engine.values.normalStackCap;
  if(a.kind==='score')return `${SCORE_TARGET_TEXT[id]} +${number(session.engine.values.normal[id]*100)}%・${stack}/${cap}`;
  return `${stack}/${cap}`;
}
function renderOwned(d){
  const root=$('owned-abilities');if(!root)return;
  const mobile=matchMedia('(orientation:portrait) and (max-width:700px)').matches;
  const signature=JSON.stringify([mobile,d.setRewards,session.history.map(h=>[h.set,h.stage,h.id])]);
  if(root.dataset.signature===signature)return;
  root.dataset.signature=signature;root.replaceChildren();
  const acquired=[];
  for(let set=1;set<=2;set++){
    const setId=d.setRewards[set-1];
    if(setId)acquired.push({kind:'set',id:setId,name:SET_TEXT[setId][0],tip:SET_TEXT[setId][1]});
    for(const h of session.history.filter(x=>x.set===set)){
      const name=session.engine.NORMAL_ABILITIES[h.id]?.name||h.id;
      acquired.push({kind:'normal',id:h.id,name,tip:normalAbilityTip(h.id)});
    }
  }
  $('mobile-owned-count').textContent=`${acquired.length} / 12`;
  let display=acquired;
  if(mobile){
    const grouped=new Map();
    for(const item of acquired){const entry=grouped.get(item.id);if(entry)entry.count++;else grouped.set(item.id,{...item,count:1});}
    display=[...grouped.values()];
    root.dataset.compact=display.length>4?'two':'one';
    if(!display.length){const empty=document.createElement('div');empty.className='mobile-owned-empty';empty.textContent='未取得';root.append(empty);}
  }else delete root.dataset.compact;
  for(let i=0;i<(mobile?display.length:12);i++){
    const item=display[i],slot=document.createElement('div');
    slot.className='ability-slot'+(item?` ability-item ${item.kind}-slot`:' empty');
    slot.textContent=item?.name||'—';
    if(mobile&&item){const short={N_FEED_SCORE:'摂食得点↑',N_BIRTH_SCORE:'繁殖得点↑',N_SURV_SCORE:'生存得点↑',N_HERB_SCORE:'草食得点↑',N_CARN_SCORE:'肉食得点↑',N_HERB_GAIN:'草食回復+2',N_CARN_GAIN:'肉食回復+10',N_HERB_CHILD:'草食子HP+10',N_CARN_CHILD:'肉食子HP+15',N_ACTIVITY_PLANTS:'活動pt−1',N_BURST_PLANTS:'植物投入+12',N_BURST_HERBS:'草食投入+3',S_CARN_HIGH_HP_SENSE:'肉食獲物察知',S_EATEN_PLANT_DORMANCY:'被食植物再生'};slot.textContent=short[item.id]||item.name;}
    if(mobile&&item?.count>1){const count=document.createElement('b');count.className='owned-count';count.textContent=`×${item.count}`;slot.append(count);}
    if(item){slot.tabIndex=0;slot.dataset.tip=mobile?item.name+'：'+item.tip:item.tip;slot.setAttribute('role','button');slot.setAttribute('aria-label',`${item.name}の効果を表示`);}
    else slot.tabIndex=-1;
    root.append(slot);
  }
}

let tapCycle=null;
function canvasPoint(clientX,clientY){const r=$('field').getBoundingClientRect();return {x:(clientX-r.left)*$('field').clientWidth/r.width,y:(clientY-r.top)*$('field').clientHeight/r.height};}
function hovered(){if(!pointer)return null;const p=canvasPoint(pointer.x,pointer.y);return hitAnimal(drawn,images,p.x,p.y);}
function cycledHit(clientX,clientY){
  const p=canvasPoint(clientX,clientY);
  const cell=$('field').clientWidth/Math.max(1,Number(session.cfg?.cols)||1);
  const pad=Math.max(3,cell*.3),ranked=[];
  for(let i=drawn.length-1;i>=0;i--){
    const d=drawn[i],r=d.rect;
    if(p.x<r.x-pad||p.y<r.y-pad||p.x>=r.x+r.w+pad||p.y>=r.y+r.h+pad)continue;
    const direct=hitAnimal([d],images,p.x,p.y)?2:(p.x>=r.x&&p.y>=r.y&&p.x<r.x+r.w&&p.y<r.y+r.h?1:0);
    const cx=r.x+r.w/2,cy=r.y+r.h/2;
    ranked.push({d,direct,dist:(p.x-cx)**2+(p.y-cy)**2,order:i});
  }
  ranked.sort((a,b)=>b.direct-a.direct||a.dist-b.dist||b.order-a.order);
  const hits=ranked.map(x=>x.d);
  if(!hits.length){tapCycle=null;return null;}
  const ids=hits.map(d=>`${d.type}:${d.id}`).join('|'),now=performance.now();
  const same=Boolean(tapCycle&&tapCycle.ids===ids&&now-tapCycle.time<=1600&&Math.hypot(clientX-tapCycle.x,clientY-tapCycle.y)<=16);
  const index=same?(tapCycle.index+1)%hits.length:0;
  tapCycle={x:clientX,y:clientY,ids,index,time:now};
  return hits[index];
}
function observe(){
  const target=observation.resolve(session.world,session.effective.cfg,hovered()),el=$('animal-hp'),species=$('animal-species');
  el.dataset.targetId=target?.id??'';el.dataset.mode=target?.mode??'';el.dataset.pinnedId=observation.pinnedId??'';
  $('animal-id').lastChild.textContent=target?`#${target.id}`:'—';
  $('animal-hp-values').textContent=target?`${target.hp} / ${target.maxHp}`:'—';
  species.className=`hp-species ${target?(target.type==='herb'?'herb-icon':'carn-icon'):'none-icon'}`;
  el.dataset.kind=target?.type||'';const hpFill=$('animal-hp-fill');if(hpFill)hpFill.style.width=target?`${Math.max(0,Math.min(100,target.hp/target.maxHp*100))}%`:'0%';
  $('unpin').hidden=observation.pinnedId===null;$('field').style.cursor=hovered()?'pointer':'default';
}
function updatePlaybackControls(){
  const play=$('play-toggle'),cycle=$('speed-cycle');
  if(play){
    const available=Boolean(clock)&&!session?.done&&session?.phase==='running';
    play.disabled=!available;play.textContent=paused?'▶':'⏸';play.setAttribute('aria-label',paused?'再生':'一時停止');play.setAttribute('aria-pressed',String(paused));play.classList.toggle('is-paused',paused);
  }
  if(cycle){cycle.textContent=`${speed}×`;cycle.setAttribute('aria-label',`再生速度 ${speed}倍`);}
}
function setPaused(next){
  if(!clock||session?.done)return;next=Boolean(next);if(next===paused){updatePlaybackControls();return;}
  if(next){
    const changed=clock.advance(performance.now());cancelAnimationFrame(raf);raf=0;paused=true;if(changed)paint();else updatePlaybackControls();
    if(session.done){paused=false;paint();finish();}
  }else{
    paused=false;clock.lastMs=performance.now();updatePlaybackControls();raf=requestAnimationFrame(frame);
  }
}
function cycleSpeed(){
  const values=[1,4,8],next=values[(values.indexOf(speed)+1)%values.length],now=performance.now();
  if(clock){if(paused)clock.speed=next;else clock.setSpeed(next,now);}speed=next;paint();
  if(clock&&session.done){cancelAnimationFrame(raf);paused=false;finish();}
}
function paint(){
  observation.resolve(session.world,session.effective.cfg,null);
  drawn=drawWorld($('field'),session.world,session.cfg,images,undefined,undefined,observation.pinnedId);observe();
  const activity=activityReading(session.world,session.effective);paintActivity($('activity-meter'),$('activity-fill'),$('activity-value'),activity);$('activity-max').textContent=number(activity.threshold);$('activity-current').textContent=number(activity.current);const d=session.diagnostic();
  for(const [id,k] of [['p','plants'],['h','herbs'],['c','carns']])$(id).textContent=d[k];
  $('set-badge').textContent=`SET ${d.set} / 2`;$('stage-current').textContent=String(d.stage).padStart(2,'0');$('stage-badge').setAttribute('aria-label',`SET ${d.set} / 2 · STAGE ${String(d.stage).padStart(2,'0')} / 06`);$('graph-stage-count').textContent=`${d.stage} / 6`;
  $('map-size').textContent=`${session.cfg.cols} × ${session.cfg.rows}`;
  document.documentElement.style.setProperty('--board-ratio',String(session.cfg.cols/session.cfg.rows));
  $('turn').textContent=`T${d.stageTurn} / ${d.stageLength}`;$('time').textContent=`${(d.stageTurn/4).toFixed(1)} / ${(d.stageLength/4).toFixed(1)}秒`;
  $('set-turn').textContent=`SET ${d.set} T${d.turn} / ${d.setLimit} · このSET ${formatScore(d.setScore)}点`;
  $('score-label').textContent=`SCORE · SET ${d.set}`;
  $('score').textContent=formatScore(d.setScore);$('progress').max=d.stageLength;$('progress').value=d.stageTurn;
  $('playback-rate').textContent=`${4*speed}T / 秒 · ${speed}x`;
  updatePlaybackControls();
  $('score-panel').hidden=false;
  paintScoreGraph($('score-graph'),$('stage-score-rows'),$('score-graph-heading'),d);if(!$('graph-detail-overlay').hidden)renderGraphDetails();
  $('owned').textContent=Object.entries(d.normalStacks).map(([id,n])=>`${session.engine.NORMAL_ABILITIES[id].name} ×${n}`).join(' ／ ')||'通常能力：未取得';renderOwned(d);
  $('copy-results').disabled=$('mobile-copy-results').disabled=session.results.length===0;
  $('diagnostic').textContent=JSON.stringify(d,null,2);
}
function confirmChoice(container,button,action){
  if(!container||!button||container.classList.contains('is-confirming'))return;
  container.classList.add('is-confirming');button.classList.add('is-confirming');
  for(const b of container.querySelectorAll('button'))b.disabled=true;
  setTimeout(()=>{container.classList.remove('is-confirming');button.classList.remove('is-confirming');action();},CHOICE_CONFIRM_MS);
}
function normalizeRunSnapshot(x){
  if(!x||typeof x!=='object')return null;
  if(x.id)return x;
  if(!x.fingerprint)return null;
  const last=(x.stages||[]).at(-1)||{};
  return {...x,
    id:`github::${x.fingerprint}`,savedAt:x.savedAt||x.completedAt||'',
    events:x.ecology||{},sets:(x.setAbilities||[]).map(v=>v.id),
    normal:Object.fromEntries((x.normalAbilities||[]).map(v=>[v.id,v.count])),
    finalCounts:{plants:last.plants||0,herbs:last.herbs||0,carns:last.carns||0},
    record:{results:(x.stages||[]).map(v=>({set:v.set,stage:v.stage,score:{total:v.score}}))}
  };
}
function safeLoad(key){try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v.map(normalizeRunSnapshot).filter(Boolean):[];}catch(_){return [];}}
function safeSave(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch(_){return false;}}
function snapshotId(snapshot){
  const h=(snapshot?.record?.selectionHistory||[]).map(x=>`${x.set||''}:${x.stage||''}:${x.id||x.selected?.id||''}`).join('|');
  return `${snapshot.seed}::${snapshot.score}::${h}`;
}
function makeRunSnapshot(){
  const record=session.runRecord(),totals=runTotals(session.results),score=Math.round(session.runScore());
  const events=session.results.reduce((a,r)=>{for(const [k,v] of Object.entries(r.events||{}))a[k]=(a[k]||0)+(Number(v)||0);return a;},{});
  const last=session.results.at(-1),normal={...session.state.normalStacks},sets=[...session.state.setRewards];
  const snapshot={version:BEST_SCORE_VERSION,savedAt:new Date().toISOString(),seed,score,setScores:totals.sets.map(x=>Math.round(x)),events,finalCounts:last?.counts||null,sets,normal,record};
  snapshot.id=snapshotId(snapshot);return snapshot;
}
function autoSaveBest(snapshot){
  const list=safeLoad(BEST_STORAGE_KEY);
  const prior=list.findIndex(x=>x.id===snapshot.id);
  if(prior>=0)return {rank:prior+1,isNew:false};
  list.push(snapshot);
  list.sort((a,b)=>(b.score||0)-(a.score||0)||String(a.savedAt||'').localeCompare(String(b.savedAt||'')));
  const rank=list.findIndex(x=>x.id===snapshot.id)+1;
  const ok=safeSave(BEST_STORAGE_KEY,list.slice(0,BEST_LIMIT));
  return {rank:rank<=BEST_LIMIT&&ok?rank:null,isNew:rank<=BEST_LIMIT&&ok};
}
function isManualSaved(snapshot){return safeLoad(MANUAL_STORAGE_KEY).some(x=>x?.id===snapshot?.id);}
function saveManual(snapshot){
  if(!snapshot)return {ok:false,message:'保存対象がありません。'};const list=safeLoad(MANUAL_STORAGE_KEY);if(list.some(x=>x?.id===snapshot.id))return {ok:true,duplicate:true};
  if(list.length>=MANUAL_LIMIT)return {ok:false,message:'保存できるランは10件までです。保存したランを削除してください。'};
  list.unshift({...snapshot,savedAt:new Date().toISOString()});return {ok:safeSave(MANUAL_STORAGE_KEY,list)};
}
function bestOverlay(){
  let o=$('best-overlay');if(o)return o;o=document.createElement('div');o.id='best-overlay';o.className='restored-board-overlay';o.hidden=true;o.innerHTML='<div class="restored-board-card"><div class="restored-board-head"><h2 id="best-title">BEST SCORE</h2><button id="best-close" type="button" aria-label="閉じる">×</button></div><div id="best-content"></div></div>';document.querySelector('.board').append(o);$('best-close').onclick=()=>{o.hidden=true;};return o;
}
function formatDate(iso){try{return new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(iso));}catch(_){return iso||'—';}}
function abilitySummary(snapshot){
  const sets=(snapshot.sets||[]).map(id=>SET_TEXT[id]?.[0]||id).filter(Boolean);
  const normal=Object.entries(snapshot.normal||{}).filter(([,n])=>n>0).map(([id,n])=>`${session.engine.NORMAL_ABILITIES[id]?.name||id}${n>1?` ×${n}`:''}`);
  return `SET能力：${sets.join(' / ')||'—'}<br>通常能力：${normal.join(' / ')||'—'}`;
}
function addButton(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;}
function showBestScore(){
  const o=bestOverlay(),root=$('best-content');$('result').hidden=true;o.hidden=false;$('best-title').textContent=currentBestOutcome?.isNew?`BEST SCORE · NEW RECORD #${currentBestOutcome.rank}`:'BEST SCORE';bestReturnView='best';
  const best=safeLoad(BEST_STORAGE_KEY).slice(0,BEST_LIMIT),wrap=document.createElement('div');wrap.className='best-list';
  for(let i=0;i<BEST_LIMIT;i++){
    const x=best[i],row=document.createElement('div');row.className=`best-row${x?'':' is-empty'}`;
    row.innerHTML=x
      ? `<span class="best-rank">#${i+1}</span><div class="best-main"><strong>${formatScore(x.score||0)}点</strong><small>${formatDate(x.savedAt)}</small></div>`
      : `<span class="best-rank">#${i+1}</span><div class="best-main"><strong>—</strong><small>未登録</small></div>`;
    const detail=addButton('詳細',x?()=>showRunDetail(x,`BEST #${i+1}`,'best'):()=>{});if(!x)detail.disabled=true;row.append(detail);wrap.append(row);
  }
  root.replaceChildren(wrap);
  if(currentRunSnapshot){const cur=document.createElement('div');cur.className='current-run-box';cur.innerHTML=`<div class="current-run-title">今回の得点</div><div class="best-main"><strong>${formatScore(currentRunSnapshot.score)}点</strong><small>${formatDate(currentRunSnapshot.savedAt)}</small></div>`;cur.append(addButton('詳細',()=>showRunDetail(currentRunSnapshot,'今回の得点','best')));root.append(cur);
    const actions=document.createElement('div');actions.className='restored-actions';const save=addButton(isManualSaved(currentRunSnapshot)?'保存済み':'保存',()=>{const r=saveManual(currentRunSnapshot);if(!r.ok){alert(r.message||'保存できませんでした。');}showBestScore();});if(isManualSaved(currentRunSnapshot))save.disabled=true;actions.append(save,addButton(`保存したラン (${safeLoad(MANUAL_STORAGE_KEY).length})`,showSavedRuns),addButton('BEST SCOREリセット',()=>{if(confirm('BEST SCOREだけをリセットしますか？')){safeSave(BEST_STORAGE_KEY,[]);showBestScore();}}));root.append(actions);}
  const note=document.createElement('p');note.className='restored-note';note.textContent='BESTは上位3件を自動保存。保存したランはBESTとは別に最大10件まで保持します。';root.append(note);
}
function showSavedRuns(){
  const o=bestOverlay(),root=$('best-content');o.hidden=false;$('best-title').textContent='保存したラン';bestReturnView='saved';const list=safeLoad(MANUAL_STORAGE_KEY),wrap=document.createElement('div');wrap.className='saved-list';
  if(!list.length){const p=document.createElement('p');p.className='restored-note';p.textContent='保存したランはありません。';wrap.append(p);}
  list.forEach((x,i)=>{const row=document.createElement('div');row.className='saved-row';row.innerHTML=`<span class="best-rank">${i+1}</span><div class="saved-main"><strong>${formatScore(x.score||0)}点</strong><small>${formatDate(x.savedAt)}</small></div>`;const actions=document.createElement('div');actions.style.display='flex';actions.style.gap='4px';actions.append(addButton('詳細',()=>showRunDetail(x,'保存したラン','saved')),addButton('削除',()=>{if(confirm('この保存ランを削除しますか？')){const next=safeLoad(MANUAL_STORAGE_KEY).filter(y=>y?.id!==x.id);safeSave(MANUAL_STORAGE_KEY,next);showSavedRuns();}}));row.append(actions);wrap.append(row);});
  root.replaceChildren(wrap);const actions=document.createElement('div');actions.className='restored-actions';actions.append(addButton('BEST SCOREへ戻る',showBestScore));root.append(actions);
}
function showRunDetail(snapshot,title,back='best'){
  const o=bestOverlay(),root=$('best-content');o.hidden=false;$('best-title').textContent=title;bestReturnView=back;const dl=document.createElement('dl');dl.className='run-detail-grid';const add=(k,v)=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=String(v??'—');dl.append(dt,dd);};
  add('得点',`${formatScore(snapshot.score||0)}点`);add('SET 1 / SET 2',(snapshot.setScores||[]).map(x=>formatScore(x)).join(' / '));add('seed',snapshot.seed);add('保存日時',formatDate(snapshot.savedAt));if(snapshot.finalCounts)add('最終 植/草/肉',`${snapshot.finalCounts.plants} / ${snapshot.finalCounts.herbs} / ${snapshot.finalCounts.carns}`);
  const e=snapshot.events||{};add('摂食 / 捕食',`${e.plantEaten||0} / ${e.herbEaten||0}`);add('出生 草 / 肉',`${e.herbBirths||0} / ${e.carnBirths||0}`);root.replaceChildren(dl);
  const ab=document.createElement('div');ab.className='ability-summary';ab.innerHTML=abilitySummary(snapshot);appendRunDetailStats(snapshot,root);
  const stages=document.createElement('div');stages.className='stage-breakdown';for(const r of snapshot.record?.results||[]){const d=document.createElement('div');d.innerHTML=`<span>SET ${r.set} · STAGE ${r.stage}</span><strong>${formatScore(r.score?.total||0)}点</strong>`;stages.append(d);}root.append(stages);
  const actions=document.createElement('div');actions.className='restored-actions';actions.append(addButton(back==='saved'?'保存したランへ戻る':'BEST SCOREへ戻る',back==='saved'?showSavedRuns:showBestScore));root.append(actions);
}

function appendResultScoreComponents(setOnly=false){
  const rows=(session?.results||[]).filter(r=>!setOnly||r.set===1);
  const keys=[['herbFeed','植物摂食'],['carnPred','捕食'],['herbBirth','草食出生'],['carnBirth','肉食出生'],['herbSurvival','草食生存'],['carnSurvival','肉食生存']];
  const dl=$('result-details');
  for(const [k,label] of keys){
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=`得点 · ${label}`;
    dd.textContent=formatScore(rows.reduce((n,r)=>n+Number(r.score?.components?.[k]||0),0));
    dl.append(dt,dd);
  }
}
function appendRunDetailStats(snapshot,root){
  const section=(heading)=>{const el=document.createElement('section');el.className='hybrid-run-section';const h=document.createElement('h3');h.textContent=heading;el.append(h);root.append(el);return el;};
  const scoreRows=(snapshot.record?.results||[]),direct=snapshot.scoreComponents||{};
  const sc=section('得点内訳'),dl=document.createElement('dl');
  for(const [id,label] of [['herbFeed','植物摂食'],['carnPred','捕食'],['herbBirth','草食出生'],['carnBirth','肉食出生'],['herbSurvival','草食生存'],['carnSurvival','肉食生存']]){
    const v=id in direct?direct[id]:scoreRows.reduce((n,r)=>n+Number(r.score?.components?.[id]||0),0);
    const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=formatScore(v);dl.append(dt,dd);
  }
  sc.append(dl);
  const abilities=section('取得能力');
  const sets=document.createElement('div');sets.className='hybrid-set-abilities';
  for(const [i,id] of (snapshot.sets||[]).entries()){const el=document.createElement('div');el.textContent=`SET ${i+1} · ${SET_TEXT[id]?.[0]||id}`;sets.append(el);}abilities.append(sets);
  const normal=document.createElement('div');normal.className='hybrid-normal-abilities';
  for(const [id,qty] of Object.entries(snapshot.normal||{})){
    if(Number(qty)<=0)continue;const el=document.createElement('span');el.textContent=`${session.engine.NORMAL_ABILITIES[id]?.name||id} ×${qty}`;normal.append(el);
  }
  abilities.append(normal);
  if(snapshot.finalCounts){const counts=section('最終個体数'),p=document.createElement('div');p.textContent=`植物 ${snapshot.finalCounts.plants} / 草食 ${snapshot.finalCounts.herbs} / 肉食 ${snapshot.finalCounts.carns}`;counts.append(p);}
}

function resultRowsFor(setOnly=false){
  const rows=[];const relevant=setOnly?session.results.filter(r=>r.set===1):session.results;const e=relevant.reduce((a,r)=>{for(const [k,v] of Object.entries(r.events||{}))a[k]=(a[k]||0)+(Number(v)||0);return a;},{});const last=relevant.at(-1),surv=last?.score?.components||{};
  rows.push(['植物摂食',e.plantEaten||0],['捕食',e.herbEaten||0],['草食出生',e.herbBirths||0],['肉食出生',e.carnBirths||0],['草食自然死 / 捕食死',`${e.herbNaturalDeaths||0} / ${e.herbEaten||0}`],['肉食死亡',e.carnNaturalDeaths||0],['活動 / 死体由来植物',`${e.activityPlantsCreated||0} / ${e.corpsePlantsCreated||0}`],['最終STAGE終了時生存点',formatScore((surv.herbSurvival||0)+(surv.carnSurvival||0))]);return rows;
}
function fillResultDetails(rows){$('result-details').replaceChildren(...rows.flatMap(([k,v])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;return [dt,dd];}));}
function showSetResult(){
  placeResultAction('set');
  resultMode='set';$('status').textContent='SET 1 完了';$('result').hidden=false;$('result-heading').textContent='SET 1 RESULT';$('result-score-label').textContent='SET SCORE';$('final-score').textContent=formatScore(session.setScore());$('final-set1').textContent=formatScore(session.setScore());$('final-set2').textContent='—';fillResultDetails([...resultRowsFor(true),['SET 1 合計',formatScore(session.setScore())],...session.results.filter(r=>r.set===1).map(r=>[`STAGE ${r.stage}`,formatScore(r.score.total)])]);appendResultScoreComponents(true);$('replay').textContent='SET 2へ';$('replay').onclick=()=>{$('result').hidden=true;selectSecondSet();};
}
function showGameSet(){
  placeResultAction('game');
  resultMode='game';$('status').textContent='全12 STAGE 完了';$('result').hidden=false;$('result-heading').textContent='GAME SET';$('result-score-label').textContent='TOTAL SCORE';$('final-score').textContent=formatScore(session.runScore());const totals=runTotals(session.results);$('final-set1').textContent=formatScore(totals.sets[0]);$('final-set2').textContent=formatScore(totals.sets[1]);fillResultDetails([...resultRowsFor(false),['ラン合計得点',formatScore(session.runScore())],...session.results.map(r=>[`SET ${r.set} · STAGE ${r.stage}`,formatScore(r.score.total)])]);appendResultScoreComponents(false);currentRunSnapshot=makeRunSnapshot();currentBestOutcome=autoSaveBest(currentRunSnapshot);$('replay').textContent='BEST SCORE';$('replay').onclick=showBestScore;
}
function finish(){
  clock=null;paused=false;updatePlaybackControls();const complete=session.setDone;
  if(!complete){$('active').hidden=true;selectNormal();return;}
  $('active').hidden=true;
  if(!session.runDone){showSetResult();return;}
  showGameSet();
}
function frame(now){if(paused||!clock)return;if(clock.advance(now))paint();if(session.done){paint();paused=false;finish();return;}raf=requestAnimationFrame(frame);}
function runStage(){setSelectionInspecting(false);paused=false;if($('best-overlay'))$('best-overlay').hidden=true;for(const b of previewButtons)b.setAttribute('aria-pressed',String(b.dataset.layoutPreview==='game'));clock=new FixedClock(session,performance.now(),speed);$('normal-selection').hidden=true;$('second-set-selection').hidden=true;$('result').hidden=true;$('active').hidden=false;$('status').textContent=`SET ${session.set} STAGE ${session.stage} 観測中`;$('ability-name').textContent=session.state.setRewards.map(id=>SET_TEXT[id][0]).join(' ＋ ');$('ability-description').textContent=session.state.setRewards.map(id=>SET_TEXT[id][1]).join(' / ');paint();raf=requestAnimationFrame(frame);}
function start(ability){cancelAnimationFrame(raf);observation.reset();pointer=null;selected=ability;session=createRunSession(api,base,seed,ability);$('selection').hidden=true;$('back').hidden=false;runStage();}
function setChoiceDescription(el,text){
  const parts=text.split(/([＋+]?\d+(?:\.\d+)?(?:%|秒| Turn|体)|半径\d+)/g);
  for(let i=0;i<parts.length;i++){if(i%2){const b=document.createElement('b');b.className='effect-value';b.textContent=parts[i];el.append(b);}else el.append(document.createTextNode(parts[i]));}
}
function selectSecondSet(){
  setSelectionInspecting(false);
  for(const b of previewButtons)b.setAttribute('aria-pressed',String(b.dataset.layoutPreview==='selection'));
  $('result').hidden=true;$('normal-selection').hidden=true;$('second-set-selection').hidden=false;$('status').textContent='SET 2 能力選択待ち';
  $('set-summary').textContent='';
  $('second-set-choices').replaceChildren(...session.setOffers().map(id=>{const b=document.createElement('button'),name=document.createElement('strong'),desc=document.createElement('span');b.type='button';b.className='choice';b.dataset.ability=id;name.textContent=SET_TEXT[id][0];setChoiceDescription(desc,SET_TEXT[id][1]);b.append(name,desc);b.onclick=()=>confirmChoice($('second-set-choices'),b,()=>{session.beginSet(id);observation.reset();pointer=null;runStage();});return b;}));
}
function selectNormal(){
  setSelectionInspecting(false);
  for(const b of previewButtons)b.setAttribute('aria-pressed',String(b.dataset.layoutPreview==='selection'));
  if(session.phase!=='stage-result')return;
  $('result').hidden=true;$('normal-selection').hidden=false;$('status').textContent='通常能力選択待ち';$('normal-heading').textContent='能力を選択';$('normal-hint').textContent=`STAGE ${session.stage+1}`;
  $('normal-choices').replaceChildren(...session.offers().map(id=>{const b=document.createElement('button'),name=document.createElement('strong'),desc=document.createElement('span'),ability=session.engine.NORMAL_ABILITIES[id];
    b.type='button';b.className='choice';b.dataset.ability=id;name.textContent=ability.name;
    desc.textContent=normalChoiceSummary(id);desc.className='desktop-choice-summary';
    const explain=document.createElement('span');explain.className='choice-explain desktop-choice-summary';
    if(ability.kind==='childBonus')explain.textContent='繁殖した子の初期HPが増えます。';
    else if(ability.kind==='config')explain.textContent=id==='N_CARN_GAIN'?'捕食によるHP回復を強化します。':'植物を食べた際のHP回復を強化します。';
    else if(ability.kind==='activityThreshold')explain.textContent='活動値による植物生成が早くなります。';
    else if(ability.kind==='oneShot')explain.textContent='取得した時点で1回だけ追加されます。';
    const effect=document.createElement('span');effect.className='mobile-only mobile-effect';
    const tip=normalAbilityTip(id).replace(/最大\d+回。$/,'').replace(/（1回の取得につき）。$/,'（1回につき）');
    const parts=tip.split(/([+＋−-]\s*\d+(?:\.\d+)?%?|\d+(?:\.\d+)?(?:体|個))/g);
    for(let i=0;i<parts.length;i++){if(i%2){const n=document.createElement('b');n.textContent=parts[i];effect.append(n);}else effect.append(document.createTextNode(parts[i]));}
    const stack=document.createElement('span');stack.className='mobile-only mobile-stack';const cap=session.engine.values.normalStackCap,after=(session.state.normalStacks[id]||0)+1;
    stack.textContent=`取得後 ${after}/${cap} `;
    const marks=document.createElement('b');marks.setAttribute('aria-hidden','true');marks.textContent='●'.repeat(after)+'○'.repeat(Math.max(0,cap-after));stack.append(marks);
    b.append(name,desc,explain,effect,stack);b.onclick=()=>confirmChoice($('normal-choices'),b,()=>{session.beginNext(id);pointer=null;runStage();});return b;}));
}
function choose(){
  setSelectionInspecting(false);
  cancelAnimationFrame(raf);observation.reset();pointer=null;clock=null;seed=$('seed').value.trim()||DEFAULT_SEED;$('seed').value=seed;selected=null;session=createRunSession(api,base,seed);
  if($('best-overlay'))$('best-overlay').hidden=true;resultMode='';currentRunSnapshot=null;currentBestOutcome=null;$('selection').hidden=false;$('normal-selection').hidden=true;$('second-set-selection').hidden=true;$('active').hidden=true;$('result').hidden=true;$('back').hidden=true;$('status').textContent='能力選択待ち';$('score-label').textContent='SCORE · SET 1';
  $('choices').replaceChildren(...offerAbilities(createEngine,base.values,seed).map(id=>{const b=document.createElement('button');b.type='button';b.className='choice';b.dataset.ability=id;b.setAttribute('aria-label',SET_TEXT[id][0]+'を選んで開始');const name=document.createElement('strong'),desc=document.createElement('span'),go=document.createElement('em');name.textContent=SET_TEXT[id][0];setChoiceDescription(desc,SET_TEXT[id][1]);go.textContent='この能力で始める →';b.append(name,desc,go);b.onclick=()=>confirmChoice($('choices'),b,()=>start(id));return b;}));paint();
}
function createNewSeed(){
  const a=new Uint32Array(2);if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(a);else{a[0]=(Math.random()*0xffffffff)>>>0;a[1]=(Math.random()*0xffffffff)>>>0;}
  return `v1r-${Date.now().toString(36)}-${a[0].toString(36)}${a[1].toString(36)}`;
}
let abilityTipAnchor=null;
function abilityPopover(){
  let pop=document.getElementById('ability-popover');
  if(!pop){pop=document.createElement('div');pop.id='ability-popover';pop.className='ability-popover';pop.setAttribute('role','tooltip');pop.hidden=true;document.body.append(pop);}
  return pop;
}
function positionAbilityPopover(item){
  const pop=abilityPopover();if(pop.hidden||!item)return;
  pop.style.left='8px';pop.style.top='8px';
  const r=item.getBoundingClientRect(),pr=pop.getBoundingClientRect(),margin=8;
  const left=Math.max(margin,Math.min(innerWidth-pr.width-margin,r.left+r.width/2-pr.width/2));
  let top=r.top-pr.height-margin;if(top<margin)top=r.bottom+margin;
  if(top+pr.height>innerHeight-margin)top=Math.max(margin,innerHeight-pr.height-margin);
  pop.style.left=`${Math.round(left)}px`;pop.style.top=`${Math.round(top)}px`;
}
function showAbilityTip(item,pinned=false){
  const tip=item?.dataset?.tip||'';if(!tip)return;const pop=abilityPopover();
  pop.textContent=tip;pop.hidden=false;pop.dataset.pinned=String(pinned);abilityTipAnchor=item;item.setAttribute('aria-expanded','true');positionAbilityPopover(item);
}
function hideAbilityTip(){
  const pop=abilityPopover();if(abilityTipAnchor)abilityTipAnchor.setAttribute('aria-expanded','false');abilityTipAnchor=null;pop.hidden=true;pop.dataset.pinned='false';
}
function bindAbilityTips(){
  const root=$('owned-abilities'),hoverCapable=()=>matchMedia('(hover: hover) and (pointer: fine)').matches;
  root.addEventListener('pointerover',e=>{if(!hoverCapable())return;const item=e.target.closest('.ability-item');if(item&&root.contains(item))showAbilityTip(item,false);});
  root.addEventListener('pointerout',e=>{if(!hoverCapable())return;const item=e.target.closest('.ability-item');if(item===abilityTipAnchor&&!item.contains(e.relatedTarget))hideAbilityTip();});
  root.addEventListener('focusin',e=>{const item=e.target.closest('.ability-item');if(item&&root.contains(item))showAbilityTip(item,false);});
  root.addEventListener('focusout',e=>{if(abilityPopover().dataset.pinned!=='true')hideAbilityTip();});
  root.addEventListener('click',e=>{const item=e.target.closest('.ability-item');if(!item||!root.contains(item)||hoverCapable())return;e.preventDefault();e.stopPropagation();const pop=abilityPopover();if(abilityTipAnchor===item&&pop.dataset.pinned==='true')hideAbilityTip();else showAbilityTip(item,true);});
  document.addEventListener('click',e=>{if(!e.target.closest('.ability-item'))hideAbilityTip();});
  window.addEventListener('resize',()=>{if(abilityTipAnchor)positionAbilityPopover(abilityTipAnchor);});
  window.addEventListener('scroll',()=>{if(abilityTipAnchor)positionAbilityPopover(abilityTipAnchor);},true);
}
function addSpecSection(root,title,rows){
  const sec=document.createElement('section');sec.className='spec-section';if(title){const h=document.createElement('h3');h.textContent=title;sec.append(h);}const dl=document.createElement('dl');dl.className='spec-grid';for(const [k,v] of rows){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=String(v);dl.append(dt,dd);}sec.append(dl);root.append(sec);return sec;
}
function addSpecText(root,title,text){
  const sec=document.createElement('section');sec.className='spec-section';if(title){const h=document.createElement('h3');h.textContent=title;sec.append(h);}if(text){const p=document.createElement('p');p.className='spec-lead';p.textContent=text;sec.append(p);}root.append(sec);return sec;
}
function addSpecSteps(root,title,intro,steps){
  const sec=addSpecText(root,title,intro),ol=document.createElement('ol');ol.className='spec-steps';for(const text of steps){const li=document.createElement('li');li.textContent=text;ol.append(li);}sec.append(ol);return sec;
}
function renderSpec(){
  const root=$('spec-content'),cfg=base.base;root.replaceChildren();

  const tabs=document.createElement('div');tabs.className='spec-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','表示内容');
  const panels={};
  const defs=[['guide','遊び方'],['data','データ'],['dev','内部仕様']];
  const show=(key)=>{
    for(const [id] of defs){
      const btn=tabs.querySelector(`[data-spec-tab="${id}"]`),panel=panels[id],active=id===key;
      if(btn)btn.setAttribute('aria-selected',active?'true':'false');
      if(panel)panel.hidden=!active;
    }
  };
  for(const [id,label] of defs){
    const btn=document.createElement('button');btn.type='button';btn.className='spec-tab';btn.dataset.specTab=id;btn.setAttribute('role','tab');btn.setAttribute('aria-selected',id==='guide'?'true':'false');btn.textContent=label;btn.onclick=()=>show(id);tabs.append(btn);
    const panel=document.createElement('div');panel.className='spec-panel';panel.dataset.specPanel=id;panel.setAttribute('role','tabpanel');panel.hidden=id!=='guide';panels[id]=panel;
  }
  root.append(tabs,panels.guide,panels.data,panels.dev);

  const goal=document.createElement('div');goal.className='guide-goal';goal.textContent='個体を直接操作せず、能力選択で生態系の循環を支え、摂食・捕食・繁殖・生存による高得点を目指します。';panels.guide.append(goal);
  const flowTitle=document.createElement('div');flowTitle.className='guide-flow-title';flowTitle.textContent='進め方';panels.guide.append(flowTitle);
  addSpecSteps(panels.guide,'','',[
    '各SETの開始時にSET能力を1つ選びます。',
    'STAGEは自動で進みます。個体数と得点の変化を観察します。',
    'STAGE 1〜5の終了後、通常能力3択（得点系1・生態系2）から1つ選びます。',
    '6 STAGEで1 SET終了。2 SET・全12 STAGEの合計得点で結果を確認します。'
  ]);
  const guideNote=document.createElement('p');guideNote.className='guide-note';guideNote.textContent='SET内では生態系が継続します。SET 2は新しい盤面で始まり、取得済み能力はすべて引き継ぎます。';panels.guide.append(guideNote);
  const mini=document.createElement('div');mini.className='guide-mini-grid';
  const addMini=(title,text)=>{const x=document.createElement('div');x.className='guide-mini';const b=document.createElement('strong'),span=document.createElement('span');b.textContent=title;span.textContent=text;x.append(b,span);mini.append(x);};
  addMini('得点','植物摂食・捕食・出生・STAGE終了時の生存');
  addMini('操作','個体をタップ・クリックするとHP、取得済み能力を選ぶと効果を確認できます。再生・停止、1× / 4× / 8×で観察できます。');
  addMini('生態系','草食は植物、肉食は草食を食べてHPを回復します。最大HPに達すると繁殖し、HPが0以下になると自然死します。');
  addMini('植物の循環','自然死した個体は死体となり、周囲への植物生成を試みます。摂食・捕食で活動値がたまり、一定量で植物が生成されます。');
  addMini('能力選択','SET能力は生態系の方向性を変え、通常能力はHP回復・子のHP・植物供給・得点などを強化します。不足している資源や得点の伸びを見て選びます。');
  addMini('画面の見方','個体数・得点、盤面、活動バー、累計得点グラフ、取得済み能力を確認できます。詳細でSTAGE結果、コピーで分析用CSVを取得できます。');
  addMini('やり直し','やり直しは同じseed、最初からは新しいseedでSET 1から開始します。');
  addMini('記録','BEST SCOREは上位3件を自動保存します。保存したランは別枠で最大10件。記録は利用中のブラウザに保存されます。');
  panels.guide.append(mini);

  const addDataGroup=(title)=>{const group=document.createElement('section');group.className='data-group';if(title){const h=document.createElement('div');h.className='data-group-title';h.textContent=title;group.append(h);}const grid=document.createElement('div');grid.className='data-card-grid';group.append(grid);panels.data.append(group);return grid;};
  const addDataCard=(grid,title,rows,wide=false)=>{const card=document.createElement('section');card.className='data-card'+(wide?' wide':'');if(title){const h=document.createElement('h3');h.textContent=title;card.append(h);}const dl=document.createElement('dl');dl.className='data-grid';for(const [k,v] of rows){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=String(v);dl.append(dt,dd);}card.append(dl);grid.append(card);return card;};

  const basic=addDataGroup('基本');
  addDataCard(basic,'ゲーム',[[ '構成','2 SET × 6 STAGE'],['1 STAGE（基準）',`${base.stageSeconds}秒 / ${base.stageSeconds*base.turnsPerSecond} Turn`],['処理速度',`${base.turnsPerSecond} Turn / 秒`],['再生倍率','1× / 4× / 8×'],['SET 1','28×18 → 33×21'],['SET 2','30×19 → 32×20']]);
  addDataCard(basic,'初期個体',[[ 'SET 1','植物66 / 草食6 / 肉食1'],['SET 2','植物75 / 草食7 / 肉食2'],['盤面拡張','各SET STAGE 3終了後']]);
  addDataCard(basic,'草食',[[ '最大 / 初期HP','180 / 90'],['移動','3 Turnごと'],['HP減少',`${cfg.hpDrainEvery} Turnごとに -${cfg.hpDrainAmount}`],['植物摂食','HP +34']]);
  addDataCard(basic,'肉食',[[ '最大 / 初期HP','300 / 150'],['移動','6 Turnごと'],['HP減少',`${cfg.hpDrainEvery} Turnごとに -${cfg.hpDrainAmount}`],['捕食','HP +100']]);
  addDataCard(basic,'活動',[[ '草食摂食',`+${cfg.activityHerbWeight}`],['肉食捕食',`+${cfg.activityCarnWeight}`],['植物生成',`${cfg.activityPlantThreshold} ptで1個`],['繁殖後','親50% / 子50%']]);
  addDataCard(basic,'植物・死体',[[ '植物の周期（能力取得時）',`${cfg.plantLife} Turnで休眠`],['再生待ち',`${cfg.plantRegrow} Turn`],['死体寿命',`${cfg.corpseLife} Turn`],['死体→植物',`${cfg.corpseInterval} Turnごと・半径${cfg.corpseRadius}`]]);

  const scoring=addDataGroup('得点');
  const scoreCard=addDataCard(scoring,'',[[ '植物摂食',cfg.scoreHerbFeed],['肉食捕食',cfg.scoreCarnPred],['草食出生',cfg.scoreHerbBirth],['肉食出生',cfg.scoreCarnBirth],['草食生存',cfg.scoreHerbSurvival],['肉食生存',cfg.scoreCarnSurvival]],true);
  const f=document.createElement('p');f.className='spec-formula';f.textContent='対象回数（生存はSTAGE終了時の個体数）× 基礎点 × 能力倍率。得点能力の重複効果は加算します。';scoreCard.append(f);

  const rules=addDataGroup('仕様');
  addDataCard(rules,'能力',[[ 'SET能力','取得後は以後のSETも有効'],['通常能力','STAGE間で蓄積'],['同一通常能力','最大3回'],['通常3択','得点系1 + 生態系2']]);
  addDataCard(rules,'進行',[[ 'SET内','生態系継続'],['SET 2','盤面初期化 / 能力継承'],['盤面','上下左右接続']]);

  const setSec=document.createElement('section');setSec.className='spec-section';const sh=document.createElement('h3');sh.textContent='SET能力';setSec.append(sh);const sl=document.createElement('div');sl.className='spec-ability-list';for(const [id,[name,desc]] of Object.entries(SET_TEXT)){const x=document.createElement('div');x.className='spec-ability';const strong=document.createElement('strong'),span=document.createElement('span');strong.textContent=name;span.textContent=desc;x.append(strong,span);sl.append(x);}setSec.append(sl);panels.data.append(setSec);
  const normalSec=document.createElement('section');normalSec.className='spec-section';const nh=document.createElement('h3');nh.textContent='通常能力';normalSec.append(nh);const nl=document.createElement('div');nl.className='spec-ability-list';for(const [id,a] of Object.entries(session.engine.NORMAL_ABILITIES)){const x=document.createElement('div');x.className='spec-ability';const strong=document.createElement('strong'),span=document.createElement('span');strong.textContent=a.name;span.textContent=normalAbilityTip(id);x.append(strong,span);nl.append(x);}normalSec.append(nl);panels.data.append(normalSec);

  addSpecText(panels.dev,'1 Turnの処理順序','植物処理 → 草食処理 → 肉食処理 → 死体処理。草食の出生個体は草食処理の後に追加され、そのTurnの肉食処理の対象になります。');
  addSpecText(panels.dev,'盤面と遷移','上下左右の端がつながるトーラス構造です。各SETのSTAGE 3終了後に既存個体を維持したまま盤面を拡張します。SET 2は新しい盤面で開始し、取得済み能力は保持します。');
  addSpecText(panels.dev,'再現性','能力候補と生態系の乱数は分離しています。同じseed・能力選択順・ゲーム設定で同じ結果を再現できます。再生速度や停止は論理Turnを変えません。');
  addSpecText(panels.dev,'記録・分析','コピーは1 STAGEにつき1行のCSVです。seed、バージョン、能力候補・選択履歴、個体数（開始・終了・最小・最大）、絶滅Turn、摂食・捕食、出生・自然死、植物生成、活動値、得点内訳・累計得点などを記録します。');
  addSpecText(panels.dev,'保存','BEST SCORE上位3件と手動保存10件はブラウザのlocalStorageに保持します。保存領域の制約や削除によって記録が消える場合があります。');
  addSpecSection(panels.dev,'バージョン',[[ 'ゲーム',session.engine.VERSION],['ルール',base.experimentId],['結果スキーマ',session.runMeta.resultSchemaVersion],['RNG',session.runMeta.rngVersion],['設定ハッシュ',session.runMeta.configHash]]);
}
function toggleSpec(open){const o=$('spec-overlay');o.hidden=!open;if(open){renderSpec();$('spec-close').focus();}else $('spec-open').focus();}
function renderGraphDetails(){
  const root=$('graph-detail-content');if(!root||!session)return;
  const d=session.diagnostic(),list=document.createElement('div');list.className='stage-detail-list';
  const fmt=(v)=>v===null||v===undefined?'—':number(Number(v));
  const trio=(a,b,c)=>`植物 ${fmt(a)} / 草食 ${fmt(b)} / 肉食 ${fmt(c)}`;
  for(let stage=1;stage<=6;stage++){
    const r=session.results.find(x=>x.set===d.set&&x.stage===stage);
    const current=stage===d.stage&&!session.runDone;
    const item=document.createElement('section');item.className='stage-detail-item';
    const title=document.createElement('div');title.className='stage-detail-title';const strong=document.createElement('strong'),score=document.createElement('span');strong.textContent=`STAGE ${stage}`;
    score.textContent=r?`${formatScore(r.score.total)}点`:current?`${formatScore(d.score.total)}点`:'—';title.append(strong,score);item.append(title);
    const dl=document.createElement('dl');dl.className='stage-detail-grid';
    const add=(k,v)=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dl.append(dt,dd);};
    if(r){
      const e=r.events||{},cycle=Number(e.lifecycleSeedsCreated||0)+Number(e.plantRegrown||0)+Number(e.eatenPlantDormancyRegrow||0);
      add('終了個体',trio(r.counts.plants,r.counts.herbs,r.counts.carns));
      add('個体範囲',`植 ${fmt(r.minCounts.plants)}–${fmt(r.maxCounts.plants)} / 草 ${fmt(r.minCounts.herbs)}–${fmt(r.maxCounts.herbs)} / 肉 ${fmt(r.minCounts.carns)}–${fmt(r.maxCounts.carns)}`);
      add('摂食 / 捕食',`${fmt(e.plantEaten)} / ${fmt(e.herbEaten)}`);
      add('出生 草 / 肉',`${fmt(e.herbBirths)} / ${fmt(e.carnBirths)}`);
      add('自然死 草 / 肉',`${fmt(e.herbNaturalDeaths)} / ${fmt(e.carnNaturalDeaths)}`);
      add('植物供給 活動 / 死体',`${fmt(e.activityPlantsCreated)} / ${fmt(e.corpsePlantsCreated)}`);
      add('植物供給 周期 / 能力',`${fmt(cycle)} / ${fmt(Number(e.oneShotPlantsCreated||0))}`);
      add('活動 獲得 / 消費 / 残',`${fmt(r.activity?.earned)} / ${fmt(r.activity?.spent)} / ${fmt(r.activity?.end)}`);
    }else if(current){
      add('現在個体',trio(d.plants,d.herbs,d.carns));add('状態',d.phase==='running'?'進行中':'能力選択待ち');
    }else add('状態','未到達');
    item.append(dl);list.append(item);
  }
  const note=document.createElement('p');note.className='graph-detail-note';note.textContent='表示は現在のSETのSTAGE別実数値。より細かな得点内訳や能力診断は内部記録／CSVに保持しています。';root.replaceChildren(list,note);
}
function toggleGraphDetails(force){const o=$('graph-detail-overlay');const open=force??o.hidden;o.hidden=!open;if(open)renderGraphDetails();$('graph-detail').setAttribute('aria-pressed',String(open));}
async function copyResults(event){
  const button=event?.currentTarget||$('copy-results');
  if(!session||!session.results.length)return;
  const text=session.exportCsv();let copied=false;
  try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);copied=true;}}catch(_error){}
  if(!copied){const ta=document.createElement('textarea');ta.value=text;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();try{copied=document.execCommand('copy');}catch(_error){}ta.remove();}
  const b=button;if(b){const old=b.textContent;b.textContent=copied?'コピー済み':'コピー失敗';setTimeout(()=>{b.textContent=old;},1200);}
}

// Visual-only restoration from the final GitHub implementation.
const REPRO_FX_MS=400;
let reproFx=[],reproFxRaf=0;
function requestReproductionPaint(){
  if(reproFxRaf)return;
  const tick=()=>{
    reproFxRaf=0;
    if(!reproFx.length)return;
    paint();
    if(reproFx.length)reproFxRaf=requestAnimationFrame(tick);
  };
  reproFxRaf=requestAnimationFrame(tick);
}
function onReproductionEvent(_world,event){
  if(!event||!event.actor||!event.childId)return;
  const childIds=[event.childId,...(event.extraChildIds||[])].filter(Boolean);
  reproFx.push({
    type:event.actor.type,parentId:event.actor.id,childIds,
    x:Number(event.actor.x),y:Number(event.actor.y),startedAt:performance.now()
  });
  if(reproFx.length>48)reproFx=reproFx.slice(-48);
  requestReproductionPaint();
}
function installReproductionObserver(){
  if(!session?.world)return;
  const world=session.world,prior=(typeof world.observer==='function'&&!world.observer.__ecologicaRepro)?world.observer:null;
  const observer=(w,event)=>{if(prior)prior(w,event);onReproductionEvent(w,event);};
  observer.__ecologicaRepro=true;
  Object.defineProperty(world,'observer',{value:observer,writable:true,configurable:true,enumerable:false});
}
function drawReproductionFx(){
  if(!session||!reproFx.length)return;
  const now=performance.now();reproFx=reproFx.filter(fx=>now-fx.startedAt<REPRO_FX_MS);if(!reproFx.length)return;
  const canvas=$('field'),ctx=canvas.getContext('2d'),cfg=session.cfg,dpr=Math.min(2,window.devicePixelRatio||1),cssW=canvas.clientWidth||700,cssH=cssW*cfg.rows/cfg.cols;
  const cell=Math.min(cssW/cfg.cols,cssH/cfg.rows),ox=(cssW-cell*cfg.cols)/2,oy=(cssH-cell*cfg.rows)/2;
  ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
  for(const fx of reproFx){
    const t=Math.max(0,Math.min(1,(now-fx.startedAt)/REPRO_FX_MS)),cx=ox+(fx.x+.5)*cell,cy=oy+(fx.y+.5)*cell;
    ctx.beginPath();ctx.arc(cx,cy,cell*(.42+2.2*t),0,Math.PI*2);ctx.strokeStyle=`rgba(245,250,255,${.7*(1-t)})`;ctx.lineWidth=Math.max(1,cell*.065);ctx.stroke();
    const ids=new Set([fx.parentId,...fx.childIds]);
    const flashes=drawn.filter(d=>ids.has(d.id));
    for(const d of flashes){
      ctx.save();ctx.globalAlpha=.72*(1-t);ctx.globalCompositeOperation='screen';ctx.filter='brightness(2.5) saturate(.2)';
      ctx.drawImage(images[d.type],d.rect.x,d.rect.y,d.rect.w,d.rect.h);ctx.restore();
    }
  }
  ctx.restore();
}



const previousRunStageForFx=runStage;
runStage=function(...args){
  reproFx=[];
  if(reproFxRaf){cancelAnimationFrame(reproFxRaf);reproFxRaf=0;}
  const ret=previousRunStageForFx(...args);
  installReproductionObserver();
  return ret;
};
const previousPaintForFx=paint;
paint=function(...args){previousPaintForFx(...args);drawReproductionFx();};

try {base=await loadConfig();images=await loadImages(assetSources);document.querySelector('.board').append($('result'));bestOverlay();bindAbilityTips();
  const selectionOverlay=document.querySelector('.ability-overlay');
  selectionOverlay?.addEventListener('click',e=>{
    if(e.target!==selectionOverlay||selectionOverlay.querySelector('.choices.is-confirming'))return;
    setSelectionInspecting(true);
  });
  $('selection-return').onclick=e=>{e.stopPropagation();setSelectionInspecting(false);};
  bindAnimalPointer($('field'),{
    hit:(x,y)=>{pointer={x,y};return cycledHit(x,y);},hover:(x,y)=>{pointer={x,y};observe();},
    select:target=>{observation.pin(target);pointer=null;paint();},clearHover:()=>{pointer=null;observe();}
  });
  $('play-toggle').onclick=()=>setPaused(!paused);
  $('speed-cycle').onclick=cycleSpeed;
  $('unpin').onclick=()=>{observation.reset();paint();};$('copy-results').onclick=copyResults;$('mobile-copy-results').onclick=copyResults;$('mobile-graph-open').onclick=()=>toggleGraphDetails(true);$('graph-detail').onclick=()=>toggleGraphDetails();$('graph-detail-close').onclick=()=>toggleGraphDetails(false);$('spec-open').onclick=()=>toggleSpec(true);$('spec-close').onclick=()=>toggleSpec(false);window.addEventListener('keydown',e=>{if(e.key==='Escape'){if($('best-overlay')&&!$('best-overlay').hidden)$('best-overlay').hidden=true;else if(!$('spec-overlay').hidden)toggleSpec(false);else if(!$('graph-detail-overlay').hidden)toggleGraphDetails(false);}});window.addEventListener('blur',()=>{pointer=null;if(session)observe();});
  $('seed-form').onsubmit=e=>{e.preventDefault();choose();};
  const quit=$('quit-dialog');let quitResume=false;
  $('mobile-quit').onclick=()=>{quitResume=Boolean(clock&&!paused&&!session.done);if(quitResume)setPaused(true);quit.showModal();};
  quit.addEventListener('close',()=>{if(quitResume)setPaused(false);quitResume=false;});
  const quitRestart=(fresh)=>{quitResume=false;quit.close();if(fresh)$('seed').value=createNewSeed();choose();};
  $('quit-retry').onclick=()=>quitRestart(false);$('quit-new').onclick=()=>quitRestart(true);
  $('back').onclick=()=>{if(selected!==null&&!window.confirm('同じseedでSET 1からやり直しますか？'))return;choose();};
  $('new-run').onclick=()=>{if(selected!==null&&!window.confirm('新しいseedで最初から始めますか？'))return;$('seed').value=createNewSeed();choose();};
  window.addEventListener('resize',()=>{if(session)paint();});
  for(const button of previewButtons)button.onclick=()=>{if(button.dataset.layoutPreview==='selection'&&selected!==null)choose();setLayoutPreview(button.dataset.layoutPreview);};
  choose();setLayoutPreview('game');
}catch(error){$('error').hidden=false;$('error').textContent=error.message;$('status').textContent='起動エラー';console.error(error);}

})();

// Viewport sizing
(()=>{
  const root=document.getElementById('viewport-fit-root');
  const app=root?.querySelector('.app');
  if(!root||!app)return;
  let raf=0;
  function fit(){
    cancelAnimationFrame(raf);
    raf=requestAnimationFrame(()=>{
      app.style.removeProperty('width');
      app.style.removeProperty('height');
      app.style.setProperty('zoom','1');
      if(window.matchMedia('(orientation:portrait) and (max-width:700px)').matches){
        root.dataset.fitScale='1';root.dataset.naturalSize=`${app.offsetWidth}x${app.offsetHeight}`;root.dataset.availableSize=`${root.clientWidth}x${root.clientHeight}`;return;
      }
      const rs=getComputedStyle(root);
      const px=v=>Number.parseFloat(v)||0;
      const availW=Math.max(1,root.clientWidth-px(rs.paddingLeft)-px(rs.paddingRight));
      const availH=Math.max(1,root.clientHeight-px(rs.paddingTop)-px(rs.paddingBottom));
      // Original fixed-ratio desktop: top align and cap viewport zoom to the GitHub layout scale.
      if(window.matchMedia('(min-width:1024px)').matches){
        const naturalW=Math.max(1,app.offsetWidth),naturalH=Math.max(1,app.offsetHeight);
        const scale=Math.max(.01,Math.min(1130/naturalW,availW/naturalW,availH/naturalH));
        app.style.setProperty('width',naturalW+'px','important');
        app.style.setProperty('height',naturalH+'px','important');
        app.style.setProperty('zoom',String(scale));
        root.dataset.fitScale=scale.toFixed(5);
        root.dataset.naturalSize=`${naturalW}x${naturalH}`;
        root.dataset.availableSize=`${Math.round(availW)}x${Math.round(availH)}`;
        return;
      }
      const naturalW=Math.max(1,app.offsetWidth);
      const naturalH=Math.max(1,app.offsetHeight);
      app.style.setProperty('width',naturalW+'px','important');
      app.style.setProperty('height',naturalH+'px','important');
      const scale=Math.max(.01,Math.min(availW/naturalW,availH/naturalH));
      app.style.setProperty('zoom',String(scale));
      root.dataset.fitScale=scale.toFixed(5);
      root.dataset.naturalSize=`${naturalW}x${naturalH}`;
      root.dataset.availableSize=`${Math.round(availW)}x${Math.round(availH)}`;
    });
  }
  window.__ecologicaFit={fit,get scale(){return Number(root.dataset.fitScale||1)}};
  window.addEventListener('resize',fit,{passive:true});
  window.addEventListener('orientationchange',fit,{passive:true});
  if(window.visualViewport)visualViewport.addEventListener('resize',fit,{passive:true});
  new ResizeObserver(fit).observe(app);
  fit();
})();
