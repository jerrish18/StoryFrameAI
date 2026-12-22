import {initializeTestEnvironment, assertFails, assertSucceeds} from '@firebase/rules-unit-testing'
import {doc, collection, getDocs, getDoc, setDoc, updateDoc, serverTimestamp, deleteDoc} from 'firebase/firestore'
import {dirtyDozenPayloads} from '../firestore.rules.test.ts'
import assert from 'node:assert/strict'

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:18083')
const env = await initializeTestEnvironment({projectId:'demo-storyframe'})
const dbFor = (uid,token={email_verified:true})=>env.authenticatedContext(uid,token).firestore()
try {
  const db=dbFor('owner1')
  const ref=doc(db,'projects/p_owned')
  const project={ownerId:'owner1', title:'First', type:'story', summary:'Test',
    wordCount:1, sceneCount:0, version:1, createdAt:serverTimestamp(), updatedAt:serverTimestamp()}
  await assertSucceeds(setDoc(ref,project))
  await assertSucceeds(updateDoc(ref,{title:'Second', updatedAt:serverTimestamp()}))
  assert.equal((await getDoc(ref)).data().title,'Second')
  await assertFails(getDoc(doc(dbFor('someone'),'projects/p_owned')))
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),'projects/p_owned')))
  await assertSucceeds(getDoc(doc(dbFor('admin',{email_verified:true,admin:true}),'projects/p_owned')))
  await env.withSecurityRulesDisabled(async ctx=>{
    const seed=ctx.firestore()
    await setDoc(doc(seed,'adminConfig/global'),{announcementEnabled:false})
    await setDoc(doc(seed,'feedback/f1'),{authorId:'attacker',status:'new'})
    await setDoc(doc(seed,'users/victim/private/info'),{uid:'victim'})
  })
  for (const {name,auth,operation,collection:path,payload} of dirtyDozenPayloads) {
    const user=dbFor(auth.uid,auth.token)
    const ops={
      create:()=>setDoc(doc(user,path),{createdAt:serverTimestamp(),updatedAt:serverTimestamp(),...payload}),
      update:()=>updateDoc(doc(user,path),{updatedAt:serverTimestamp(),...payload}),
      get:()=>getDoc(doc(user,path)),
      list:()=>getDocs(collection(user,path))
    }
    await assertFails(ops[operation]())
    console.log('PASS', name)
  }
  await assertSucceeds(deleteDoc(ref))
} finally {
  await env.cleanup()
}
