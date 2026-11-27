/* ---------- test games ----------
   Three generated games are drawn at random from TESTPOOL (app/demo/build_test_pool.py) every time the page opens and
   start at fixed times; a team plays in at most one test game. Like the generated game of the day file they carry 'syn':
   they are never used to measure accuracy and count neither in the standings nor in the day's prediction record. */
const TEST_TIPS=[8100,9900,11700];
function pickTests(pool,taken,rnd){
  const used=new Set(taken), left=pool.slice(), out=[];
  while(out.length<TEST_TIPS.length&&left.length){
    const g=left.splice(Math.floor(rnd()*left.length),1)[0];
    if(used.has(g.home)||used.has(g.away))continue;
    used.add(g.home); used.add(g.away); out.push(Object.assign({},g,{tip:TEST_TIPS[out.length]}));
  }
  return out;
}
DAY.types.push(...TESTPOOL.types);
DAY.games.push(...pickTests(TESTPOOL.games,DAY.games.filter(g=>g.syn).flatMap(g=>[g.home,g.away]),Math.random));
