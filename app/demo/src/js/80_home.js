/* ---------- home advantage ----------
   The model takes the margin from the betting line: expected margin = a + b·line. The line already includes home
   advantage; the model has no separate advantage input. The split is an estimate: advantage = the league-wide home
   margin learned while the team strength ratings are updated (H, pregame value). Season averages come from games played before DAY.date. */
const sg1=x=>(x>0?'+':x<0?'−':'')+Math.abs(x).toFixed(1);
const DATE_EN=(d=>['January','February','March','April','May','June','July','August','September','October','November','December'][d.getMonth()]+' '+d.getDate())(new Date(DAY.date+'T12:00:00'));
/* a margin with the name of the team it favours: "NY by 3.3 points" */
const side=(g,x)=>Math.abs(x)<0.05?'even':`${x>0?g.home:g.away} by ${Math.abs(x).toFixed(1)} points`;
function drawHome(g){
  if(el('homeSplit').dataset.g===String(g.id))return;
  el('homeSplit').dataset.g=g.id;
  const HM=DAY.home,b=HM.b[1],vp=b*g.H,cur=HM.seasons[HM.seasons.length-1];
  el('homeSplit').innerHTML=`
    <dt>League-wide home advantage (estimate)</dt><dd>${sg1(g.H)} points</dd>
    <dt>Margin the model expects</dt><dd>${side(g,g.mu)}</dd>
    <dt>— from home advantage</dt><dd>${side(g,vp)}</dd>
    <dt>— from the strength gap</dt><dd>${side(g,g.mu-vp)}</dd>`;
  el('homeTxt').textContent='The model does not use home advantage as a separate input: it takes the expected margin from the betting line, and the line already includes this advantage. '
    +'The split here is an estimate. The size of the advantage is the league-wide home margin learned while the team strength ratings are updated. '
    +`Because the model multiplies the line by ${b.toFixed(2)} (in past games the actual margin was a little smaller than the line), the home share comes out a little smaller than the advantage.`
    +(g.syn?' In the generated game, strengths and advantage are end-of-season values.':'');
  /* season chart: bar = actual average regulation margin, dot = average betting line */
  const S=HM.seasons,W=640,H=250,L=40,R=10,T0=12,B=34,PW=W-L-R,PH=H-T0-B,bw=PW/S.length;
  const mx=Math.ceil(Math.max(...S.map(x=>Math.max(x.margin,x.spread)))+0.5);
  const X=i=>L+bw*i+bw/2,Y=v=>T0+PH*(1-v/mx),w=Math.min(24,bw-8);
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Home advantage season by season">`;
  for(let k=0;k<=mx;k++)s+=`<line x1="${L}" x2="${W-R}" y1="${Y(k)}" y2="${Y(k)}" stroke="${k?'var(--grid)':'var(--axis)'}"/>`
    +`<text x="${L-8}" y="${Y(k)+4}" text-anchor="end" font-size="11" fill="var(--muted)">${k?'+'+k:0}</text>`;
  S.forEach((d,i)=>{const cx=X(i),y=Y(d.margin),hh=Y(0)-y,r=Math.min(4,w/2,hh);
    s+=`<path d="M${cx-w/2} ${Y(0)} V${y+r} Q${cx-w/2} ${y} ${cx-w/2+r} ${y} H${cx+w/2-r} Q${cx+w/2} ${y} ${cx+w/2} ${y+r} V${Y(0)} Z" fill="${d.partial?'var(--accent)':'var(--axis)'}"/>`
      +`<circle cx="${cx}" cy="${Y(d.spread)}" r="4.5" fill="var(--ink)" stroke="var(--surface)" stroke-width="2"/>`
      +`<text x="${cx}" y="${H-B+16}" text-anchor="middle" font-size="11" fill="${d.partial?'var(--ink)':'var(--muted)'}">${d.season.slice(2,4)}-${d.season.slice(5)}</text>`
      +`<rect x="${cx-bw/2}" y="${T0}" width="${bw}" height="${PH}" fill="transparent" data-tip="<b>${d.season}</b>${d.partial?' (up to '+DATE_EN+')':''}<br>${fmt(d.n)} regular-season games<br>Regulation margin: <b>${sg1(d.margin)}</b><br>Betting line: ${sg1(d.spread)}<br>Home team won: ${(d.home_win*100).toFixed(1)}%"/>`;
  });
  s+=`<text x="12" y="${T0+PH/2}" text-anchor="middle" font-size="12" fill="var(--ink-2)" transform="rotate(-90 12 ${T0+PH/2})">points, in favour of home</text></svg>`;
  const box=el('homeChart');
  box.innerHTML=`<div class="lg"><span><i style="border-top:10px solid var(--axis);width:10px;vertical-align:0"></i>actual average regulation margin</span>`
    +`<span><i style="border:0;width:9px;height:9px;border-radius:50%;background:var(--ink);vertical-align:0"></i>average betting line</span>`
    +`<span><i style="border-top:10px solid var(--accent);width:10px;vertical-align:0"></i>${cur.season}, up to ${DATE_EN}</span></div>`+s;
  bindTips(box);
  const po=HM.playoff;
  el('homePO').textContent=`In the ${cur.season} regular season up to ${DATE_EN} (${fmt(cur.n)} games): average line ${sg1(cur.spread)}, actual average regulation margin ${sg1(cur.margin)} points, home win rate ${(cur.home_win*100).toFixed(1)}%. `
    +`In playoff games from ${S[0].season} to ${S[S.length-2].season} (${fmt(po.n)} games): average margin ${sg1(po.margin)}, average line ${sg1(po.spread)}, home win rate ${(po.home_win*100).toFixed(1)}%. `
    +'The causes of the change between seasons cannot be separated with this data.';
}

