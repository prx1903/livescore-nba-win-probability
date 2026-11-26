/* ---------- accuracy ---------- */
/* ACC is written by app/demo/build_page.py from results/baseline_report.txt and results/season_type_report.txt.
   No accuracy number is typed by hand in the page. */
const TIME_LAB=['Q1','Q2','Q3','Q4 first 7 min','last 5 min','overtime'];   /* order of ACC.time */
const SEASON_LAB={regular:'Regular season',playoff:'Playoff',playin:'Play-in'};
const f3=x=>x.toFixed(3);
/* Brier score of a finished real game at one-minute snapshots: model and pregame probability alone (same snapshot rule as the test).
   Always called with the original game (ORIG), never with the events left by a feed test. */
function gameBrier(g){
  if(g._br)return g._br;
  const dur=g.ev[g.ev.length-1][0], last=g.ev[g.ev.length-1], y=last[2]>last[3]?1:0;
  let k=0,sm=0,n=0;
  for(let t=0;t<dur;t+=60){
    while(k<g.ev.length&&g.ev[k][0]<=t)k++;
    if(t===2880)continue;                              /* the end of regulation is not a snapshot (as in the test) */
    const p=k?g.ev[k-1][1]:g.pre; sm+=(p-y)**2; n++;
  }
  return g._br={m:sm,p0:n*(g.pre-y)**2,n};
}
function tipBox(box){let t=box.querySelector('.vtip');if(!t){t=document.createElement('div');t.className='vtip';t.hidden=true;box.appendChild(t)}return t}
function bindTips(box){
  const t=tipBox(box);
  box.querySelectorAll('[data-tip]').forEach(c=>{
    c.addEventListener('pointerenter',()=>{const r=c.getBoundingClientRect(),b=box.getBoundingClientRect();
      t.innerHTML=c.dataset.tip;t.style.left=(r.left+r.width/2-b.left)+'px';t.style.top=(r.top+r.height/2-b.top)+'px';t.hidden=false});
    c.addEventListener('pointerleave',()=>{t.hidden=true});
  });
}
function drawCal(){
  const W=520,H=330,L=48,R=14,T=12,B=44, X=v=>L+(W-L-R)*v, Y=v=>T+(H-T-B)*(1-v);
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calibration: model forecast and observed rate">`;
  [0,.25,.5,.75,1].forEach(v=>{
    s+=`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/>`
      +`<text x="${L-8}" y="${Y(v)+4}" text-anchor="end" font-size="11" fill="var(--muted)">${v*100}%</text>`
      +`<text x="${X(v)}" y="${H-B+16}" text-anchor="middle" font-size="11" fill="var(--muted)">${v*100}%</text>`;
  });
  s+=`<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="var(--axis)" stroke-width="1.5" stroke-dasharray="5 5"/>`
    +`<text x="${X(.6)-6}" y="${Y(.6)-9}" font-size="11" fill="var(--muted)" text-anchor="middle" transform="rotate(-${Math.atan((H-T-B)/(W-L-R))*180/Math.PI} ${X(.6)-6} ${Y(.6)-9})">perfect calibration</text>`;
  /* for both teams: every test moment counts once for home (p) and once for away (1 - p) */
  const K=ACC.cal.length, CAL=ACC.cal.map((a,j)=>{const b=ACC.cal[K-1-j],n=a.n+b.n;
    return {n,p:(a.n*a.p+b.n*(1-b.p))/n,o:(a.n*a.o+b.n*(1-b.o))/n}});
  const pts=CAL.map(c=>`${X(c.p).toFixed(1)},${Y(c.o).toFixed(1)}`).join(' ');
  s+=`<polyline points="${pts}" fill="none" stroke="var(--sx-model)" stroke-width="2" stroke-linejoin="round"/>`;
  CAL.forEach(c=>{
    s+=`<circle cx="${X(c.p)}" cy="${Y(c.o)}" r="4.5" fill="var(--sx-model)" stroke="var(--surface)" stroke-width="2"/>`
      +`<circle cx="${X(c.p)}" cy="${Y(c.o)}" r="13" fill="transparent" data-tip="Model: <b>${(c.p*100).toFixed(1)}%</b><br>Observed: <b>${(c.o*100).toFixed(1)}%</b><br>${fmt(c.n)} team-moments"/>`;
  });
  s+=`<text x="${(L+W-R)/2}" y="${H-6}" text-anchor="middle" font-size="12" fill="var(--ink-2)">Win probability the model gives a team</text>`
    +`<text x="12" y="${(T+H-B)/2}" text-anchor="middle" font-size="12" fill="var(--ink-2)" transform="rotate(-90 12 ${(T+H-B)/2})">Share of games that team won</text></svg>`;
  const box=el('calChart'); box.innerHTML=s; bindTips(box);
  const ex=CAL[8], pc=x=>(x*100).toFixed(0)+'%';
  tip('calInfo','When the model gives a team a certain chance, does that team win that often? Each point is a group of test moments with a similar forecast (10 groups); every moment counts once for each team. Above the dashed line: the team won more often than forecast; below: less often. '
    +`Example: in ${fmt(ex.n)} situations where the model gave a team about ${pc(ex.p)}, that team won ${pc(ex.o)} of the time. `
    +'Source: results/v2/metrics.json, test seasons 2022-23 to 2025-26.');
}
function drawTime(){
  const W=620,H=300,L=48,R=118,T=14,B=40, n=ACC.time.length, gapOT=34;
  const X=i=>L+((W-L-R-gapOT)/(n-1))*i+(i===n-1?gapOT:0), Y=v=>T+(H-T-B)*(1-v/0.28);
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Brier score by part of the game: model and pregame line alone">`;
  [0,.05,.1,.15,.2,.25].forEach(v=>{
    s+=`<line x1="${L}" x2="${W-R+10}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/>`
      +`<text x="${L-8}" y="${Y(v)+4}" text-anchor="end" font-size="11" fill="var(--muted)">${v.toFixed(2)}</text>`;
  });
  const xd=(X(n-2)+X(n-1))/2;
  s+=`<line x1="${xd}" x2="${xd}" y1="${T}" y2="${H-B}" stroke="var(--axis)" stroke-dasharray="3 4"/>`;
  ACC.time.forEach((c,i)=>{s+=`<text x="${X(i)}" y="${H-B+18}" text-anchor="middle" font-size="11" fill="var(--muted)">${TIME_LAB[i]}</text>`});
  [['s','var(--sx-base)','6 5','pregame'],['m','var(--sx-model)','','model']].forEach(([k,col,dash,lab])=>{
    const pts=ACC.time.slice(0,n-1).map((c,i)=>`${X(i)},${Y(c[k]).toFixed(1)}`).join(' ');
    s+=`<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="${dash}" stroke-linejoin="round"/>`;
    ACC.time.forEach((c,i)=>{s+=`<circle cx="${X(i)}" cy="${Y(c[k])}" r="4.5" fill="${col}" stroke="var(--surface)" stroke-width="2"/>`});
    const c=ACC.time[n-1];
    s+=`<text x="${X(n-1)+12}" y="${Y(c[k])+4}" font-size="12" fill="var(--ink-2)">${lab} ${f3(c[k])}</text>`;
  });
  ACC.time.forEach((c,i)=>{
    s+=`<rect x="${X(i)-22}" y="${T}" width="44" height="${H-T-B}" fill="transparent" data-tip="<b>${TIME_LAB[i]}</b><br>Model: <b>${f3(c.m)}</b><br>Pregame only: ${f3(c.s)}<br>${fmt(c.n)} moments"/>`;
  });
  s+=`<text x="12" y="${(T+H-B)/2}" text-anchor="middle" font-size="12" fill="var(--ink-2)" transform="rotate(-90 12 ${(T+H-B)/2})">Brier score</text></svg>`;
  const box=el('timeChart');
  box.innerHTML=`<div class="lg"><span><i style="border-color:var(--sx-model)"></i>model</span>`
    +`<span><i class="d" style="border-color:var(--sx-base)"></i>pregame line alone</span></div>`+s;
  bindTips(box);
}
/* the data panel is built once: its links are not recreated every frame */
function buildData(){
  el('data').innerHTML=`<div class="st"><i></i><span id="dSt"></span></div><div class="dcnt" id="dTxt"></div>
       <span class="lastw" id="dLast" hidden></span>
       <small><a href="#" class="linkbtn" id="toModel">Feed checks →</a></small>`;
  el('toModel').onclick=e=>{e.preventDefault();view('model')};
}
const evTime=it=>perShort(it.t!==undefined?it.t:it.e[0]);
const ms=x=>{x=Math.max(0,Math.round(x));return Math.floor(x/60)+':'+String(x%60).padStart(2,'0')};
function perShort(t){if(t<=2880){const q=Math.min(4,Math.floor(t/720)+1);return 'Q'+q+' '+ms(720-(t-(q-1)*720))}
  const o=Math.min(Math.floor((t-2880)/300)+1,Math.ceil((t-2880)/300)||1);return 'OT'+o+' '+ms(300-((t-2880)-(o-1)*300))}
function updateData(){
  const fs=feedState(sel),L=fs.k?fs.L[fs.k-1]:null,g=G[sel];
  el('data').className='datapanel'+(fs.s==='warn'?' warn':fs.s==='bad'?' bad':'');
  el('dSt').textContent=FS_TXT[fs.s];
  const c=(v,k)=>`<span><b>${L?fmt(v):0}</b>${k}</span>`;
  el('dTxt').innerHTML=c(L&&L.acc,'accepted')+c(L&&L.rej,'skipped')+c(L&&L.miss,'missing');
  const last=fs.items[fs.items.length-1];
  el('dLast').hidden=!(last&&fs.s!=='ok'); if(last)el('dLast').textContent=last.m;
  /* Model view */
  const sb=el('fsSt'); sb.className='fs-st'+(fs.s==='warn'?' warn':fs.s==='bad'?' bad':''); sb.querySelector('span').textContent=FS_TXT[fs.s];
  el('fsGame').textContent=`${g.away} @ ${g.home}${g.syn?' · generated':''} · ${hhmm(T)}`
    +(feedMode==='delay'?` · feed stops at ${perShort(g.feed.stall?g.feed.stall[0]:0)}`:'');
  el('feedModes').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===feedMode));
  el('fsAcc').textContent=L?fmt(L.acc):0; el('fsRej').textContent=L?fmt(L.rej):0;
  el('fsMiss').textContent=L?fmt(L.miss):0; el('fsWarn').textContent=L?fmt(L.warn):0;
  el('fsAge').textContent=fs.s==='pre'?'–':fs.age===0?'game over':f0(fs.age)+' s ago';
  const ul=el('fsWarns'), its=fs.items.slice(-6).reverse();
  ul.innerHTML=its.length?its.map(x=>`<li><span class="t">${evTime(x)}</span><span>${x.m}</span></li>`).join('')
    :'<li><span class="t"></span><span>No warnings</span></li>';
}

/* numbers and notes of the Model view */
const f4=x=>x.toFixed(4);
const sg4=x=>(x<0?'−':'+')+Math.abs(x).toFixed(4);
function drawAccText(){
  const o=ACC.overall,t=ACC.time,S=ACC.season;
  el('tBrier').textContent=f4(o.m); el('tLogloss').textContent=f4(o.ll); el('tN').textContent=fmt(o.n);
  tip('timeInfo',`Brier score (0 is best) by the part of the game where it was measured, against a forecast that knows only the pregame line. In the first quarter the model (${f3(t[0].m)}) is close to the pregame line (${f3(t[0].s)}); as score and time build up the error falls, `
    +`to ${f3(t[4].m)} in the last 5 minutes. Overtime is shown separately (${fmt(t[5].n)} moments). Source: results/v2/model_report.txt (model), results/baseline_report.txt (pregame line); test seasons 2022-23 to 2025-26.`);
  const [md,mlo,mhi]=o.diff;
  tip('modelInfo',`All numbers come from games the model never saw: it was built on seasons up to 2021-22 and measured on 2022-23 to 2025-26. Every probability on screen comes from the score-distribution model; the tiles are its numbers. For comparison, the logistic model: `
    +`Brier ${f4(o.logit.m)}, log loss ${f4(o.logit.ll)}. Brier difference between the two models ${sg4(md)}, 95% interval [${sg4(mlo)}, ${sg4(mhi)}]; `
    +(mlo<0&&mhi>0?'the interval contains zero, so the two models cannot be told apart with this data.':'the interval does not contain zero.'));
  el('seasonRows').innerHTML=S.rows.map(r=>`<tr><td>${SEASON_LAB[r.key]}</td><td>${fmt(r.n)}</td><td>${fmt(r.snaps)}</td>`
    +`<td>${f4(r.brier)}</td><td>${f4(r.lo)} – ${f4(r.hi)}</td><td>${f4(r.ll)}</td></tr>`).join('');
  const [d,lo,hi]=S.diff, pin=S.rows.find(r=>r.key==='playin');
  tip('seasonInfo',`Logistic model, which was trained on all game types together (no separate setting for playoff or play-in). Brier difference between playoff and regular season ${sg4(d)}, 95% interval [${sg4(lo)}, ${sg4(hi)}]. `
    +(lo<0&&hi>0?'The interval contains zero, so the difference cannot be told apart with this data. ':'The interval does not contain zero. ')
    +`The play-in row rests on ${fmt(pin.n)} games; for information only. `
    +`In this table Brier is averaged first within each game, then across games; the logistic model's average over all test moments is ${f4(o.logit.m)}.`);
}

/* ---------- model health: the test seasons month by month ----------
   ACC.health is written by build_page.py from results/v2/model_health.json (src/v2/model_health.py). */
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function drawHealth(){
  const Hh=ACC.health, M=Hh.months, W=980,H=240,L=54,R=14,T=14,B=44;
  const xs=[]; let x=0, prev=null;
  M.forEach(m=>{if(prev!==null&&m.season!==prev)x+=1.2; xs.push(x); x+=1; prev=m.season});
  const span=xs[xs.length-1]||1, X=i=>L+(W-L-R)*xs[i]/span;
  const vals=M.map(m=>m.brier).concat([Hh.overall.brier]);
  const lo=Math.floor((Math.min(...vals)-0.005)*50)/50, hi=Math.ceil((Math.max(...vals)+0.005)*50)/50;
  const Y=v=>T+(H-T-B)*(hi-v)/(hi-lo);
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Model error by month in the test seasons">`;
  for(let v=lo;v<=hi+1e-9;v+=0.02)s+=`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/>`
    +`<text x="${L-8}" y="${Y(v)+4}" text-anchor="end" font-size="12" fill="var(--muted)">${v.toFixed(2)}</text>`;
  s+=`<line x1="${L}" x2="${W-R}" y1="${Y(Hh.overall.brier)}" y2="${Y(Hh.overall.brier)}" stroke="var(--ink-2)" stroke-dasharray="5 5"/>`
    +`<text x="${W-R}" y="${Y(Hh.overall.brier)-6}" text-anchor="end" font-size="12" fill="var(--ink-2)">all ${f3(Hh.overall.brier)}</text>`;
  Hh.seasons.forEach(se=>{
    const ix=M.map((m,i)=>m.season===se.season?i:-1).filter(i=>i>=0); if(!ix.length)return;
    s+=`<polyline points="${ix.map(i=>X(i).toFixed(1)+','+Y(M[i].brier).toFixed(1)).join(' ')}" fill="none" stroke="var(--sx-model)" stroke-width="2" stroke-linejoin="round"/>`
      +`<text x="${((X(ix[0])+X(ix[ix.length-1]))/2).toFixed(1)}" y="${H-6}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink-2)">${se.season}</text>`;
  });
  M.forEach((m,i)=>{const [yy,mm]=m.month.split('-'), lab=MON[+mm-1];
    s+=`<circle cx="${X(i).toFixed(1)}" cy="${Y(m.brier).toFixed(1)}" r="4" fill="var(--sx-model)" stroke="var(--surface)" stroke-width="2"/>`
      +`<text x="${X(i).toFixed(1)}" y="${H-B+16}" text-anchor="middle" font-size="11" fill="var(--muted)">${lab[0]}</text>`
      +`<rect x="${(X(i)-12).toFixed(1)}" y="${T}" width="24" height="${H-T-B}" fill="transparent" data-tip="<b>${lab} ${yy}</b><br>Brier ${f3(m.brier)}<br>${fmt(m.games)} games"/>`});
  const box=el('healthChart'); box.innerHTML=s+'</svg>'; bindTips(box);
  el('healthSeasons').innerHTML=Hh.seasons.map(se=>`<div class="hs"><small>${se.season}</small><div class="v">${f3(se.brier)}</div>`
    +`<span>gap ${(se.ece*100).toFixed(1)}% · ${fmt(se.games)} games</span></div>`).join('');
  tip('healthInfo','Is the model still as good in every test month? Each dot is the Brier score (0 is best) of one month of the four test seasons; months with fewer than 20 games are left out. The dashed line is the average over all test moments. '
    +'Months differ also because of which games were played (close games are harder to call), not only because of the model. Gap: the average distance between the forecast and the observed share of wins in the calibration groups (0% is perfect). '
    +'Recomputed from the saved model parameters (src/v2/model_health.py), on the same snapshots as the other numbers on this page.');
}
