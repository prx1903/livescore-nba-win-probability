/* ---------- stats view: team stats, shot zones, score margin and game cards ----------
   Everything is counted from the events that have arrived (index < st.k), so the numbers grow with the replay.
   Field goals come from the located shots (every field-goal attempt of these games has a location); free throws,
   rebounds and turnovers from the event classes of build_day_data.py; fouls from the event texts. */
let statPer='all';
const perOk=(pe,f)=>f==='all'||(f==='ot'?pe>4:pe===+f);
const inPaint=p=>Math.abs(p[1]-25)<=8&&p[2]<=13.75;
function teamStats(g,k,f){
  const z=()=>({fgm:0,fga:0,tpm:0,tpa:0,ftm:0,fta:0,oreb:0,dreb:0,tov:0,pf:0}), S=[z(),z()];   /* [away, home] */
  (g.sh||[]).forEach(p=>{if(p[0]>=k||!perOk(g.ev[p[0]][4],f))return;
    const s=S[p[3]]; s.fga++; if(p[4])s.fgm++; if(isThree(p)){s.tpa++; if(p[4])s.tpm++}});
  let prev=0;
  for(let i=0;i<k;i++){const e=g.ev[i], tot=e[2]+e[3], tm=e[7], kd=e[8];
    if(tm>=0&&perOk(e[4],f)){const s=S[tm];
      if(kd===2){s.fta++; if(tot>prev)s.ftm++}
      else if(kd===3)s.oreb++; else if(kd===4)s.dreb++; else if(kd===5)s.tov++;
      else if(kd===0&&/foul/i.test(TYPES[e[6]]))s.pf++;}
    prev=tot;}
  return S;
}
function drawTeamStats(g,st){
  const S=teamStats(g,st.k,statPer), [A,H]=S;
  el('tHead').innerHTML=`<span><i class="a"></i>${g.away}</span><span><i class="h"></i>${g.home}</span>`;
  const rows=[['Field goals','fgm','fga'],['3-pointers','tpm','tpa'],['Free throws','ftm','fta'],
              ['Off. rebounds','oreb'],['Def. rebounds','dreb'],['Turnovers','tov'],['Fouls','pf']];
  el('tstats').innerHTML=rows.map(([lab,m,a])=>{
    let va,vh,wa,wh;
    if(a){va=`${A[m]}/${A[a]}`;vh=`${H[m]}/${H[a]}`;wa=A[a]?A[m]/A[a]:0;wh=H[a]?H[m]/H[a]:0}
    else{va=A[m];vh=H[m];const t=A[m]+H[m];wa=t?A[m]/t:0;wh=t?H[m]/t:0}
    return `<div class="trow"><span class="v">${va}</span><div class="tb l"><i class="a" style="width:${(wa*100).toFixed(1)}%"></i></div>`
      +`<span class="k">${lab}${a?`<small>${A[a]?Math.round(wa*100):0}% · ${H[a]?Math.round(wh*100):0}%</small>`:''}</span>`
      +`<div class="tb"><i class="h" style="width:${(wh*100).toFixed(1)}%"></i></div><span class="v r">${vh}</span></div>`}).join('');
  el('statPer').querySelectorAll('button').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.p===statPer);
    if(b.dataset.p==='ot')b.hidden=!(st.pe>4)});
}
/* shooting by zone for the shots in the chart (same filters) */
function drawShotZones(g,st){
  const box=el('zones');
  if(courtMode!=='chart'||!g.sh){box.textContent='';return}
  const z=[[0,0,0,0],[0,0,0,0],[0,0,0,0]];          /* paint, mid-range, 3PT: [away made, away att, home made, home att] */
  g.sh.forEach(p=>{if(p[0]>=st.k||!perOk(g.ev[p[0]][4],chartPer))return;
    const r=z[isThree(p)?2:inPaint(p)?0:1], o=p[3]?2:0; r[o+1]++; if(p[4])r[o]++});
  const pc=(m,a)=>a?Math.round(m/a*100)+'%':'–';
  box.innerHTML=['Paint','Mid-range','3PT'].map((n,i)=>{const r=z[i];
    return `<div><small>${n}</small><div class="zv"><span class="a">${chartTeam!=='home'?pc(r[0],r[1]):''}</span>`
      +`<span class="h">${chartTeam!=='away'?pc(r[2],r[3]):''}</span></div></div>`}).join('');
}
/* score margin through the game: up = home ahead, down = away ahead */
function drawMargin(g,st){
  const W=1000,H=170,PL=72,PR=10,PT=10,PB=22, tot=g.ev[g.ev.length-1][0], maxT=Math.max(2880,tot);
  let mx=5; for(let i=0;i<st.k;i++)mx=Math.max(mx,Math.abs(g.ev[i][2]-g.ev[i][3]));
  mx=Math.ceil(mx/10)*10;
  const X=t=>PL+(W-PL-PR)*t/maxT, Y=m=>PT+(H-PT-PB)*(0.5-m/(2*mx)), y0=Y(0);
  let d=`M${X(0)} ${y0}`, prev=0;
  for(let i=0;i<st.k;i++){const e=g.ev[i], m=e[2]-e[3]; d+=` L${X(e[0]).toFixed(1)} ${Y(prev).toFixed(1)} L${X(e[0]).toFixed(1)} ${Y(m).toFixed(1)}`; prev=m}
  const tEnd=st.s==='final'?tot:st.k?Math.max(st.el,g.ev[st.k-1][0]):0;
  d+=` L${X(tEnd).toFixed(1)} ${Y(prev).toFixed(1)} L${X(tEnd).toFixed(1)} ${y0} Z`;
  let s=`<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Score margin through the game">`
    +`<defs><clipPath id="mUp"><rect x="0" y="0" width="${W}" height="${y0}"/></clipPath><clipPath id="mDn"><rect x="0" y="${y0}" width="${W}" height="${H}"/></clipPath></defs>`;
  [mx,mx/2,-mx/2,-mx].forEach(v=>{s+=`<line x1="${PL}" x2="${W-PR}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)" vector-effect="non-scaling-stroke"/>`
    +`<text x="${PL-8}" y="${Y(v)+4}" text-anchor="end" font-size="12" fill="var(--muted)">${v>0?g.home:g.away} +${Math.abs(v)}</text>`});
  const nper=maxT>2880?4+Math.ceil((maxT-2880)/300):4; let t0=0;
  for(let p=1;p<=nper;p++){const t1=Math.min(p<=4?p*720:2880+(p-4)*300,maxT);
    if(p>1)s+=`<line x1="${X(t0)}" x2="${X(t0)}" y1="${PT}" y2="${H-PB}" stroke="var(--axis)" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>`;
    s+=`<text x="${X((t0+t1)/2)}" y="${H-PB+16}" text-anchor="middle" font-size="12" fill="var(--muted)">${perName(p)}</text>`; t0=t1}
  s+=`<path d="${d}" fill="var(--home)" opacity=".75" clip-path="url(#mUp)"/><path d="${d}" fill="var(--away)" opacity=".75" clip-path="url(#mDn)"/>`
    +`<line x1="${PL}" x2="${W-PR}" y1="${y0}" y2="${y0}" stroke="var(--axis)" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
  el('marginWrap').innerHTML=s;
}
/* lead changes, biggest lead, time in front and longest unanswered run, up to the current moment */
function gameCards(g,st){
  const lead=[0,0], front=[0,0], run=[0,0]; let changes=0, leader=0, curTeam=-1, cur=0, prevA=0, prevH=0;
  const tEnd=st.s==='final'?g.ev[g.ev.length-1][0]:st.el;
  for(let i=0;i<st.k;i++){const e=g.ev[i], m=e[2]-e[3];
    const next=i+1<st.k?g.ev[i+1][0]:Math.max(tEnd,e[0]);
    if(m>0)front[1]+=next-e[0]; else if(m<0)front[0]+=next-e[0];
    if(m>0)lead[1]=Math.max(lead[1],m); if(m<0)lead[0]=Math.max(lead[0],-m);
    const L=Math.sign(m); if(L!==0){if(leader!==0&&L!==leader)changes++; leader=L}
    const dh=e[2]-prevH, da=e[3]-prevA;
    if(dh>0&&da===0){cur=curTeam===1?cur+dh:dh;curTeam=1;run[1]=Math.max(run[1],cur)}
    else if(da>0&&dh===0){cur=curTeam===0?cur+da:da;curTeam=0;run[0]=Math.max(run[0],cur)}
    else if(da>0&&dh>0){curTeam=-1;cur=0}
    prevH=e[2]; prevA=e[3];}
  return {changes,lead,front,run};
}
function drawGameCards(g,st){
  const c=gameCards(g,st), two=(a,h)=>`<span class="a">${g.away} ${a}</span><span class="h">${g.home} ${h}</span>`;
  const mm=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
  el('gcards').innerHTML=`<div class="gcard"><small>Lead changes</small><div><span>${c.changes}</span></div></div>`
    +`<div class="gcard"><small>Biggest lead</small><div>${two(c.lead[0],c.lead[1])}</div></div>`
    +`<div class="gcard"><small>Time in front</small><div>${two(mm(c.front[0]),mm(c.front[1]))}</div></div>`
    +`<div class="gcard"><small>Best run</small><div>${two(c.run[0]+'–0',c.run[1]+'–0')}</div></div>`;
}
let gsSig='';
function drawGameStats(g,st){
  if(st.s==='pre')return;
  /* redrawn when an event arrives, the period filter or the theme changes (time in front also grows between events) */
  const sig=[sel,st.k,st.s,statPer,isDark(),Math.floor(st.el/5)].join('|'); if(sig===gsSig)return; gsSig=sig;
  drawTeamStats(g,st); drawMargin(g,st); drawGameCards(g,st);
}
