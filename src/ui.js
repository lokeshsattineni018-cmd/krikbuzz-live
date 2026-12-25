const $ = s=>document.querySelector(s)
const esc = v=>String(v).replace(/[&<>"']/g, x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const views={Live:'live',Scorecard:'score',Predict:'target',Ranks:'cup',Chat:'chat',Ask:'ask'}
const storeKey='krikbuzz.dusk.'+match.id
let cursor=match.start, state, view='Scorecard',selected=1, playing=null, startY
let persisted={picks:{},chat:[]}
try {const saved=JSON.parse(localStorage.getItem(storeKey));if(saved?.picks&&Array.isArray(saved.chat))persisted=saved}catch{}
const save=()=>{try{localStorage.setItem(storeKey,JSON.stringify(persisted))}catch{notify('Changes only saved for this session.')}}
let notice
function notify(text){
 clearTimeout(notice);$('#status').textContent=text
 notice=setTimeout(()=>$('#status').textContent='',2500)
}
const messages=[]
const sheet=$('#sheet'), content=$('#content'), composer=$('#composer')
for(const node of document.querySelectorAll('[data-i]'))node.innerHTML=icon(node.dataset.i)
$('nav').innerHTML=Object.entries(views).map(([v,k])=>`<button data-view="${v}">${icon(k)}${v}</button>`).join('')
function chip(d){
 if(!d)return '<span class="chip empty" aria-hidden="true"></span>'
 const cls=d.wicket?'wicket':d.extras?'extra':d.bat>=4?'hit':''
 return `<span class="chip ${cls}">${ballLabel(d)}</span>`
}
function commentary(d){
 if(d.comment)return esc(d.comment)
 if(d.wicket)return esc(d.wicket.kind)
 return (d.extras?ballLabel(d):['No run','One run','Two runs','Three runs','Four!','Five runs','Six!'][d.bat])??(value(d)+' runs')
}
function bowled(d){return esc(d.bowler.split(' ').at(-1))+' to '+esc(d.batter.split(' ').at(-1))}
function scoreboard(){
 const a=state.active,over=a.current
 const teams=state.inChase?[state.batting,state.defending]:[state.defending,state.batting]
 const chase=state.chase??'First innings'
 $('.total').innerHTML=`<h1>${esc(teams[0].name)} <span>v</span> ${esc(teams[1].name)}</h1>
 <div class="big">${a.runs}/${a.wickets}<span>${a.overs} ov</span></div>
 <p class="chase">${esc(chase).replace(/\d+/g,'<b>$&</b>')}</p>`
 $('.info').innerHTML=`<div class="over" aria-label="Runs this over"><strong>This over</strong>${(over?.deliveries||[]).map(chip).join('')}${'<span class="chip empty" aria-hidden="true"></span>'.repeat(6-(over?.balls||0))}</div>
 <div class="stats">${[['Target',state.target],['RRR',state.rrr]].filter(([,v])=>v!=null).map(([k,v])=>`<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`
 $('.recent').innerHTML=a.last?`${icon('live')}<b>${a.overs}</b>${bowled(a.last)}<span>${commentary(a.last)}</span>${icon('right')}`:'Waiting for a delivery'
 const six=a.last?.bat===6
 $('#replay').hidden=!six
 $('.art').classList.toggle('has-six',six)
}
function animateSix(){
 const path=$('.flight')
 path.classList.remove('drawing')
 if(state.active.last?.bat!==6||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 requestAnimationFrame(()=>{if($('.art').classList.contains('has-six'))path.classList.add('drawing')})
}
function table(head,rows,name){
 return `<table aria-label="${name}"><thead><tr>${head.map(s=>'<th scope="col">'+s+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(v=>'<td>'+(v??'—')+'</td>').join('')+'</tr>').join('')}</tbody></table>`
}
function scorecard(){
 const a=state.scores[selected], extraNames={wide:'wd',noBall:'nb',bye:'b',legBye:'lb'}
 const breakdown=Object.entries(a.extras).map(([k,v])=>v+' '+extraNames[k]).join(', ')
 const tabs=(state.inChase?[1,0]:[0]).map(n=>{
  const s=state.scores[n]
  return `<button data-innings="${n}" aria-pressed="${n===selected}">${esc(match.teams[n].code)} ${s.runs}/${s.wickets} <small>(${s.overs})</small></button>`
 }).join('')
 return '<div class="tabs">'+tabs+'</div>'+
 table(['Batter','R','B','4s','6s','SR'],a.batters.map(b=>[`<div class="player">${esc(b.name)} <small class="${b.out?'':'in'}">${esc(b.out||'Not out')}</small></div>`,b.r,b.b,b.fours,b.sixes,b.sr]),'Batting')+
 `<div class="totals"><span>Extras &nbsp; <strong>${a.extraRuns}</strong> ${breakdown?'<small>('+breakdown+')</small>':''}</span>${a.crr?'<b>CRR &nbsp;'+a.crr+'</b>':''}</div>`+
 table(['Bowler','O','M','R','W','Econ'],a.bowlers.map(b=>[esc(b.name),b.o,b.m,b.r,b.w,b.econ]),'Bowling')+
 `<details open><summary>Fall of wickets${icon('down')}</summary><div class="falls">${a.falls.map(f=>`<div><b>${f.runs}/${f.wicket}</b> ${esc(f.player)} (${f.over})</div>`).join('')||'No wickets yet'}</div></details>`
}
function timeline(){
 return state.active.groups.slice().reverse().map(g=>`<h3>Over ${g.number} · ${g.runs} runs</h3>`+g.deliveries.slice().reverse().map(d=>`<div class="timeline">${chip(d)}<div>${bowled(d)}<small>${commentary(d)}</small></div></div>`).join('')).join('')||'No deliveries yet.'
}
function picks(){
 return Object.entries(persisted.picks).filter(([n])=>Number.isInteger(+n)&&+n>0&&+n<=match.overs).map(([n,v])=>({n,v,result:points(v,state.active.groups[n-1])})).reverse()
}
function nextOver(){return (state.active.current?.number||0)+1}
function predict(){
 const n=nextOver(),saved=persisted.picks[n]
 const choices=buckets.map((b,i)=>`<button data-pick="${i}" ${saved!=null?'disabled':''} aria-pressed="${saved===i}">${b}</button>`).join('')
 return `${state.done||n>match.overs?'<h3>No more overs to predict</h3>':`<h3>Runs in over ${n}?</h3><p class="caption">One pick per over. Closes at the first delivery.</p><div class="choices">${choices}</div>${saved!=null?'<p>Pick saved</p>':''}`}
 <h3>Your picks</h3>${picks().map(({n,v,result})=>`<div class="list-row">Over ${n}<span>${buckets[v]} runs</span><b>${result==null?'Pending':result+' pts'}</b></div>`).join('')||'<p class="caption">No picks yet.</p>'}
 <p class="caption">10 points for the right range. 3 for an adjacent range.</p>`
}
function rankings(){
 const results=picks().filter(p=>p.result!=null)
 return '<p class="caption">This device · completed overs</p>'+(results.length?`<div class="list-row"><strong>1 &nbsp; You</strong><span>${results.length} scored</span><b>${results.reduce((n,p)=>n+p.result,0)} pts</b></div>`:'<h3>No scored predictions yet</h3><p>Results appear when a predicted over ends.</p>')+'<button data-view="Predict">View picks '+icon('right')+'</button>'
}
function conversation(){
 const ask=view==='Ask'
 return '<div class="log">'+(ask?
 '<p class="caption">Answers use the recorded match through '+state.active.overs+' overs.</p>'+messages.map(([q,a,ov])=>`<p class="question">${esc(q)}</p><p><b>At ${ov} overs</b>${esc(a)}</p>`).join(''):
 '<p class="caption">Local demo · messages stay on this device</p>'+persisted.chat.map(s=>`<p><b>You</b>${esc(s)}</p>`).join(''))+'</div>'
}
function setComposer(){
 if(!['Ask','Chat'].includes(view)){composer.innerHTML='';return}
 const ask=view==='Ask',label=ask?'Ask about the match':'Message'
 composer.innerHTML=(ask?'<div class="suggest">'+['Top scorer','Runs this over','Last wicket','Required run rate'].map(q=>`<button data-q="${q}">${q}</button>`).join('')+'</div>':'')+
 `<form class="form"><input required maxlength="240" aria-label="${label}" placeholder="${label}"><button class="hit" aria-label="Send">${icon('send')}</button></form>`
}
function refreshPanel(reset=false){
 if(!view)return
 const top=content.scrollTop, open=content.querySelector('details')?.open
 const focus=content.contains(document.activeElement)?document.activeElement:null
 content.innerHTML=({Scorecard:scorecard,Live:timeline,Predict:predict,Ranks:rankings,Chat:conversation,Ask:conversation})[view]()
 if(!reset&&open!==undefined&&$('details'))$('details').open=open
 content.scrollTop=reset?0:top
 if(!reset&&focus?.matches('summary'))$('summary')?.focus({preventScroll:true})
 if(!reset&&focus?.dataset.innings)content.querySelector('[data-innings="'+focus.dataset.innings+'"]')?.focus({preventScroll:true})
 if(!reset&&focus?.dataset.pick)content.querySelector('[data-pick="'+focus.dataset.pick+'"]')?.focus({preventScroll:true})
}
function expand(yes){
 document.body.classList.toggle('expanded',yes)
 $('#handle').setAttribute('aria-expanded',String(yes))
 $('#handle').setAttribute('aria-label',yes?'Collapse panel':'Expand panel')
}
function openView(name,initial=false){
 view=name
 sheet.hidden=!view
 document.body.classList.toggle('closed',!view)
 expand(false)
 for(const b of document.querySelectorAll('nav button')) {
   if(b.dataset.view===(view||'Live'))b.setAttribute('aria-current','page')
   else b.removeAttribute('aria-current')
 }
 if(!view){$('nav button').focus({preventScroll:true});return}
 $('#panelTitle').textContent=({Live:'Ball by ball',Predict:'Predictions',Ranks:'Leaderboard',Chat:'Fan chat',Ask:'Ask the match'})[view]||view
 const link=({Scorecard:['Live','Ball by ball','live'],Predict:['Ranks','Ranks','cup'],Ranks:['Predict','Predict','target']})[view]
 $('.tools').innerHTML=link?`<button data-view="${link[0]}">${icon(link[2])}${link[1]}</button>`:''
 setComposer();refreshPanel(true)
 if(!initial)$('#panelTitle').focus({preventScroll:true})
}
function send(q){
 q=q.trim()
 if(!q)return
 if(view==='Ask') messages.push([q,answer(q,state),state.active.overs])
 else if(view==='Chat'){persisted.chat.push(q);save()}
 refreshPanel()
 content.scrollTop=content.scrollHeight
 $('form input').value=''
}
function demoButton(){
 const restart=state.done
 $('#demo').innerHTML=icon(playing?'pause':restart?'restart':'play')+(playing?'Pause':restart?'Reset':'Demo')
 $('#demo').setAttribute('aria-label',playing?'Pause match replay':restart?'Reset recorded match':'Play recorded deliveries')
}
function update(){
 state=getMatch(match,cursor)
 scoreboard()
 animateSix()
 refreshPanel()
 if(state.done)stop()
}
function stop(){clearInterval(playing);playing=null;demoButton()}
$('#demo').onclick=()=>{
 if(playing)return stop()
 if(state.done){cursor=match.start;update();demoButton();return}
 playing=setInterval(()=>{cursor++;update()},2500)
 demoButton()
}
$('.close').onclick=()=>openView(null)
$('#replay').onclick=animateSix
$('#handle').onclick=()=>expand(!document.body.classList.contains('expanded'))
$('#handle').addEventListener('touchstart',e=>{startY=e.touches[0].clientY},{passive:true})
$('#handle').addEventListener('touchend',e=>{
 const travel=e.changedTouches[0].clientY-startY
 if(Math.abs(travel)>22){e.preventDefault();expand(travel<0)}
},{passive:false})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&view)openView(null)})
composer.addEventListener('submit',e=>{e.preventDefault();send($('form input').value)})
document.addEventListener('click',e=>{
 const el=e.target.closest('button')
 if(!el)return
 const data=el.dataset
 if(data.view) openView(data.view)
 if(data.q)send(data.q)
 if(data.innings!=null){
   selected=+data.innings;refreshPanel(true)
   content.querySelector('[aria-pressed=true]').focus({preventScroll:true})
 }
 if(data.pick!=null){
   const n=nextOver()
   if(!state.done&&n<=match.overs&&persisted.picks[n]==null){
     persisted.picks[n]=+data.pick;save();refreshPanel();notify('Over '+n+' pick saved')
   }
 }
})
state=getMatch(match,cursor)
selected=state.inChase?1:0
scoreboard()
openView('Scorecard',true)
demoButton()
animateSix()
