let curView='games';                                     /* games | stats | model */
/* ---------- drawing ---------- */
function drawMatch(){
  syncFeed(); const g=G[sel],st=ST[sel],ph=phaseOf(st);
  setTeamVars(document.documentElement,g); showPhase(ph);
  drawHero(g,st); if(ph!=='pre')drawCurve(g,st); drawRest(g,st); updateData(); drawDist(g,st); drawWhy(g,st);
  if(ph==='pre'){drawHome(g);drawScale(g)}
}
/* each row of the list carries the colours of its own two teams */
function paintRows(){ROW.forEach((r,i)=>setTeamVars(r.b,G[i]))}
function draw(){
  syncFeed(); rebuild(); layoutList();
  for(let i=0;i<G.length;i++)updateRow(i);
  drawListCounts();
  if(curView==='games')drawFixtures();
  el('clock').textContent=hhmm(T);
  el('scrub').value=T;
  if(curView==='stats')drawMatch(); else updateData();          /* the model view shows the selected game's feed */
}

/* ---------- playback ---------- */
function frame(ts){
  if(playing){
    const dt=lastFrame?(ts-lastFrame)/1000:0; lastFrame=ts;
    T=Math.min(DAY.dayEnd,T+dt*speed);
    if(T>=DAY.dayEnd)setPlay(false);
    if(ts-lastDraw>100){lastDraw=ts;draw()}
    else if(curView==='stats')animCourt();                                /* the court moves every frame */
  }
  requestAnimationFrame(frame);
}
function setPlay(on){playing=on;lastFrame=on?performance.now():0;  /* so that the first frame is not lost */
  el('play').textContent=on?'❚❚':'▶';el('play').title=on?'Pause':'Play'}
el('play').onclick=()=>setPlay(!playing);
el('feedModes').onclick=e=>{const b=e.target.closest('button');if(!b)return;feedMode=b.dataset.v;syncFeed();draw()};
el('speed').onchange=e=>{speed=+e.target.value};
el('scrub').min=DAY.dayStart; el('scrub').max=DAY.dayEnd; el('scrub').step=30;
el('scrub').oninput=e=>{T=+e.target.value;draw()};

/* ---------- view and theme ---------- */
/* three views: games (fixture list), stats (one game), model */
function view(v){
  curView=v;
  el('viewGames').classList.toggle('hidden',v!=='games');
  el('viewMatches').classList.toggle('hidden',v!=='stats');
  el('viewModel').classList.toggle('hidden',v!=='model');
  [['navG','games'],['navM','stats'],['navD','model']].forEach(([id,k])=>el(id).setAttribute('aria-current',v===k?'page':'false'));
  if(v==='games')drawFixtures(); else if(v==='stats')drawMatch();
  window.scrollTo(0,0);
}
el('navG').onclick=()=>view('games'); el('navM').onclick=()=>view('stats'); el('navD').onclick=()=>view('model');
/* segmented controls of the stats view */
const segClick=(id,attr,set)=>{el(id).onclick=e=>{const b=e.target.closest('button');if(!b)return;set(b.dataset[attr]);courtSig='';drawMatch()}};
segClick('courtModes','m',v=>{courtMode=v}); segClick('chartPer','p',v=>{chartPer=v}); segClick('chartTeam','t',v=>{chartTeam=v});
segClick('statPer','p',v=>{statPer=v});
el('fxFilters').onclick=e=>{const b=e.target.closest('button');if(!b)return;fxFilt=b.dataset.f;fxSig='';drawFixtures()};
el('theme').onclick=()=>{const r=document.documentElement;r.dataset.theme=r.dataset.theme==='dark'?'light':'dark';paintRows();paintFixtures();draw()};
el('filters').onclick=e=>{const b=e.target.closest('button');if(!b)return;filt=b.dataset.f;sig='';
  const vis=listOrder(ST,filt).flatMap(g=>g.ix);
  if(!vis.includes(sel)&&vis.length)sel=vis[0];
  draw()};
document.addEventListener('keydown',e=>{
  if(e.code==='Space'&&e.target.tagName!=='SELECT'&&e.target.tagName!=='INPUT'){e.preventDefault();setPlay(!playing)}
  if(curView==='stats'&&(e.code==='ArrowDown'||e.code==='ArrowUp')&&e.target.tagName!=='SELECT'&&e.target.tagName!=='INPUT'){e.preventDefault();
    const vis=listOrder(ST,filt).flatMap(g=>g.ix);
    const at=vis.indexOf(sel); if(at>=0){sel=vis[(at+(e.code==='ArrowDown'?1:vis.length-1))%vis.length];markSel();drawMatch()}}
});
/* The part of the browser window below the usable screen area (a window taller than the screen, or reaching under the
   taskbar) is not visible: every view keeps that much more free space at the bottom, so the side columns and the last
   cards always end inside the visible area. Checked on load, on resize and every 2 s (moving a window fires no event). */
function fitWindow(){
  const s=window.screen, bottom=(s.availTop||0)+s.availHeight, hidden=Math.max(0,window.screenY+window.outerHeight-bottom);
  const v=Math.min(450,Math.max(48,Math.round(hidden)+48))+'px';
  if(document.documentElement.style.getPropertyValue('--safe-b')!==v)document.documentElement.style.setProperty('--safe-b',v);
}
addEventListener('resize',fitWindow); setInterval(fitWindow,2000); fitWindow();
paintRows(); paintFixtures(); rebuild(); sel=ST.findIndex(s=>s.s==='live'); if(sel<0)sel=0;
buildData(); drawCal(); drawTime(); drawAccText(); drawHealth(); draw(); requestAnimationFrame(frame);
