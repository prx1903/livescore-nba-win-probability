/* ---------- games: fixture list ----------
   One card per game: status, the two teams with their scores, a small win-probability curve and a ring with the
   favourite's probability (the winner when the game is over). Cards are built once and updated in place; a click opens
   the game in the Stats view. */
let fxFilt='all', fxSig='';
const FX=[];
/* the game's probability curve, thinned to about 120 points: [game seconds, home win probability] */
function sparkPoints(g){
  if(g._sp)return g._sp;
  const ev=g.ev, step=Math.max(1,Math.ceil(ev.length/120)), pts=[[0,g.pre]];
  for(let i=0;i<ev.length;i+=step)pts.push([ev[i][0],ev[i][1]]);
  pts.push([ev[ev.length-1][0],ev[ev.length-1][1]]);
  return g._sp=pts;
}
function sparkSvg(g,st){
  const W=150,H=44,M=H/2, dur=Math.max(2880,g.ev[g.ev.length-1][0]), el=st.s==='final'?1e9:st.el;
  const pts=sparkPoints(g).filter(p=>p[0]<=el);
  if(st.s!=='final'&&st.k)pts.push([st.el,st.p]);
  const X=t=>2+(W-4)*t/dur, Y=p=>3+(H-6)*(1-p);
  const line=pts.map(p=>X(p[0]).toFixed(1)+','+Y(p[1]).toFixed(1)).join(' ');
  const last=pts[pts.length-1], area=`2,${M} ${line} ${X(last[0]).toFixed(1)},${M}`, id='sp'+g.id;
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true">`
    +`<line x1="2" x2="${W-2}" y1="${M}" y2="${M}" stroke="var(--axis)" stroke-dasharray="2 3"/>`
    +`<clipPath id="${id}u"><rect width="${W}" height="${M}"/></clipPath><clipPath id="${id}d"><rect y="${M}" width="${W}" height="${M}"/></clipPath>`
    +`<polygon points="${area}" fill="var(--home)" opacity=".55" clip-path="url(#${id}u)"/>`
    +`<polygon points="${area}" fill="var(--away)" opacity=".55" clip-path="url(#${id}d)"/>`
    +(st.s==='live'?`<circle cx="${X(last[0]).toFixed(1)}" cy="${Y(last[1]).toFixed(1)}" r="3" fill="var(--accent)"/>`:'')+'</svg>';
}
/* ring: share of the favourite (or the winner), its abbreviation underneath */
function ringSvg(g,st){
  const fin=st.s==='final', home=st.p>=0.5, team=home?g.home:g.away, col=home?'var(--home)':'var(--away)';
  const share=home?st.p:1-st.p, C=2*Math.PI*25;
  const big=fin?'W':(home?pcs(st.p,false):pcsA(st.p,false)).replace('%','');
  return `<svg class="ring" viewBox="0 0 64 64" role="img" aria-label="${fin?team+' won':team+' '+pct(share)+'% to win'}">`
    +`<circle cx="32" cy="32" r="25" fill="none" stroke="var(--surface-2)" stroke-width="6"/>`
    +`<circle cx="32" cy="32" r="25" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" `
    +`stroke-dasharray="${(C*share).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 32 32)"/>`
    +`<text x="32" y="33" text-anchor="middle" font-family="var(--f-num)" font-weight="700" font-size="17" fill="var(--ink)">${big}</text>`
    +`<text x="32" y="45" text-anchor="middle" font-size="9" font-weight="700" fill="var(--muted)">${team}</text></svg>`;
}
function makeFixture(i){
  const g=G[i], b=document.createElement('button');
  b.type='button'; b.className='fx';
  b.innerHTML=`<div class="st"></div>
    <div class="tms"><div class="tm ta"><i class="a"></i><span>${g.away}</span><span class="sc"></span></div>
      <div class="tm th"><i class="h"></i><span>${g.home}</span><span class="sc"></span></div>
      ${g.syn?'<div class="tag2"><span class="tbadge">TEST</span><span class="tres"></span></div>':''}</div>
    <div class="sp"></div><div class="rg"></div>`;
  b.addEventListener('click',()=>{sel=i;markSel();view('stats')});
  const q=c=>b.querySelector(c);
  FX[i]={b,st:q('.st'),ta:q('.ta'),th:q('.th'),sa:q('.ta .sc'),sh:q('.th .sc'),sp:q('.sp'),rg:q('.rg'),tr:q('.tres'),sig:''};
}
G.forEach((g,i)=>makeFixture(i));
function updateFixture(i){
  const g=G[i], st=ST[i], f=FX[i], pre=st.s==='pre', fin=st.s==='final';
  const sig=[st.s,st.h,st.a,st.k,pct(st.p),isDark(),pre?tipTxt(g):''].join('|');
  if(f.sig===sig&&!(st.s==='live'))return;
  const fs=st.s==='live'?feedState(i):null, warn=fs&&(fs.s==='warn'||fs.s==='bad');
  f.st.className='st'+(st.s==='live'?' live':'');
  f.st.innerHTML=pre?tipTxt(g):fin?'Final'+(st.pe>4?'<br>OT':'')
    :`<span class="dot"></span>${perName(st.pe)}<br>${mmss(st.rem)}${warn?'<span class="warnd" title="data warning"></span>':''}`;
  f.sa.textContent=pre?'':st.a; f.sh.textContent=pre?'':st.h;
  f.ta.classList.toggle('lose',fin&&st.a<st.h); f.th.classList.toggle('lose',fin&&st.h<st.a);
  if(f.sig.split('|').slice(0,4).join('|')!==sig.split('|').slice(0,4).join('|')||!f.sig){
    f.sp.innerHTML=pre?`<div class="sp-pre"><div class="pb2"><i class="a" style="width:${100-pct(g.pre)}%"></i><i class="h"></i></div><small>pregame</small></div>`:sparkSvg(g,st);
  }
  f.rg.innerHTML=ringSvg(g,st);
  /* test game: the result against the pregame favourite; no accuracy is measured */
  if(f.tr)f.tr.textContent=fin?((st.h>st.a)===(g.pre>=0.5)?'Favourite won':'Upset')+' · not measured':'';
  f.sig=sig;
}
function drawFixtures(){
  const gs=listOrder(ST,fxFilt), nsig=gs.map(x=>x.lab+x.ix.join(',')).join('|');
  if(nsig!==fxSig){
    fxSig=nsig;
    const L=el('fxList'); L.textContent='';
    gs.forEach(x=>{
      const h=document.createElement('div'); h.className='fx-grp'; h.textContent=x.lab;
      if(x.k==='test'){const b=document.createElement('button');b.type='button';b.className='info';b.setAttribute('aria-label','About test games');
        b.dataset.tip=`Not part of the night of 18 December: test games run on their own clock, moved by the same play button and speed. Generated by the project's game simulator from 2025-26 team strengths. ${TEST_TIPS.length} games are drawn at random from a pool of ${TESTPOOL.games.length} each time the page opens, plus the generated game of the day. They are made from the model's own pregame expectations, so they are not used to measure accuracy and do not count in the standings or the prediction record.`;
        h.appendChild(b)}
      const grid=document.createElement('div'); grid.className='fx-grid';
      x.ix.forEach(i=>grid.appendChild(FX[i].b));
      L.appendChild(h); L.appendChild(grid);
    });
  }
  const c=grpCounts();
  el('fxCnt').textContent=gamesLabel(c);
  el('fxFilters').querySelectorAll('button').forEach(b=>{
    b.setAttribute('aria-pressed',b.dataset.f===fxFilt);
    if(b.dataset.f!=='all')b.textContent=FLAB[b.dataset.f]+' '+c[b.dataset.f];
  });
  for(let i=0;i<G.length;i++)updateFixture(i);
  drawSide();
}
function paintFixtures(){FX.forEach((f,i)=>{setTeamVars(f.b,G[i]);f.sig=''})}
