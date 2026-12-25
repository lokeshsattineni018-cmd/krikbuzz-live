import { application } from '../cloud/server.mjs'
import { connect } from '../cloud/postgres.mjs'

const repo = await connect()
const { server } = application(repo, process.env.GEMINI_API_KEY ? {} : null)
export default server
