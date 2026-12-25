import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const file=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8')
const css=file('src/style.css')
function luminance(color){
 const channels=color.slice(1).match(/../g).map(c=>parseInt(c,16)/255)
 const [r,g,b]=channels.map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4)
 return r*0.2126+g*0.7152+b*0.0722
}
function contrast(fg,bg){
 const [h,l]=[luminance(fg),luminance(bg)].sort((x,y)=>y-x)
 assert.ok((h+.05)/(l+.05)>=4.5,fg+' on '+bg)
}
test('Text palette meets the WCAG AA 4.5:1 threshold on dusk and scorecard surfaces',()=>{
 const color=name=>css.match(new RegExp('--'+name+':(#[0-9a-f]{6})'))[1]
 for(const bg of ['#b8aaca','#bfb1cb','#f6c2ae','#ecab91','#e6a18d','#ff99ac',color('peach')]) contrast(color('ink'),bg)
 for(const bg of ['#45263e','#301e35','#211426',color('night'),color('ink')])
   for(const text of ['paper','peach','muted'])contrast(color(text),bg)
})
test('The SVG arc has a short animation and supports reduced motion',()=>{
 const motion=[...css.matchAll(/animation:(travel|reveal) ([.\d]+)s/g)]
 assert.equal(motion.length,2)
 assert.ok(motion.every(m=>+m[2]<=1.2))
 assert.match(css,/prefers-reduced-motion:reduce.*animation:none/)
 assert.match(file('src/ui.js'),/function update\(\)\s*\{\s*state=getMatch\(match,cursor\)\s*scoreboard\(\)\s*animateSix\(\)/)
})
test('The distributable includes the current drawing and delivery log with no external assets',()=>{
 const web=file('dist/index.html')
 assert.ok(web.includes(file('src/sky.svg')))
 assert.ok(web.includes(css))
 assert.ok(web.includes(JSON.stringify(JSON.parse(file('src/match.json')))))
 assert.doesNotMatch(web,/<img\b|<image\b|(?:src|href)="https?:|url\(https?:|\bdistanceLabel\b/i)
 for(const [,font] of css.matchAll(/url\((fonts\/.+?\.ttf)\)/g))assert.ok(file('dist/'+font).length)
})
