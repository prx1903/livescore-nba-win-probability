/* ---------- games: side column ----------
   Game of the moment, tonight's prediction record and the standings. Only real games count; test games ('syn') never do.
   Each block is redrawn only when what it shows has changed. */
const SIDE={gom:'',rec:'',stand:''};
let standConf='East';                                   /* conference shown in the standings */
/* records before tonight (STAND, from games.csv) with tonight's finished real games added: [wins, losses, streak] */
function dayRecords(){
  const rec={};
  Object.keys(STAND.rec).forEach(t=>{rec[t]=STAND.rec[t].slice()});
  G.forEach((g,i)=>{
    const st=ST[i]; if(g.syn||st.s!=='final')return;
    const hw=st.h>st.a;
    [[g.home,hw],[g.away,!hw]].forEach(([t,w])=>{const x=rec[t];x[w?0:1]++;x[2]=w?Math.max(x[2],0)+1:Math.min(x[2],0)-1});
  });
  return rec;
}
/* one conference, sorted by win percentage, then wins (simplified tiebreakers); gb: games behind the leader */
function confRows(rec,teams){
  const pc=t=>rec[t][0]/Math.max(1,rec[t][0]+rec[t][1]);
  const rows=teams.slice().sort((a,b)=>pc(b)-pc(a)||rec[b][0]-rec[a][0]||(a<b?-1:1)), top=rec[rows[0]];
  return rows.map(t=>({t,w:rec[t][0],l:rec[t][1],pct:pc(t),gb:((top[0]-rec[t][0])+(rec[t][1]-top[1]))/2,stk:rec[t][2]}));
}
const pctTxt=p=>p>=1?'1.000':p.toFixed(3).slice(1);
const gbTxt=x=>x<=0?'–':String(x);
const stkTxt=s=>s>0?'W'+s:s<0?'L'+(-s):'–';
/* tonight's status of a team: live, played (W or L) or a game still to come */
function tonight(){
  const m={};
  G.forEach((g,i)=>{if(g.syn)return; const st=ST[i];
    [[g.home,st.h>st.a],[g.away,st.a>st.h]].forEach(([t,w])=>{m[t]=st.s==='live'?'live':st.s==='final'?(w?'W':'L'):'pre'})});
  return m;
}
function drawStandings(){
  const rec=dayRecords(), tn=tonight(), sig=standConf+JSON.stringify(tn);
  if(sig===SIDE.stand)return; SIDE.stand=sig;
  el('standConf').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===standConf));
  el('stand').innerHTML=[standConf].map(c=>{
    const rows=confRows(rec,STAND.conf[c]).map((r,k)=>{
      const s=tn[r.t], mark=s==='live'?'<i class="sdot"></i>':s==='W'||s==='L'?`<b class="sres ${s==='W'?'w':'l'}">${s}</b>`:'';
      return `<tr class="${s?'tn':''}${k===6||k===10?' cut':''}"><td class="rk">${k+1}</td><td class="tm">${r.t}${mark}</td>`
        +`<td>${r.w}</td><td>${r.l}</td><td>${pctTxt(r.pct)}</td><td>${gbTxt(r.gb)}</td><td>${stkTxt(r.stk)}</td></tr>`}).join('');
    return `<table class="stand"><thead><tr><th></th><th class="tm">${c}</th><th>W</th><th>L</th><th>PCT</th><th>GB</th><th>STRK</th></tr></thead>`
      +`<tbody>${rows}</tbody></table>`;
  }).join('');
}
/* tonight's finished real games against the pregame favourite, and the Brier score of the in-game probabilities */
function drawRecord(){
  const fin=G.map((g,i)=>i).filter(i=>!G[i].syn&&ST[i].s==='final'), sig=fin.join(',');
  if(sig===SIDE.rec)return; SIDE.rec=sig;
  if(!fin.length){el('rec').innerHTML='<p class="rec-none">No finished games yet.</p>';return}
  let won=0,m=0,n=0; const ups=[];
  const dots=fin.map(i=>{const g=G[i],st=ST[i],fav=g.pre>=0.5,ok=(st.h>st.a)===fav;
    if(ok)won++; else ups.push(`<span class="up">${fav?g.away:g.home} <b>${fav?pcsA(g.pre,false):pcs(g.pre,false)}</b></span>`);
    const b=gameBrier(ORIG[i]); m+=b.m; n+=b.n;
    return `<i class="${ok?'ok':'up'}" title="${g.away} @ ${g.home}: ${ok?'favourite won':'upset'}"></i>`}).join('');
  const br=m/n, W=v=>Math.min(100,v/0.25*100).toFixed(1);
  el('rec').innerHTML=`<div class="rec-top"><span class="num rec-big">${won}/${fin.length}</span><span class="rec-lab">favourites won</span></div>`
    +`<div class="rec-dots" aria-hidden="true">${dots}</div>`
    +(ups.length?`<div class="rec-ups"><small>Upsets · winner's pregame chance</small>${ups.join('')}</div>`:'')
    +`<div class="rec-br"><div><span>Brier · model</span><i style="width:${W(br)}%"></i><b class="num">${f3(br)}</b></div>`
    +`<div><span>Coin flip</span><i class="cf" style="width:100%"></i><b class="num">0.250</b></div></div>`
    +`<a href="#" class="linkbtn" id="toModel2">Full test: 4 seasons →</a>`;
  el('toModel2').onclick=e=>{e.preventDefault();view('model')};
}
/* the live real game closest to 50%; before any tip-off the next game; nothing when all real games are over */
function drawGom(){
  const real=G.map((g,i)=>i).filter(i=>!G[i].syn);
  const live=real.filter(i=>ST[i].s==='live').sort((a,b)=>Math.abs(ST[a].p-.5)-Math.abs(ST[b].p-.5));
  const next=real.filter(i=>ST[i].s==='pre').sort((a,b)=>G[a].tip-G[b].tip);
  const i=live.length?live[0]:next.length?next[0]:-1, card=el('gomCard');
  card.hidden=i<0; if(i<0){SIDE.gom='';return}
  const g=G[i],st=ST[i],pre=st.s==='pre',ph=pct(st.p);
  const sig=[i,st.s,st.h,st.a,st.pe,Math.floor(st.rem),ph,isDark()].join('|');
  if(sig===SIDE.gom)return; SIDE.gom=sig;
  el('gomTitle').textContent=pre?'Next tip-off':'Game of the moment';
  const b=el('gom'); b.dataset.i=i; setTeamVars(b,g);
  b.innerHTML=`<div class="gst">${pre?hhmm(g.tip):`<span class="dot"></span>${perName(st.pe)} ${mmss(st.rem)}`}</div>`
    +`<div class="gtm"><span>${g.away}</span><b class="num">${pre?'':st.a}</b></div>`
    +`<div class="gtm"><span>${g.home}</span><b class="num">${pre?'':st.h}</b></div>`
    +`<div class="gbar"><i class="a" style="width:${100-ph}%"></i><i class="h"></i></div>`
    +`<div class="gpc"><span>${pcsA(st.p,false)}</span><span>${pcs(st.p,false)}</span></div>`;
}
function drawSide(){drawGom();drawRecord();drawStandings()}
el('standConf').onclick=e=>{const b=e.target.closest('button');if(!b)return;standConf=b.dataset.c;drawStandings()};
el('gom').onclick=()=>{const i=+el('gom').dataset.i;if(i>=0){sel=i;markSel();view('stats')}};
