const G=DAY.games, TYPES=DAY.types;
/* full team names; event texts come from the source data (only a few are tidied up here) */
const NAME={ATL:'Atlanta Hawks',BKN:'Brooklyn Nets',BOS:'Boston Celtics',CHA:'Charlotte Hornets',CHI:'Chicago Bulls',
CLE:'Cleveland Cavaliers',DAL:'Dallas Mavericks',DEN:'Denver Nuggets',DET:'Detroit Pistons',GS:'Golden State Warriors',
HOU:'Houston Rockets',IND:'Indiana Pacers',LAC:'LA Clippers',LAL:'Los Angeles Lakers',MEM:'Memphis Grizzlies',
MIA:'Miami Heat',MIL:'Milwaukee Bucks',MIN:'Minnesota Timberwolves',NO:'New Orleans Pelicans',NY:'New York Knicks',
OKC:'Oklahoma City Thunder',ORL:'Orlando Magic',PHI:'Philadelphia 76ers',PHX:'Phoenix Suns',POR:'Portland Trail Blazers',
SA:'San Antonio Spurs',SAC:'Sacramento Kings',TOR:'Toronto Raptors',UTAH:'Utah Jazz',WSH:'Washington Wizards'};
const EVTR={'Bad Pass\nTurnover':'Bad Pass Turnover','Defensive 3-Seconds Technical':'Defensive 3 Seconds',
'Flagrant Foul Type 1':'Flagrant Foul 1'};
const evtr=i=>{const t=TYPES[i];if(EVTR[t])return EVTR[t];
  const f=/^Free throw (\d) of (\d)( \(and-one\))? (made|missed)$/.exec(t);
  return f?`Free throw (${f[2]==='1'&&f[3]?'and-one':f[1]+' of '+f[2]}) ${f[4]}`:t.replace(/\n/g,' ')};
const el=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('en-US');
const pct=p=>Math.round(p*100);
/* Probability as text. Before the end of a game nothing is certain: a value that rounds to 100 is written ">99%"
   and one that rounds to 0 "<1%"; only a finished game (fin) shows 100% and 0%. */
const pcr=(r,fin)=>fin?r+'%':r>=100?'>99%':r<=0?'<1%':r+'%';
const pcs=(p,fin)=>pcr(pct(p),fin);
/* the other team's share of a home probability p: 100 minus the rounded home value, so that the two add up to 100 */
const pcsA=(p,fin)=>pcr(100-pct(p),fin);
const pc1=x=>x>0&&x<0.0005?'<0.1%':(x*100).toFixed(1)+'%';
const hhmm=s=>String(Math.floor(s/3600)%24).padStart(2,'0')+':'+String(Math.floor(s/60)%60).padStart(2,'0');
/* game clock: under one minute it is shown to a tenth of a second */
const mmss=r=>r>=60?Math.floor(r/60)+':'+String(Math.floor(r%60)).padStart(2,'0'):Math.max(0,r).toFixed(1);
const perName=p=>p>4?(p===5?'OT':'OT'+(p-4)):'Q'+p;

