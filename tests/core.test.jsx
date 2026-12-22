// @vitest-environment jsdom
import React from 'react'
import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest'
import {renderHook, act, cleanup, waitFor} from '@testing-library/react'
import {ProjectProvider,useProjects} from '../src/context/ProjectContext'
import {getIncludedScenes, computeSceneTimeline, sanitizeDurationSec, shuffleScenes, renumberScenes, renderProjectMp4} from '../src/lib/videoPipeline'
import {apiRequest} from '../src/lib/apiClient'

const mocks=vi.hoisted(()=>({
  user:{uid:'u',emailVerified:true}, notify:vi.fn(), local:vi.fn(), cloud:vi.fn(),
  write:vi.fn(), sync:vi.fn(), remove:vi.fn(), del:vi.fn()
}))
vi.mock('../src/context/AuthContext',()=>({useAuth:()=>({user:mocks.user,authReady:true})}))
vi.mock('../src/context/ToastContext',()=>({useToast:()=>({notify:mocks.notify})}))
vi.mock('../src/lib/mediaDb',()=>({markSynced:vi.fn(),listLocalDrafts:mocks.local,saveLocalDraft:mocks.write,deleteLocalDraft:mocks.remove}))
vi.mock('../src/lib/projectService',()=>({listUserProjects:mocks.cloud,updateProjectDoc:mocks.sync,
  countWords:()=>1, deleteProjectDoc:mocks.del, createProjectDoc:async p=>({...p,id:'copy'})}))
vi.mock('../src/lib/firebase',()=>({auth:{currentUser:{getIdToken:async()=>'demo'}}}))
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals()})
const draft={id:'a',ownerId:'u',title:'New',version:2,summary:'test',type:'story'}
describe('Draft recovery',()=>{
  beforeEach(()=>{
    vi.clearAllMocks()
    mocks.local.mockResolvedValue([{data:draft},{data:{...draft,id:'foreign',ownerId:'v'}}])
    mocks.cloud.mockResolvedValue([{...draft,title:'Old',version:1}])
  })
  const start=()=>renderHook(useProjects,{wrapper:ProjectProvider}).result
  it('keeps a newer draft and excludes other accounts',async()=>{
    const r=start()
    await waitFor(()=>expect(r.current.projects).toEqual([draft]))
    await waitFor(()=>expect(r.current.loadingProjects).toBe(false))
    expect(r.current.activeProject).toEqual(draft)
  })
  it('keeps local projects visible after a cloud failure',async()=>{
    mocks.cloud.mockRejectedValue(new Error('offline'))
    const r=start()
    await waitFor(()=>expect(mocks.notify).toHaveBeenCalled())
    expect(r.current.projects).toEqual([draft])
  })
  it('keeps unsynced edits even when version numbers match',async()=>{
    mocks.local.mockResolvedValue([{data:draft,pending:true}])
    mocks.cloud.mockResolvedValue([{...draft,title:'Old'}])
    const r=start()
    await waitFor(()=>expect(r.current.activeProject).toEqual(draft))
  })
  it('duplicates, renames and deletes a project',async()=>{
    const r=start()
    await waitFor(()=>expect(r.current.activeProject).toBeTruthy())
    await act(()=>r.current.duplicateProject(draft))
    expect(r.current.activeProject.title).toBe('New (Copy)')
    await act(()=>r.current.renameProject('copy','Revision'))
    expect(r.current.activeProject.title).toBe('Revision')
    await act(()=>r.current.removeProject('copy'))
    expect(mocks.del).toHaveBeenCalledWith('copy')
    expect(r.current.activeProject).toBeNull()
  })
  it('does not claim success when sync fails',async()=>{
    mocks.sync.mockRejectedValueOnce(new Error('offline'))
    const r=start()
    await waitFor(()=>expect(r.current.activeProject).toBeTruthy())
    await act(()=>r.current.saveNow())
    expect(mocks.write).toHaveBeenCalledWith('a',draft,true)
    expect(mocks.notify).not.toHaveBeenCalledWith('Project saved.','success')
  })
})
const scenes=[{id:'a',durationSec:2},{id:'b',durationSec:3,includeInVideo:false}]
it.each([[0,6],[NaN,6],[1,2],[181,180],['7',7]])('clamps duration %s', (n,want)=>expect(sanitizeDurationSec(n)).toBe(want))
it('filters and reorders without changing the input',()=>{
  expect(getIncludedScenes(scenes)).toEqual([scenes[0]])
  expect(renumberScenes(scenes).map(s=>s.sceneNumber)).toEqual([1,2])
  expect(shuffleScenes(scenes).map(s=>s.id)).toEqual(['b','a'])
  expect(scenes[0].sceneNumber).toBeUndefined()
})
it('fits narration and full story audio',()=>{
  const t=computeSceneTimeline(scenes,new Map([['a',4]]),10,{})
  expect(t.entries[1].startSec).toBeCloseTo(4.35)
  expect(t.totalDurationSec).toBeCloseTo(10.35)
})
it('handles empty and cancelled exports',async()=>{
  await expect(renderProjectMp4({scenes:[]})).rejects.toThrow(/at least one/)
  await expect(renderProjectMp4({scenes,onProgress:vi.fn(),isCancelled:()=>true})).rejects.toThrow('CANCELLED')
})
it.each(['story','comic','image','tts','refine','ocr'])('handles simulated %s responses',async name=>{
  const fetch=vi.fn().mockResolvedValueOnce(Response.json({result:name})).mockResolvedValueOnce(Response.json({error:'Quota exceeded'},{status:429})).mockRejectedValueOnce(new Error('Timeout'))
  vi.stubGlobal('fetch',fetch)
  const send=()=>apiRequest('/api/ai/'+name,{method:'POST',body:{prompt:'demo'}})
  expect(await send()).toEqual({result:name})
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer demo')
  await expect(send()).rejects.toThrow('Quota exceeded')
  await expect(send()).rejects.toThrow('Timeout')
})
