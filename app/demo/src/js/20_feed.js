/* ---------- data feed checks ----------
   Same rules and same warning texts as src/feed_checks.py. Every game's events pass the checks;
   the feed test (missing events / delay) applies to the game selected on the game screen, which is then drawn only from the events that arrive.
   "Last data": how long ago the last event arrived, by the day clock; at 1x speed these are real seconds. */
const FEED={MAX_GAP:120,STALE:30,DELAY:40,DROP:0.3};
const isMiss=x=>x===null||x===undefined||(typeof x==='number'&&isNaN(x));
function f0(x){const r=Math.round(x),v=(Math.abs(x%1)===0.5&&r%2!==0)?r-1:r;return (v===0&&(x<0||Object.is(x,-0)))?'-0':String(v)}   // like Python '.0f'
function feedNew(){return {home:0,away:0,period:1,elapsed:0,nAcc:0,nRej:0,nWarn:0,lastSeq:null}}
function feedCheck(S,home,away,period,elapsed,secsLeft,seq){
  if([home,away,period,elapsed,secsLeft].some(isMiss)){S.nRej++;return {ok:false,w:['Event has a missing field; skipped.']}}
  home=Math.trunc(home);away=Math.trunc(away);period=Math.trunc(period);elapsed=+elapsed;
  const w=[];
  if(!isMiss(seq)){seq=Math.trunc(seq);
    if(S.lastSeq!==null&&seq<=S.lastSeq){S.nRej++;return {ok:false,w:['Event repeated or out of order (sequence '+S.lastSeq+' -> '+seq+'); skipped.']}}
    if(S.lastSeq!==null&&seq>S.lastSeq+1)w.push((seq-S.lastSeq-1)+' event(s) missing (sequence '+S.lastSeq+' -> '+seq+'); score and clock taken from the latest event.')}
  if(S.nAcc&&elapsed<S.elapsed-0.5){S.nRej++;return {ok:false,w:['Game clock went back ('+f0(S.elapsed)+' -> '+f0(elapsed)+' s); event skipped.']}}
  if(home<S.home||away<S.away){w.push('Score went down ('+S.away+'-'+S.home+' -> '+away+'-'+home+'); previous score kept.');home=Math.max(home,S.home);away=Math.max(away,S.away)}
  if(period>S.period+1)w.push('Period jumped '+S.period+' -> '+period+'; events may be missing in between.');
  if(S.nAcc&&elapsed-S.elapsed>FEED.MAX_GAP)w.push('No events for '+f0(elapsed-S.elapsed)+' s of game time; data may be incomplete.');
  S.home=home;S.away=away;S.period=period;S.elapsed=elapsed;S.nAcc++;
  if(!isMiss(seq))S.lastSeq=seq;S.nWarn+=w.length;
  return {ok:true,w,home,away}
}
function prng(seed){let a=seed|0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
/* Runs a game through the feed checks. mode: normal | drop (~30% of events do not arrive; the last event always does)
   | delay (the feed stops for 40 s in the middle of the game; the events of that gap arrive together when it resumes).
   Returns the game built only from accepted events (shots re-indexed) and a log entry per event. */
function feedGame(g,mode){
  const S=feedNew(),rnd=prng(7),ev=[],log=[],map=new Map(),n=g.ev.length,mid=g.ev[n>>1][0];let pend=[];
  g.ev.forEach((e,i)=>{
    if(mode==='drop'&&i<n-1&&rnd()<FEED.DROP)return;
    const r=feedCheck(S,e[2],e[3],e[4],e[0],0,i+1);
    if(!r.ok){pend.push(...r.w);return}
    let t=e[0]; if(mode==='delay'&&t>mid&&t<mid+FEED.DELAY)t=mid+FEED.DELAY;
    map.set(i,ev.length); ev.push([t,e[1],r.home,r.away,e[4],e[5],e[6],e[7],e[8]]);
    log.push({w:pend.concat(r.w),acc:S.nAcc,rej:S.nRej,warn:S.nWarn,miss:S.lastSeq-S.nAcc-S.nRej}); pend=[];
  });
  const out={};
  for(const k in g)if(k[0]!=='_')out[k]=g[k];                   /* caches (_kf, _br ...) are not copied */
  out.ev=ev; out.sh=(g.sh||[]).filter(p=>map.has(p[0])).map(p=>[map.get(p[0])].concat(p.slice(1)));
  out.feed={mode,log,stall:mode==='delay'?[mid,mid+FEED.DELAY]:null};
  return out;
}
const ORIG=G.slice();
ORIG.forEach(g=>{g.feed=feedGame(g,'normal').feed});
let feedMode='normal', FT={i:-1,mode:'normal'};
/* the test applies only to the selected game: when the selection or the test changes, the original game is put back */
function syncFeed(){
  if(FT.i===sel&&FT.mode===feedMode)return;
  if(FT.i>=0)G[FT.i]=ORIG[FT.i];
  FT={i:sel,mode:feedMode};
  if(feedMode!=='normal')G[sel]=feedGame(ORIG[sel],feedMode);
  ST[sel]=stateOf(G[sel]);
}
/* current feed state of a game: ok | warn (a warning in the last 120 game seconds) | bad (stale data) */
function feedState(i){
  const g=G[i],st=ST[i],L=g.feed.log;
  if(st.s==='pre')return {s:'pre',k:0,L,items:[],age:null};
  const k=st.k,e0=Math.min(T-g.tip,g.ev[g.ev.length-1][0]);
  const age=st.s==='live'?e0-g.ev[k-1][0]:0, stale=st.s==='live'&&age>FEED.STALE;
  const items=[];let lastW=-1e9;
  for(let j=0;j<k;j++)if(L[j].w.length){lastW=g.ev[j][0];L[j].w.forEach(m=>items.push({e:g.ev[j],m}))}
  const sl=g.feed.stall;
  if(sl&&e0>=sl[1])items.push({e:g.ev[k-1],t:sl[1],m:'The data feed stopped for '+FEED.DELAY+' s and restarted; during that time the probability may have been out of date.'});
  if(stale)items.push({e:g.ev[k-1],t:e0,m:'No new data for '+f0(age)+' s: the probability shown may be out of date.'});
  return {s:stale?'bad':(e0-lastW<=FEED.MAX_GAP?'warn':'ok'),k,L,items,age};
}
const FS_TXT={ok:'Feed normal',warn:'Data warning',bad:'Data stale',pre:'Not started'};

