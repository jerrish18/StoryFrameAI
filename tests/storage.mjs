import {execFileSync} from 'node:child_process'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const dir=mkdtempSync(join(tmpdir(),'storyframe-store-'))
const run=source=>execFileSync(process.execPath,['--input-type=module','-e',source],
  {env:{...process.env,STORYFRAME_DATA_DIR:dir},encoding:'utf8'})
try {
  run(`
    import {addContactSubmission} from './server/adminStore.ts'
    import {recordProviderUsage} from './server/usageTracker.ts'
    addContactSubmission({name:'River',email:'user@example.test',topic:'demo',message:'Local test only'})
    recordProviderUsage('u','gemini','demo')
  `)
  const read=run(`
    import {getAdminRuntimeOverview} from './server/adminStore.ts'
    import {getProviderQuotaSnapshot} from './server/usageTracker.ts'
    console.log(JSON.stringify([getAdminRuntimeOverview().contactSubmissions[0].name,
      getProviderQuotaSnapshot('u','gemini').lastModel,
      getProviderQuotaSnapshot('other','gemini').requestsToday]))
  `)
  assert.deepEqual(JSON.parse(read),['River','demo',0])
  console.log('PASS restart persistence and user isolation')
} finally {rmSync(dir,{recursive:true,force:true})}
