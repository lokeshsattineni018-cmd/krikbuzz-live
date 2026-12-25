// The only input to each score is the ordered delivery log, never a cached total.
export function overs(n) { return Math.floor(n / 6) + '.' + n % 6 }
export function rate(runs, balls, scale = 6) {
  return balls > 0 ? (runs * scale / balls).toFixed(2) : null
}
export function value(d) {
  return d.bat + Object.values(d.extras ?? {}).reduce((a,b)=>a+b, 0)
}
export function legal(d) { return !d.extras?.wide && !d.extras?.noBall }
export function ballLabel(d) {
  if (d.wicket) return 'W'
  const tag = {wide:'wd',noBall:'nb',bye:'b',legBye:'lb'}
  const key = Object.keys(d.extras || {}).find(k => d.extras[k])
  return String(value(d)) + (tag[key] || '')
}
export function tally(deliveries) {
  const bats = new Map(), bowl = new Map(), extras = {}, falls = [], groups = []
  let runs = 0, balls = 0
  for(const d of deliveries){
    const x = d.extras || {}
    const n = Math.floor(balls / 6)
    const over = groups[n] ??= {number:n+1, balls:0, runs:0, deliveries:[]}
    over.deliveries.push(d)
    over.runs += value(d)
    runs += value(d)
    if (legal(d)) { balls++; over.balls++ }
    for(const [key,num] of Object.entries(x)) extras[key]=(extras[key]||0)+num
    for(const name of [d.batter, d.nonStriker]){
      if(name && !bats.has(name)) bats.set(name,{name, r:0,b:0,fours:0,sixes:0})
    }
    const b = bats.get(d.batter)
    b.r+=d.bat
    if (!x.wide) b.b++
    if (d.bat === 4) b.fours++
    if (d.bat === 6) b.sixes++
    if(!bowl.has(d.bowler)) bowl.set(d.bowler,{name:d.bowler,balls:0,m:0,r:0,w:0,byOver:new Map()})
    const p = bowl.get(d.bowler)
    const split = p.byOver.get(n) || {legal:0,r:0}
    p.byOver.set(n,split)
    const charged = d.bat + (x.wide || 0) + (x.noBall || 0)
    p.r+=charged; split.r+=charged
    if (legal(d)){
      p.balls++
      if(++split.legal===6 && split.r===0) p.m++
    }
    if (d.wicket) {
      const {player,kind}=d.wicket
      if(bats.has(player)) bats.get(player).out = kind
      if(!['run out','retired out','obstructing the field','timed out'].includes(kind.toLowerCase())) p.w++
      falls.push({player, runs, wicket:falls.length+1, over:overs(balls), seq:d.seq})
    }
  }
  const batters = [...bats.values()].map(b=>({...b,sr:rate(b.r,b.b,100)}))
  const bowlers = [...bowl.values()].map(({byOver,...p})=>({...p,o:overs(p.balls),econ:rate(p.r,p.balls)}))
  return {runs,balls,overs:overs(balls),wickets:falls.length,falls,extras,
    extraRuns:Object.values(extras).reduce((a,b)=>a+b,0),
    crr:rate(runs,balls), batters,bowlers,groups, current:groups.at(-1), last:deliveries.at(-1)}
}
export function getMatch(match, since=match.deliveries.length) {
  const log=match.deliveries.slice(0,since)
  const scores=[1,2].map(n=>tally(log.filter(d=>d.innings===n)))
  const [first,second]=scores
  const [defending,batting]=match.teams
  const inChase=log.some(d=>d.innings===2)||first.balls>=match.overs*6||first.wickets>=10
  const active=inChase?second:first
  const info={scores,active,defending,batting,inChase,done:false}
  if(!inChase) return info
  const target=first.runs+1
  const need=Math.max(0,target-second.runs), left=Math.max(0,match.overs*6-second.balls)
  const done=!need||!left||second.wickets>=10
  const rrr=done?null:rate(need,left)
  const plural=(n,s)=>n+' '+s+(n===1?'':'s')
  const chase= !need ? batting.name+' won by '+plural(10-second.wickets,'wicket')
   : !done ? batting.name+' need '+plural(need,'run')+' from '+plural(left,'ball')
   : need===1 ? 'Match tied' : defending.name+' won by '+plural(need-1,'run')
  return {...info,done,target,need,left,rrr,chase}
}
export const buckets=['0–5','6–10','11+']
export const bucket=runs=>runs<=5?0:runs<=10?1:2
export function points(pick,over) {
  return !over||over.balls<6?null:[10,3,0][Math.abs(pick-bucket(over.runs))]
}
export function answer(q, state) {
  const a=state.active
  const what=q.toLowerCase().trim().replace(/[?.!]+$/,'')
  const team=(state.inChase?state.batting:state.defending)
  if (/^(who (is|was) (the )?top scorer|top scorer|who scored (the )?most( runs)?)$/.test(what)) {
    const top=Math.max(...a.batters.map(b=>b.r))
    const leaders=a.batters.filter(b=>b.r===top).map(b=>b.name)
    if(leaders.length) return leaders.join(' and ')+(leaders.length===1?' leads ':' lead ')+team.name+' with '+top+' runs.'
  }
  if(/^(how (many|much)( runs)? (in |from )?this over|this over|runs this over)$/.test(what)&&a.current)
    return 'Over '+a.current.number+' so far, '+a.current.runs+' runs off '+a.current.balls+' legal balls.'
  if(/^(what (is|was) (the )?)?(required run rate|rrr)$/.test(what)&&state.rrr)
    return state.chase+'. That’s '+state.rrr+' runs per over.'
  if(/^(last wicket|who got out last)$/.test(what)&&a.falls.length) {
    const w=a.falls.at(-1);return w.player+' was out at '+w.runs+'/'+w.wicket+' after '+w.over+' overs.'
  }
  return 'I can’t answer that from the recorded deliveries.'
}
