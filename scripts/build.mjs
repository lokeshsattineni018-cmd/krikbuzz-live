import fs from 'node:fs'
const read=n=>fs.readFileSync('src/'+n,'utf8')
const match=JSON.stringify(JSON.parse(read('match.json'))).replaceAll('<','\\u003c')
const js=["'use strict'",'const match='+match,read('score.mjs').replaceAll('export function','function').replaceAll('export const','const'),read('icons.js'),read('ui.js')].join(';\n')
new Function(js)
const html=read('index.html').replace('/*STYLE*/',()=>read('style.css')).replace('<!--SKY-->',()=>read('sky.svg')).replace('/*CODE*/',()=>js)
fs.writeFileSync('dist/index.html',html)
