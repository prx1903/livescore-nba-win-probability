/* ---------- score difference, "why this probability", strength scale ----------
   All read the score-distribution model (ScoreModel): pregame state before the game, the state after the last event
   that arrived during the game (the same state as the probability at the top), and the pregame state again after the
   game, to set the prediction against the result. */
function modelState(g,st){
  const e=st.k?g.ev[st.k-1]:null;
  return ScoreModel.state(e?e[0]:0,e?e[4]:1,st.h,st.a,g.mu,g.mt,null,null);
}
const pregameState=g=>ScoreModel.state(0,1,0,0,g.mu,g.mt,null,null);
/* Probability that the margin (home - away) at the end of regulation, or of the overtime being played, falls in
   each range: away by 11+, 6-10, 1-5, tie, home by 1-5, 6-10, 11+. The seven values add up to 1. */
function distCells(sm){
  const z=x=>ScoreModel.Phi((x-sm.mu)/sm.sd), cut=[-10.5,-5.5,-sm.band,sm.band,5.5,10.5].map(z), e=[0,...cut,1];
  return e.slice(1).map((v,i)=>Math.max(0,v-e[i]));
}
/* range of an actual result, same order as distCells: a game that went to overtime was tied after regulation */
function actualCell(st){
  if(st.pe>4)return 3;
  const m=st.h-st.a;
  return m<=-11?0:m<=-6?1:m<0?2:m<=5?4:m<=10?5:6;
}
const RANGE=['11+','6–10','1–5','','1–5','6–10','11+'];
function distBars(g,c,hit,midLab){
  const mx=Math.max(...c,0.01);
  return `<div class="dbars" role="img" aria-label="Probability of each final score difference">`+c.map((p,i)=>{
    const side=i<3?'a':i>3?'h':'t', lab=i===3?midLab:(i<3?g.away:g.home)+' '+RANGE[i];
    return `<div class="${hit===undefined?'':hit===i?'hit':'dim'}"><b>${pcs(p,false)}</b>`
      +`<i class="${side}" style="height:${Math.max(2,Math.round(p/mx*110))}px"></i><small>${lab}</small></div>`}).join('')+'</div>';
}
const kpi=(k,v)=>`<div class="kpi"><small>${k}</small><div>${v}</div></div>`;
const lineText=g=>Math.abs(g.sp)<0.05?'Even':`${g.sp>0?g.home:g.away} −${Math.abs(g.sp).toFixed(1)}`;
function drawDist(g,st){
  const ph=phaseOf(st);
  if(ph==='final'){
    const sm=pregameState(g), hit=actualCell(st), homeWon=st.h>st.a, w=homeWon?g.home:g.away;
    let low=homeWon?g.pre:1-g.pre;
    ORIG[sel].ev.forEach(e=>{const p=homeWon?e[1]:1-e[1];if(p<low)low=p});
    el('distTitle').textContent='Predicted vs actual difference';
    tip('distInfo','Bars: the pregame forecast of the score difference after four quarters. Outlined: where the game really ended (a tie after four quarters means overtime). Brier: the error of the probabilities in this game (0 is best), model against the pregame probability alone. Lowest: the winner\'s lowest win probability during the game.');
    el('dist').innerHTML=distBars(g,distCells(sm),hit,'Tie → OT');
    const b=g.syn?null:gameBrier(ORIG[sel]);
    el('kpis').innerHTML=(b?kpi('Brier · model',f3(b.m/b.n))+kpi('Brier · pregame',f3(b.p0/b.n)):kpi('Accuracy','not measured')+kpi('Game','generated'))
      +kpi('Lowest '+w,pcr(pct(low),false));
    return;
  }
  const sm=ph==='pre'?pregameState(g):modelState(g,st), ot=sm.ot;
  el('distTitle').textContent='Final score difference';
  tip('distInfo',`How many points the game is likely to be decided by, after four quarters${ot?' (here: at the end of this overtime)':''}. The middle bar is a tie, which means overtime. All bars add up to 100%. Projected: expected final score, overtime included.`);
  el('dist').innerHTML=distBars(g,distCells(sm),undefined,ot?'Tie → OT again':'Tie → OT');
  const proj=`${Math.round(sm.exp_a)}–${Math.round(sm.exp_h)}`, [ft,,fp]=pregameFav(g);
  el('kpis').innerHTML=kpi('Projected',proj)+kpi('Overtime',ot?'In OT':pcs(sm.pot,false))
    +(ph==='pre'?kpi('Line',lineText(g)):kpi('Pregame',`${ft} ${fp}%`));
}
/* the parts of the expected margin as bars from the middle: right = home team, left = away team */
function drawWhy(g,st){
  if(st.s!=='live'){el('why').textContent='';return}
  const sm=modelState(g,st), P=sm.parts, rows=[['Score now',P.now]];
  if(sm.ot)rows.push(['Rest of overtime',P.line]);
  else{
    const hv=DAY.home.b[1]*g.H*sm.s;           /* home-advantage share of the pregame expectation, as in the home panel */
    rows.push(['Team strength',P.line-hv],['Home court',hv],['Lead shrink',P.shrink]);
  }
  rows.push(['Expected',sm.mu]);
  const mx=Math.max(10,...rows.map(r=>Math.abs(r[1]))), v=x=>Math.abs(x)<0.05?'even':`${x>0?g.home:g.away} +${Math.abs(x).toFixed(1)}`;
  el('why').innerHTML='<div class="why">'+rows.map(([k,x],i)=>{
    const w=(Math.abs(x)/mx*50).toFixed(1), last=i===rows.length-1;
    return `<div class="wr${last?' tot':''}"><span class="k">${k}</span><div class="wb">`
      +`<i class="${x>=0?'h':'a'}" style="${x>=0?'left:50%':'right:50%'};width:${w}%"></i></div><span class="v">${v(x)}</span></div>`}).join('')+'</div>';
  tip('whyInfo',`The expected point difference at the end of ${sm.ot?'this overtime':'regulation'}, in parts: the score now, what team strength and home court are worth over the time left, and the part of a lead that teams usually give back. The real difference typically misses the expected one by ${sm.sd.toFixed(1)} points; the further the expected difference is from zero compared with that, the closer the probability gets to 0% or 100%.`);
}
/* Strength scale: the pregame line on an axis from "away favoured by 20" to "home favoured by 20". */
function drawScale(g){
  const key=g.id+(isDark()?'d':'l'); if(el('scale').dataset.k===key)return; el('scale').dataset.k=key;
  const W=640,H=64,L=40,R=40,X=v=>L+(W-L-R)*(Math.max(-20,Math.min(20,v))+20)/40, y=26;
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Strength scale: the pregame line">`
    +`<line x1="${X(-20)}" x2="${X(0)}" y1="${y}" y2="${y}" stroke="var(--away)" stroke-width="6" stroke-linecap="round"/>`
    +`<line x1="${X(0)}" x2="${X(20)}" y1="${y}" y2="${y}" stroke="var(--home)" stroke-width="6" stroke-linecap="round"/>`;
  [-20,-10,0,10,20].forEach(v=>{s+=`<line x1="${X(v)}" x2="${X(v)}" y1="${y-8}" y2="${y+8}" stroke="var(--axis)"/>`
    +`<text x="${X(v)}" y="${y+24}" text-anchor="middle" font-size="12" fill="var(--muted)">${v===0?'even':(v<0?g.away:g.home)+' '+Math.abs(v)}</text>`});
  s+=`<circle cx="${X(g.sp)}" cy="${y}" r="8" fill="var(--ink)" stroke="var(--surface)" stroke-width="3"/></svg>`;
  el('scale').innerHTML=s;
  tip('scaleInfo',`The strength gap before the game, in points. The marker is at the betting line (${side(g,g.sp)}), which includes team strength and home court. The model expects ${side(g,g.mu)}.`);
}
