import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { imageGenerationTool } from '../lib/tool.js'
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')

test('image-reference authorization prevents HTTP for private paths and uploads saved bytes without a new local reference file',async t=>{
 const requests=[],cwd=await mkdtemp(join(tmpdir(),'dsh-image-ref-'))
 const server=createServer(async(req,res)=>{
  const chunks=[]
  for await(const part of req)chunks.push(part)
  requests.push({url:req.url,body:Buffer.concat(chunks)})
  res.end(JSON.stringify({data:[{b64_json:png.toString('base64')}]}))
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(cwd,{recursive:true,force:true})})
 let confirmed
 const runtime={
  config:()=>({baseURL:'http://127.0.0.1:'+server.address().port+'/v1',model:'fixture',requestTimeoutMs:2000}),
  apiKey:async()=>'mock-only',
  resolveReferences:async(_exec,requested)=>{
   if(requested.length)throw Error('private file disallowed')
   return {uploads:[{data:png,mediaType:'image/png',name:'original.png',source:'IMG-0123456789ABCDEF0123'}],confirm:result=>confirmed=result}
  },
 }
 const tool=imageGenerationTool(runtime)
 const exec={agent:{session:{header:{cwd}}},signal:new AbortController().signal,callId:'fixture'}
 await assert.rejects(()=>tool.execute({prompt:'test edit',referenceImages:['private.png']},exec),/private file disallowed/)
 assert.equal(requests.length,0)
 await tool.execute({prompt:'test edit'},exec)
 assert.equal(requests[0].url,'/v1/images/edits')
 assert.ok(requests[0].body.includes(png))
 assert.equal(confirmed.length,1)
 assert.ok(confirmed[0].path.startsWith(cwd))
})
