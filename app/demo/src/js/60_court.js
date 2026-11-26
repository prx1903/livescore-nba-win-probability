/* ---------- court: full court with ball movement, the last 10 shots and the shot chart ----------
   Data positions are relative to the basket being attacked ("attack frame"): x 0-50 ft sideline to sideline, y ft out
   from the centre of that basket. On the full court (94 x 50 ft, viewBox units = ft) every position is drawn at the
   basket its team attacks at that moment: the home team attacks the left basket in the first half (Q1-Q2) and the
   right basket from Q3 on (overtime included); the away team the other one. This side choice is visual: the data does
   not say where each team started.
   The ball path is built from the events: before a shot it comes from passing spots, flies to the basket in an arc
   (height via ball size and shadow), on a rebound bounces off the rim to the rebounder; after a defensive rebound or a
   turnover it travels to half court and the other team's attack continues from there. Shot and rebound locations,
   times and teams come from the data; passing spots and bounce direction are visual only (picked deterministically
   from the event order). Every path segment keeps the team whose basket its positions refer to (fr) apart from the
   team whose colour it shows (team): a defensive rebound is drawn at the shooting team's basket in the rebounder's
   colour. Two modes: "live" (ball and the last 10 shots of the current half) and "chart" (every shot so far, the away
   team always at the left basket and the home team at the right one, with period and team filters). */
const SHOTS_N=10, HALF=1440;
const WP=[[25,26],[9,20],[41,20],[3,4],[47,4],[17,14],[33,14],[16,25],[34,25]];
const hr=(k,s)=>{const x=Math.sin(k*12.9898+s*78.233)*43758.5453;return x-Math.floor(x)};
/* attack-frame position -> court position; attacks left: x along the baseline, y out towards half court */
const atLeft=(fr,t)=>(fr===1)===(t<HALF);
const toC=(x,y,left)=>left?[5.25+y,x]:[88.75-y,50-x];
const toCt=(x,y,fr,t)=>toC(x,y,atLeft(fr,t));
function buildKf(g){
  const S=[], sh={}, se=[];
  (g.sh||[]).forEach(p=>sh[p[0]]=p);
  let pos=null, team=-1, live=false, tfree=0, tprev=-1, prevTot=0, lastEnd=-1e9, gap=0, lastKd=0, midX=null;
  /* segments are added in order; a segment that would start before the previous one ends is shifted forward (the ball never jumps) */
  const add=(t0,t1,x0,y0,x1,y1,k,tm,peak,hide,fr)=>{
    if(t0<lastEnd){const d=lastEnd-t0;t0+=d;t1+=d}
    const s={t0,t1:Math.max(t1,t0+0.01),x0,y0,x1,y1,k,team:tm,fr:fr===undefined?tm:fr,peak:peak||0,hide:!!hide};
    S.push(s); lastEnd=s.t1; return s;
  };
  const nextT=k=>{for(let j=k+1;j<g.ev.length;j++)if(g.ev[j][8]>=1&&g.ev[j][8]<=5)return g.ev[j][0];return 1e9};
  /* possession changed: the ball travels to half court in the old team's frame; the new attack starts at the same spot */
  const toMid=(x,y,t0,t1,col,fr)=>{add(t0,t1,x,y,x,41.5,'m',col,0,0,fr);midX=50-x};
  const leave=()=>{if(live&&pos){toMid(pos.x,pos.y,tfree,tfree+0.8,team,team);tfree=lastEnd;gap=0.3}live=false;pos=null};
  const approach=(k,tm,tx,ty,te)=>{
    if(live&&pos&&team!==tm)leave();                     /* possession changed without an event */
    let ts,x0,y0;
    if(!live||!pos){ts=Math.max(tfree+gap,te-20);x0=midX!==null?midX:18+14*hr(k,1);y0=41.5}
    else{ts=Math.max(tfree,te-24);x0=pos.x;y0=pos.y}
    midX=null; ts=Math.min(ts,te);
    const D=te-ts, pts=[[x0,y0]], n=D>16?3:(D>9?2:(D>4?1:0));
    for(let j=0;j<n;j++)pts.push(WP[Math.floor(hr(k,2+j)*WP.length)]);
    pts.push([tx,ty]);
    const step=D/(pts.length-1);
    for(let j=0;j<pts.length-1;j++)add(ts+j*step,ts+(j+1)*step,pts[j][0],pts[j][1],pts[j+1][0],pts[j+1][1],'m',tm);
    pos={x:tx,y:ty};team=tm;live=true;
  };
  g.ev.forEach((r,k)=>{
    const kd=r[8], tm=r[7], tot=r[2]+r[3], scored=tot>prevTot; prevTot=tot;
    let te=r[0];
    if(te<=tprev)te=tprev+((kd===2||lastKd===2)?0.9:0.35);   /* events in the same second, one after another */
    tprev=te; if(kd)lastKd=kd;
    if(kd===6){leave();midX=null;pos={x:25,y:41.75};team=tm;live=tm>=0;tfree=te;gap=0;if(live)add(te,te,25,41.75,25,41.75,'m',tm);return}
    if(kd===7){if(live&&pos)add(Math.max(tfree,te),Math.max(tfree,te)+0.6,pos.x,pos.y,pos.x,pos.y,'x',team,0,1);
      live=false;pos=null;midX=null;tfree=lastEnd;gap=0;return}
    if(kd===1&&sh[k]){
      const p=sh[k], x=p[1], y=Math.min(p[2],41);
      approach(k,tm,x,y,te);
      const d=Math.hypot(x-25,y), f=add(te,te+0.35+d/28,x,y,25,0.4,'f',tm,0.6+d/40); f.sh=p;
      se.push([f.t1,p,f.t0]);
      if(p[4]){add(f.t1,f.t1+0.35,25,0.4,25,-0.8,'x',tm,0,1);live=false;team=1-tm;pos=null;midX=null;tfree=lastEnd;gap=2.5}
      else{pos={x:25,y:0.4};tfree=f.t1}
      return;
    }
    if(kd===2&&tm>=0){
      if(live&&pos&&team!==tm)leave();
      const fromLine=!(live&&pos&&team===tm);
      add(Math.max(tfree,te-0.5),te,fromLine?25:pos.x,fromLine?13.75:pos.y,25,13.75,'m',tm);
      const f=add(te,te+0.3,25,13.75,25,0.4,'f',tm,0.5); f.ft=1; f.made=scored;
      if(scored){add(f.t1,f.t1+0.2,25,0.4,25,-0.8,'x',tm,0,1);live=false;team=1-tm;pos=null;midX=null;tfree=lastEnd;gap=2.5}
      else{pos={x:25,y:0.4};team=tm;live=true;tfree=f.t1}
      return;
    }
    if((kd===3||kd===4)&&tm>=0){
      /* the rebound happens at the basket of the team that shot: that team's frame */
      const fr=kd===3?tm:(team>=0?team:1-tm);
      const th=(hr(k,5)-0.5)*2.6, rr=3+6*hr(k,6), x=25+rr*Math.sin(th), y=Math.max(0.5,1+rr*Math.cos(th));
      add(Math.max(tfree,te-0.8),te,pos?pos.x:25,pos?pos.y:0.4,x,y,'m',tm,0,0,fr);
      if(kd===3){pos={x,y};team=tm;live=true;tfree=lastEnd}
      else{const tx=Math.min(te+2.4,Math.max(te+0.6,te+(nextT(k)-te)*0.45));
        toMid(x,y,te+0.15,tx,tm,fr);team=tm;live=false;pos=null;tfree=lastEnd;gap=0.3}
      return;
    }
    if(kd===5&&tm>=0){
      if(live&&pos&&team!==tm)leave();
      const w=WP[Math.floor(hr(k,7)*WP.length)];
      if(live&&pos)add(Math.max(tfree,te-1.5),te,pos.x,pos.y,w[0],w[1],'m',tm);
      else add(Math.max(tfree+gap,te-3),te,18+14*hr(k,1),41.5,w[0],w[1],'m',tm);
      const tx=Math.min(te+2,Math.max(te+0.5,te+(nextT(k)-te)*0.45));
      toMid(w[0],w[1],te+0.1,tx,1-tm,tm);
      team=1-tm;live=false;pos=null;tfree=lastEnd;gap=0.3;return;
    }
  });
  g._kf=S; g._se=se; g._fl=S.filter(s=>s.k==='f');
}
function ballAt(S,tau){
  let lo=0,hi=S.length-1,i=-1;
  while(lo<=hi){const m=(lo+hi)>>1; if(S[m].t0<=tau){i=m;lo=m+1}else hi=m-1}
  if(i<0)return null;
  const s=S[i], base={team:s.team,fr:s.fr,t:s.t0};
  if(tau>=s.t1)return s.hide?null:{...base,x:s.x1,y:s.y1,h:0,o:1};
  const u=(tau-s.t0)/(s.t1-s.t0);
  if(s.k==='f')return {...base,x:s.x0+(s.x1-s.x0)*u,y:s.y0+(s.y1-s.y0)*u,h:4*u*(1-u)*s.peak,o:1,fl:1};
  const e=u*u*(3-2*u);
  return {...base,x:s.x0+(s.x1-s.x0)*e,y:s.y0+(s.y1-s.y0)*e,h:0,o:s.k==='x'?1-u:1};
}
const teamCol=t=>t===1?'var(--home)':t===0?'var(--away)':'var(--muted)';
/* is the shot a three: for made shots the points in the source, for misses the location (23.75 ft arc, 22 ft in the corner) */
const isThree=p=>{const d=Math.hypot(p[1]-25,p[2]);return p[4]?p[5]===3:(d>=23.6||(Math.abs(p[1]-25)>=21.9&&p[2]<=8.95))};
function shotFx(s,phase){
  const L=el('shotFx'), col=teamCol(s.team), left=atLeft(s.fr,s.t0);
  const [x0,y0]=toC(s.x0,s.y0,left), [x1,y1]=toC(s.x1,s.y1,left);
  if(phase==='start'){
    const mx=(x0+x1)/2, my=(y0+y1)/2-3.2*s.peak;
    const lab=s.ft?'free throw':(isThree(s.sh)?'3PT':'2PT');
    const ly=y0-2.8<0?y0+3.7:y0-2.8;
    L.innerHTML=`<path class="fx-arc" d="M${x0.toFixed(2)} ${y0.toFixed(2)} Q${mx.toFixed(2)} ${my.toFixed(2)} ${x1.toFixed(2)} ${y1.toFixed(2)}" stroke="${col}"/>`
      +`<circle class="fx-burst" cx="${x0.toFixed(2)}" cy="${y0.toFixed(2)}" r="1.3" stroke="${col}"/>`
      +`<text class="fx-lab" x="${x0.toFixed(2)}" y="${ly.toFixed(2)}" text-anchor="middle">${lab}</text>`;
  }else{
    const made=s.ft?s.made:s.sh[4]===1, [rx,ry]=toC(25,0,left);
    L.insertAdjacentHTML('beforeend',`<circle class="fx-rim" cx="${rx}" cy="${ry}" r="1.2" stroke="${made?col:'var(--muted)'}"/>`
      +(s.ft?`<text class="fx-lab" x="${rx}" y="${ry-2.3}" text-anchor="middle">${made?'+1':'miss'}</text>`:''));
  }
  clearTimeout(L._t); L._t=setTimeout(()=>{L.textContent=''},1600);
}
/* flights that start / end in this frame (since the previous frame); a flight skipped at high speed is caught too */
function fxCheck(g,tau){
  const lt=g._lastTau; g._lastTau=tau;
  if(lt===undefined||tau<=lt||tau-lt>30||!g._fl)return;
  const F=g._fl; let lo=0,hi=F.length;
  while(lo<hi){const m=(lo+hi)>>1; if(F[m].t0<=lt)lo=m+1; else hi=m}
  let started=null; for(let i=lo;i<F.length&&F[i].t0<=tau;i++)started=F[i];
  if(started)shotFx(started,'start');
  let ended=null; for(let i=Math.max(0,lo-3);i<F.length&&F[i].t0<=tau;i++)if(F[i].t1>lt&&F[i].t1<=tau)ended=F[i];
  if(ended)shotFx(ended,'end');
}
let courtMode='live', chartPer='all', chartTeam='both';
const ballEls=()=>['ball','ballShadow','ballTrail','ballHalo'].map(el);
function hideBall(){const [B,Sd,Tr,Hl]=ballEls();B.style.display=Sd.style.display=Tr.style.display='none';Hl.style.opacity=0}
function animCourt(){
  const g=G[sel], st=ST[sel];
  if(courtMode!=='live'||st.s!=='live'||!g.sh)return hideBall();
  const [B,Sd,Tr,Hl]=ballEls(), tau=T-g.tip, dur=g.ev[g.ev.length-1][0];
  if(tau<=0||tau>=dur)return hideBall();
  if(!g._kf)buildKf(g);
  fxCheck(g,tau);
  const b=ballAt(g._kf,tau);
  if(!b||b.o<=0.02)return hideBall();
  const col=teamCol(b.team), lift=1.6*b.h, [cx,cy]=toCt(b.x,b.y,b.fr,b.t);
  B.style.display=Sd.style.display=Tr.style.display='';
  B.setAttribute('cx',cx.toFixed(2)); B.setAttribute('cy',(cy-lift).toFixed(2)); B.setAttribute('r',(0.95+0.75*b.h).toFixed(2));
  B.style.fill=col; B.style.opacity=b.o;
  Sd.setAttribute('cx',cx.toFixed(2)); Sd.setAttribute('cy',(cy+0.4).toFixed(2)); Sd.style.opacity=(0.3*b.o*(1-0.5*b.h)).toFixed(2);
  Hl.setAttribute('cx',cx.toFixed(2)); Hl.setAttribute('cy',(cy-lift).toFixed(2)); Hl.setAttribute('r',(2.1+0.9*b.h).toFixed(2));
  Hl.style.fill=col; Hl.style.opacity=b.fl?0.28:0;
  let pts='';
  for(let j=6;j>=0;j--){const q=ballAt(g._kf,tau-j*0.15);
    if(q&&q.o>0.05&&q.team===b.team){const [qx,qy]=toCt(q.x,q.y,q.fr,q.t);pts+=`${qx.toFixed(2)},${(qy-1.6*q.h).toFixed(2)} `}}
  Tr.setAttribute('points',pts); Tr.style.stroke=col; Tr.style.opacity=(0.4*b.o).toFixed(2);
}
/* one shot marker; newest: pulse and points label */
function shotMark(g,p,cx,cy,op,newest){
  const col=teamCol(p[3]), e=g.ev[p[0]], r=newest?1.35:1.1, x=cx.toFixed(2), y=cy.toFixed(2), ly=(cy-2.1<0.5?cy+3.4:cy-2.1).toFixed(2);
  const tip=`${perName(e[4])} ${e[5]} · ${p[3]?g.home:g.away} · ${p[4]?p[5]+' pts':'missed'}`;
  let s='';
  if(newest)s+=`<circle class="pulse" cx="${x}" cy="${y}" r="1.2" stroke="${col}"/>`;
  s+=p[4]?`<circle class="s-made" cx="${x}" cy="${y}" r="${r}" fill="${col}" opacity="${op}"/>`
         :`<circle class="s-miss" cx="${x}" cy="${y}" r="${r-0.2}" stroke="${col}" opacity="${op}"/>`;
  if(newest)s+=`<text class="lastlab" x="${x}" y="${ly}" text-anchor="middle">${p[4]?'+'+p[5]:'miss'}</text>`;
  return s+`<circle class="hit" cx="${x}" cy="${y}" r="2.2"><title>${tip}</title></circle>`;
}
let courtSig='', courtGame=-1;
function drawCourt(g,st){
  const G0=el('shots'), fin=st.s==='final';
  /* a new game starts with the live view and no filters */
  if(g.id!==courtGame){courtGame=g.id;courtMode='live';chartPer='all';chartTeam='both';statPer='all'}
  if(fin)courtMode='chart';
  el('courtModes').classList.toggle('hidden',fin||st.s==='pre');
  el('courtModes').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===courtMode));
  el('chartFilters').classList.toggle('hidden',courtMode!=='chart');
  el('ctAway').textContent=g.away; el('ctHome').textContent=g.home;
  el('chartPer').querySelectorAll('button').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.p===chartPer);if(b.dataset.p==='ot')b.hidden=!g.ot});
  el('chartTeam').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===chartTeam));
  if(!g.sh){if(courtSig!=='none'+sel){courtSig='none'+sel;G0.textContent='';el('courtEnds').textContent=''}return}
  if(!g._kf)buildKf(g);
  const tau=fin?1e9:st.s==='pre'?-1:T-g.tip;
  let lo=0,hi=g._se.length;                                /* number of shots that have reached the basket */
  while(lo<hi){const m=(lo+hi)>>1; if(g._se[m][0]<=tau)lo=m+1; else hi=m}
  const sig=[sel,lo,courtMode,chartPer,chartTeam,tau<HALF].join('|');
  animCourt(); drawShotZones(g,st);
  if(sig===courtSig)return;
  courtSig=sig;
  const ends=el('courtEnds');
  let s='';
  if(courtMode==='live'){
    hideBall();
    const firstHalf=tau<HALF, homeLeft=firstHalf;
    /* the last 10 shots of the current half: after half-time the teams change sides and the court starts empty */
    const vis=g._se.slice(0,lo).filter(q=>(g.ev[q[1][0]][4]<=2)===firstHalf).slice(-SHOTS_N);
    vis.forEach((q,i)=>{const p=q[1], [x,y]=toCt(p[1],Math.min(p[2],41),p[3],q[2]);
      s+=shotMark(g,p,x,y,(0.35+0.65*(i+1)/vis.length).toFixed(2),i===vis.length-1)});
    ends.innerHTML=`<span><b class="${homeLeft?'h':'a'}"></b>${homeLeft?g.home:g.away} attack ◀</span>`
      +`<span class="lg"><i class="mk"></i>made <i class="mk o"></i>missed</span>`
      +`<span>▶ ${homeLeft?g.away:g.home} attack<b class="${homeLeft?'a':'h'}"></b></span>`;
  }else{
    /* shot chart: every shot so far, away team at the left basket, home team at the right basket */
    const vis=g._se.slice(0,lo).filter(q=>{const p=q[1], pe=g.ev[p[0]][4];
      return (chartPer==='all'||(chartPer==='ot'?pe>4:pe===+chartPer))&&(chartTeam==='both'||(chartTeam==='home')===(p[3]===1))});
    vis.forEach(q=>{const p=q[1], [x,y]=toC(p[1],Math.min(p[2],41),p[3]!==1);
      s+=shotMark(g,p,x,y,'0.9',false)});
    ends.innerHTML=`<span><b class="a"></b>${g.away} ◀</span><span class="lg"><i class="mk"></i>made <i class="mk o"></i>missed · ${vis.length} shots</span><span>▶ ${g.home}<b class="h"></b></span>`;
  }
  G0.innerHTML=s;
}
