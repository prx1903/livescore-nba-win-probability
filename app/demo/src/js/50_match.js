/* ---------- stats view: one game ----------
   The centre column changes with the phase of the game: pregame (expectation), live (probability as the game goes)
   and final (prediction against the result). Cards carry the classes ph-pre / ph-live / ph-final of the phases in
   which they are shown; explanations sit behind the "i" buttons (data-tip), not on the screen. */
const phaseOf=st=>st.s==='pre'?'pre':st.s==='live'?'live':'final';
function showPhase(ph){
  el('mcol').querySelectorAll('[class*="ph-"]').forEach(c=>c.classList.toggle('hidden',!c.classList.contains('ph-'+ph)));
}
const tip=(id,txt)=>{const b=el(id);if(b&&b.dataset.tip!==txt)b.dataset.tip=txt};
/* the favourite before the game: [team, home?, probability in %] */
const pregameFav=g=>{const p=pct(g.pre);return p>=50?[g.home,true,p]:[g.away,false,100-p]};

/* ---------- header: status, teams, score and the phase's probability view ---------- */
function drawHero(g,st){
  const live=st.s==='live', pre=st.s==='pre', fin=st.s==='final';
  const fs=feedState(sel);
  el('st').innerHTML=(g.syn?'<span class="chip">generated game</span>':'')
    +(pre?`<span class="chip">Starts ${hhmm(g.tip)}</span>`
     :live?`<span class="chip live"><span class="dot" style="margin:0"></span>${perName(st.pe)} · ${mmss(st.rem)}</span>`
     :`<span class="chip">Final${st.pe>4?' · OT':''}</span>`)
    +(!live?'':fs.s==='bad'?'<span class="chip warn">data stale</span>':fs.s==='warn'?'<span class="chip warn">data warning</span>'
     :'<span class="chip ok">feed ok</span>');
  const sA=pre?'':`<span class="pts">${st.a}</span>`, sH=pre?'':`<span class="pts">${st.h}</span>`;
  el('sc').innerHTML=`
    <div class="team"><div class="badge" style="background:var(--away);color:var(--away-ink)">${g.away}</div>
      <div class="nm"><div class="ab">${NAME[g.away]||g.away}</div><div class="sub">away</div></div>${sA}</div>
    <div class="dash">${pre?'vs':'–'}</div>
    <div class="team h"><div class="badge" style="background:var(--home);color:var(--home-ink)">${g.home}</div>
      <div class="nm"><div class="ab">${NAME[g.home]||g.home}</div><div class="sub">home</div></div>${sH}</div>`;
  const ph=pct(st.p);
  el('wpTop').innerHTML=pre?donutSvg(g)
    :live?`<div class="tug"><div class="lab"><span><span class="num">${pcsA(st.p,false)}</span>${g.away}</span>`
      +`<span class="mid">Win probability</span><span>${g.home}<span class="num" style="margin:0 0 0 6px">${pcs(st.p,false)}</span></span></div>`
      +`<div class="bar"><i class="aa" style="width:${100-ph}%"></i><i class="hh" style="width:${ph}%"></i></div></div>`
    :resultBadge(g,st);
}
/* pregame: a ring with the favourite's share */
function donutSvg(g){
  const [team,home,p]=pregameFav(g), C=2*Math.PI*62, homeShare=g.pre;
  return `<div class="donut"><svg viewBox="0 0 160 160" width="170" role="img" aria-label="${team} ${p}% to win before the game">`
    +`<circle cx="80" cy="80" r="62" fill="none" stroke="var(--away)" stroke-width="18"/>`
    +`<circle cx="80" cy="80" r="62" fill="none" stroke="var(--home)" stroke-width="18" stroke-dasharray="${(C*homeShare).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 80 80)"/>`
    +`<text x="80" y="82" text-anchor="middle" font-family="var(--f-num)" font-weight="700" font-size="38" fill="var(--ink)">${p}%</text>`
    +`<text x="80" y="104" text-anchor="middle" font-size="12" font-weight="600" fill="var(--muted)">${team} to win</text></svg>`
    +`<div class="dlab"><span><i class="a"></i>${g.away} ${100-pct(g.pre)}%</span><span><i class="h"></i>${g.home} ${pct(g.pre)}%</span></div></div>`;
}
/* final: was the pregame favourite right? */
function resultBadge(g,st){
  const homeWon=st.h>st.a, w=homeWon?g.home:g.away, pw=homeWon?pct(g.pre):100-pct(g.pre);
  return pw>=50?`<div class="result ok">✓ Pregame favourite won · ${w} ${pw}%</div>`
    :`<div class="result upset">Upset · ${w} won from ${pw}% before the game</div>`;
}

/* ---------- win probability through the game ---------- */
function drawCurve(g,st){
  const W=1000,H=210,PL=74,PR=10,PT=14,PB=22;
  const n=st.k, step=Math.max(1,Math.ceil(n/170)), cur=[[0,g.pre]];
  for(let i=0;i<n;i+=step)cur.push(g.ev[i]);
  if(n&&cur[cur.length-1]!==g.ev[n-1])cur.push(g.ev[n-1]);
  if(st.s==='final')cur.push([g.ev[g.ev.length-1][0],st.p]);
  const tot=g.ev[g.ev.length-1][0], maxT=Math.max(2880,tot);
  const X=t=>PL+(W-PL-PR)*t/maxT, Y=p=>PT+(H-PT-PB)*(1-p);
  let s=`<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Win probability through the game">`;
  [0,.25,.5,.75,1].forEach(p=>{
    s+=`<line x1="${PL}" x2="${W-PR}" y1="${Y(p)}" y2="${Y(p)}" stroke="var(--grid)" stroke-width="1" vector-effect="non-scaling-stroke"/>`
      +`<text x="${PL-8}" y="${Y(p)+4}" text-anchor="end" font-size="13" fill="var(--muted)">${p===.5?'50%':(p>.5?g.home:g.away)+' '+pct(Math.max(p,1-p))+'%'}</text>`;
  });
  const nper=maxT>2880?4+Math.ceil((maxT-2880)/300):4;
  let t0=0;
  for(let p=1;p<=nper;p++){
    const t1=Math.min(p<=4?p*720:2880+(p-4)*300,maxT);
    if(p>1)s+=`<line x1="${X(t0)}" x2="${X(t0)}" y1="${PT}" y2="${H-PB}" stroke="var(--axis)" stroke-width="1" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>`;
    s+=`<text x="${X((t0+t1)/2)}" y="${H-PB+16}" text-anchor="middle" font-size="12" fill="var(--muted)">${perName(p)}</text>`;
    t0=t1;
  }
  s+=`<line x1="${PL}" x2="${W-PR}" y1="${Y(.5)}" y2="${Y(.5)}" stroke="var(--axis)" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
  const pts=cur.map(c=>`${X(c[0]).toFixed(1)},${Y(c[1]).toFixed(1)}`).join(' ');
  const last=cur[cur.length-1], poly=`<polygon points="${X(0)},${Y(.5)} ${pts} ${X(last[0])},${Y(.5)}"`;
  s+=`<defs><clipPath id="cUp"><rect x="${PL}" y="${PT}" width="${W-PL-PR}" height="${Y(.5)-PT}"/></clipPath>`
    +`<clipPath id="cDn"><rect x="${PL}" y="${Y(.5)}" width="${W-PL-PR}" height="${H-PB-Y(.5)}"/></clipPath></defs>`
    +poly+` fill="var(--home-wash)" clip-path="url(#cUp)"/>`+poly+` fill="var(--away-wash)" clip-path="url(#cDn)"/>`
    +`<polyline points="${pts}" fill="none" stroke="var(--ink-2)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`
    +`<circle cx="${X(0)}" cy="${Y(g.pre)}" r="4" fill="var(--ink)"/>`;
  if(st.s==='live')
    /* the game clock also runs between events, so the cursor keeps moving right */
    s+=`<line x1="${X(st.el)}" x2="${X(st.el)}" y1="${PT}" y2="${H-PB}" stroke="var(--accent)" stroke-width="1" stroke-dasharray="2 3" vector-effect="non-scaling-stroke" opacity=".6"/>`
      +`<circle cx="${X(last[0])}" cy="${Y(last[1])}" r="5" fill="var(--accent)" stroke="var(--surface)" stroke-width="2"/>`;
  el('curveWrap').innerHTML=s+'</svg>';
}

/* ---------- score by period ---------- */
function periodScores(g,k){
  const per=[]; let prevH=0,prevA=0,lastH=0,lastA=0,cp=0;
  for(let i=0;i<k;i++){const e=g.ev[i];
    if(e[4]!==cp){ if(cp)per.push([cp,lastH-prevH,lastA-prevA]); prevH=lastH; prevA=lastA; cp=e[4]; }
    lastH=e[2]; lastA=e[3];}
  if(cp)per.push([cp,lastH-prevH,lastA-prevA]);
  return per;
}
function drawScoreTable(g,st){
  if(st.s==='pre'){el('per').textContent='';return}
  const per=periodScores(g,st.k), n=Math.max(4,per.length), live=st.s==='live';
  const cell=(x,other,now)=>`<div class="${x>other?'w':x<other?'lo':''}${now?' now':''}">${x}</div>`;
  let h=`<div class="qt" style="--np:${n}"><div></div>`;
  for(let p=1;p<=n;p++)h+=`<div class="hd${live&&p===st.pe?' now':''}">${perName(p)}</div>`;
  h+='<div class="hd">T</div>';
  [[g.away,'a',2,1],[g.home,'h',1,2]].forEach(([t,c,me,ot])=>{
    h+=`<div class="tn"><i class="${c}"></i>${t}</div>`;
    for(let p=1;p<=n;p++){const r=per.find(x=>x[0]===p);
      h+=r?cell(r[me],r[ot],live&&p===st.pe):'<div class="lo">–</div>'}
    h+=`<div class="tot">${c==='a'?st.a:st.h}</div>`;
  });
  el('per').innerHTML=h+'</div>';
}

/* ---------- lower parts and right column ---------- */
function drawRest(g,st){
  drawScoreTable(g,st);
  const last=[];
  for(let i=st.k-1;i>=0&&last.length<6;i--)last.push(g.ev[i]);
  el('feed').innerHTML=last.length?last.map(e=>
    `<li><span class="t">${perName(e[4])} ${e[5]}</span><span>${evtr(e[6])}</span><span class="sc">${e[3]}–${e[2]}</span></li>`).join('')
    :'<li><span class="t">—</span><span>Not started</span><span></span></li>';
  drawCourt(g,st); drawGameStats(g,st);
}
