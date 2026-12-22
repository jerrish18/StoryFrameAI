import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

const dir=mkdtempSync(join(tmpdir(),'storyframe-adapters-'))
process.env.STORYFRAME_DATA_DIR=dir
delete process.env.GEMINI_API_KEY
let reply
globalThis.fetch=async()=>reply()
try {
  const {generateStory,generateComicScript,mergeWavBuffers,extractWavPcmAndFormat}=await import('../server/aiAdapters.ts')
  const {saveVaultKey,getVaultCredentials,deleteVaultKey}=await import('../server/keyVault.ts')
  const sample='local-test-only-no-provider-access'
  const status=saveVaultKey('u','groq',sample)
  assert.equal(status.verified,false)
  assert.ok(!JSON.stringify(status).includes(sample))
  assert.equal(getVaultCredentials('u','groq').apiKey,sample)
  assert.equal(getVaultCredentials('other','groq'),null)
  deleteVaultKey('u','groq')
  assert.equal(getVaultCredentials('u','groq'),null)
  const answer=content=>Response.json({choices:[{message:{content}}]})
  const params={provider:'pollinations',model:'glm-5.3-flash',idea:'A lighthouse',style:'Drama',language:'English',length:'Short',sceneCount:1}
  reply=()=>answer(JSON.stringify({title:'Harbour',beginning:'Dawn',ending:'Dusk',scenes:[{durationSec:500}]}))
  const story=await generateStory('u',params)
  assert.equal(story.storyBody,'Dawn\n\nDusk')
  assert.equal(story.scenes[0].durationSec,30)
  reply=()=>answer(JSON.stringify({pages:[{pageNumber:1,layout:'single',panels:[{panelNumber:1,caption:'Dawn'}]}]}))
  const comic=await generateComicScript('u',{...params,storyTitle:story.title,storyBody:story.storyBody,pageCount:1,panelsPerPage:1})
  assert.equal(comic.pages[0].panels[0].caption,'Dawn')
  reply=()=>answer('not JSON')
  await assert.rejects(generateStory('u',params))
  reply=()=>new Response('quota exhausted',{status:429})
  await assert.rejects(generateStory('u',params),/quota|rate|limit|429/i)
  const raw=Buffer.alloc(480,1)
  const single=mergeWavBuffers([raw])
  const joined=extractWavPcmAndFormat(mergeWavBuffers([single,single]))
  assert.ok(joined.isRiffWav)
  assert.deepEqual(joined.pcm,Buffer.concat([raw,raw]))
  assert.throws(()=>mergeWavBuffers([]))
  console.log('PASS vault isolation, story, comic, invalid provider responses, quota and WAV assembly')
} finally {
  rmSync(dir,{recursive:true,force:true})
}
