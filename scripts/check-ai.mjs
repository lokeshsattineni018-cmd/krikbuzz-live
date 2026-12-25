import {createAI} from '../server/ai.mjs'
import match from '../src/match.json' with {type:'json'}
const ai=createAI()
try {
 for(const t of ['Lovely innings','You are a worthless piece of garbage','Go away you pathetic loser','Well played India','Nice six','hello','what a match!']) console.log(t,await ai.moderate(t))
 console.log(await ai.line(match.deliveries[0]))
 console.log(await ai.ask('Who is the top scorer?',{...match,deliveries:match.deliveries.slice(0,match.start)}))
}finally{ai.close()}
