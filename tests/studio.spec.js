import {test,expect} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {jsPDF} from 'jspdf'
import {Document,Paragraph,Packer} from 'docx'
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'

const scene={sceneNumber:1,title:'Arrival',description:'A lighthouse',visualComposition:'Wide',dialogue:'',narration:'Welcome',imagePrompt:'Harbour',durationSec:2}
test.beforeEach(async({page})=>{
  await page.route('**/*',async route=>{
    const {hostname,pathname}=new URL(route.request().url())
    if(hostname==='fonts.googleapis.com') return route.fulfill({contentType:'text/css',body:''})
    if(!['127.0.0.1','localhost'].includes(hostname)) return route.abort()
    if(pathname==='/api/ai/story') return route.fulfill({json:{
      title:'Harbour at dawn',summary:'The tide rises.',storyBody:'Sails on the horizon.',
      scenes:[scene],characters:[],providerMeta:{provider:'gemini',model:'demo'}
    }})
    if(pathname==='/api/ai/ocr') return route.fulfill({json:{text:'Simulated scan'}})
    if(pathname.startsWith('/api/ai/')) return route.fulfill({json:{voices:[],locales:[],tones:[],tonePresets:[]}})
    if(pathname==='/api/vault/status') return route.fulfill({json:{statuses:[]}})
    if(pathname==='/api/providers/usage') return route.fulfill({json:{snapshots:[]}})
    return route.continue()
  })
})
test('public pages, guarded routes and validation',async({page,request})=>{
  expect((await request.get('/api/health')).ok()).toBeTruthy()
  expect((await request.post('/api/ai/story',{data:{}})).status()).toBe(401)
  expect((await request.post('/api/contact',{data:{}})).status()).toBe(400)
  await page.goto('/')
  await expect(page.locator('h1').first()).toBeVisible()
  await page.keyboard.press('Tab')
  expect(await page.evaluate(()=>document.activeElement.tagName)).not.toBe('BODY')
  await page.goto('/app')
  await expect(page).toHaveURL(/signin/)
})
test('register, tour studios, generate and reopen a local story',async({page,browserName},info)=>{
  const errors=[]
  page.on('pageerror',e=>{
    console.error('Uncaught error',new URL(page.url()).pathname,e.stack||e.message)
    errors.push(e.message)
  })
  expect((await page.request.get('http://127.0.0.1:9099/')).ok()).toBeTruthy()
  await page.goto('/signup')
  await page.locator('form input').first().fill('River')
  const email='river'+Date.now()+'@example.test'
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill('demo-password')
  await page.locator('button[type=submit]').click()
  await expect(page.getByText('What would you like to create?')).toBeVisible()
  for(const width of [1440,768,390]){
    await page.setViewportSize({width,height:900})
    await page.screenshot({path:info.outputPath('dashboard-'+width+'.png')})
    expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  if(browserName==='chromium'){
    const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
    console.log('Dashboard axe:',violations.map(v=>[v.id,v.nodes.length]))
    writeFileSync(info.outputPath('axe.json'),JSON.stringify(violations,null,2))
  }
  await page.setViewportSize({width:1280,height:860})
  const titles={
    'document-to-story':'Document to Story', editor:'Story Editor', storyboard:'Storyboard Studio',
    comic:'Comic Creator', images:'Story Image Studio', audio:'Text-to-Audio Studio',
    'free-audio':'Free Audio Generator', video:'Video Studio', projects:'My Projects',
    templates:'Templates', vault:'API Key Vault', settings:'Settings', profile:'Account Profile',
    help:'Help & Feedback', create:'Create Story'
  }
  for(const [route,title] of Object.entries(titles)){
    await page.evaluate(name=>{
      history.pushState({},'', '/app/'+name)
      window.dispatchEvent(new PopStateEvent('popstate'))
    },route)
    await expect(page.locator('header')).toContainText('Studio / '+title)
    await expect(page).toHaveURL(new RegExp('/app/'+route+'$'))
    console.log('Opened',route)
  }
  const idea=page.locator('textarea[required]')
  await idea.fill('A sailor finds a lighthouse at sunrise.')
  await expect(idea).toHaveValue('A sailor finds a lighthouse at sunrise.')
  await page.getByRole('button',{name:'Generate Story',exact:true}).click()
  await expect(page).toHaveURL(/app\/editor/)
  await expect(page.locator('header')).toContainText('Studio / Story Editor')
  await page.getByRole('link',{name:'Dashboard',exact:true}).first().click()
  await expect(page.getByRole('heading',{name:'Harbour at dawn'})).toBeVisible()
  await page.evaluate(()=>{
    history.pushState({},'', '/app/admin')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page).toHaveURL(/app$/)
  await page.getByText('Sign Out',{exact:true}).first().click()
  await expect(page).toHaveURL(/3201\/(signin)?$/)
  if(!page.url().endsWith('/signin')) await page.getByRole('link',{name:'Sign In',exact:true}).first().click()
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill('demo-password')
  await page.locator('button[type=submit]').click()
  await expect(page.getByText('Harbour at dawn').first()).toBeVisible()
  expect(errors).toEqual([])
})
test('document imports and invalid files',async({page})=>{
  const pdf=new jsPDF()
  pdf.text('Harbour scene',20,20)
  const word=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('Harbour scene')]}]}))
  await page.goto('/')
  const result=await page.evaluate(async([pdf,word])=>{
    const {extractDocumentContent:read}=await import('/src/lib/documentExtractor.ts')
    const results=[]
    for(const [ext,content] of [['txt','Harbour scene'],['pdf',new Uint8Array(pdf)],['docx',new Uint8Array(word)],['png','demo'],['txt',''],['docx','bad'],['pdf','bad'],['txt',new Uint8Array(10485761)],['xyz','unknown']]){
      try{results.push((await read(new File([content],'input.'+ext))).text)}
      catch(e){results.push(e.message)}
    }
    return results
  },[Array.from(new Uint8Array(pdf.output('arraybuffer'))),Array.from(word)])
  expect(result).toEqual(['Harbour scene','Harbour scene','Harbour scene','Simulated scan',expect.stringMatching(/empty/),expect.stringMatching(/DOCX/),expect.stringMatching(/PDF/),expect.stringMatching(/10 MB/),expect.stringMatching(/Unsupported/)])
})
test('render a narrated MP4 and inspect streams',async({page,browserName},info)=>{
  test.skip(browserName!=='chromium','Reference encoder run')
  await page.goto('/')
  const wav=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=1','-f','wav','pipe:1'])
  const output=await page.evaluate(async({scene,sound})=>{
    const {renderProjectMp4}=await import('/src/lib/videoPipeline.ts')
    const {blob,hasAudio}=await renderProjectMp4({scenes:[{...scene,id:'one',audioAssetId:'clip'}],
      settings:{aspectRatio:'16:9',showTextOverlay:true,showCaptions:true,transition:'cut'},
      imageMap:new Map(),audioAssets:[{id:'clip',name:'demo.wav',dataUrl:sound}],
      musicAssets:[],isCancelled:()=>false,onProgress:()=>{}})
    return {hasAudio,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))}
  },{scene,sound:'data:audio/wav;base64,'+wav.toString('base64')})
  expect(output.hasAudio).toBeTruthy()
  const path=info.outputPath('demo.mp4')
  writeFileSync(path,Buffer.from(output.bytes))
  const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',path])).streams
  expect(streams.map(s=>s.codec_type).sort()).toEqual(['audio','video'])
  for(const stream of streams) expect(Math.abs(Number(stream.duration)-2)).toBeLessThan(.25)
})
test('browser storage keeps newer pending drafts and reuses media',async({page})=>{
  await page.goto('/')
  const result=await page.evaluate(async()=>{
    const db=await import('/src/lib/mediaDb.ts')
    const rev=await db.saveLocalDraft('a',{title:'old'},true)
    const latest=await db.saveLocalDraft('a',{title:'new'},true)
    await db.markSynced('a',rev)
    const [draft]=await db.listLocalDrafts()
    await db.markSynced('a',latest)
    const [synced]=await db.listLocalDrafts()
    await db.saveMediaAsset({id:'a',kind:'audio',name:'track',projectId:db.FREE_AUDIO_LIBRARY_PROJECT_ID,
      mimeType:'audio/wav',dataUrl:'data:audio/wav;base64,YWJj',createdAt:new Date().toISOString()})
    const copy=await db.importLibraryAudioToProject('a','project')
    await db.deleteMediaAsset('a')
    return [draft.data.title,draft.pending,synced.pending,copy.projectId,(await db.listMediaForProject('project')).length,(await db.listFreeAudioLibrary()).length]
  })
  expect(result).toEqual(['new',true,false,'project',1,0])
  await page.reload()
  expect(await page.evaluate(async()=>{
    const db=await import('/src/lib/mediaDb.ts')
    return (await db.listLocalDrafts())[0].data.title
  })).toBe('new')
})
