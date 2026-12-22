import assert from 'node:assert/strict'
const base='http://127.0.0.1:9099/'
async function call(action,data){
  const response=await fetch(base+'identitytoolkit.googleapis.com/v1/accounts:'+action+'?key=demo-key',
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const json=await response.json()
  assert.equal(response.ok,true,json.error?.message)
  return json
}
const email='verify'+Date.now()+'@example.test'
const credentials={email,password:'local-only',returnSecureToken:true}
const account=await call('signUp',credentials)
await call('sendOobCode',{requestType:'VERIFY_EMAIL',idToken:account.idToken})
const inbox=await (await fetch(base+'emulator/v1/projects/demo-storyframe/oobCodes')).json()
const {oobCode}=inbox.oobCodes.find(m=>m.email===email)
await call('update',{oobCode})
const {idToken}=await call('signInWithPassword',credentials)
const {users}=await call('lookup',{idToken})
assert.equal(users[0].emailVerified,true)
await call('delete',{idToken})
console.log('PASS emulator registration, verification, sign-in and deletion')
