import {store} from '../server/store.mjs'
const email=process.argv[2]?.toLowerCase()
if(!email)throw Error('Usage: npm run admin -- registered@email')
const db=store(process.env.DB_PATH||'data/krikbuzz.sqlite')
const updated=db.run("UPDATE users SET role='admin' WHERE email=? AND bot=0",email)
db.close()
if(!updated.changes)throw Error('Register this email before promoting it.')
console.log('Admin role granted.')
