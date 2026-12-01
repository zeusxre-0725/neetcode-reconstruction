import assert from 'node:assert/strict';
import test from 'node:test';
import {boundedBody} from '../lib/bounded-body.ts';
test('chunked requests are bounded even without Content-Length',async()=>{
  const stream=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(190000));controller.enqueue(new Uint8Array(100000));controller.close();}});
  await assert.rejects(boundedBody(stream),RangeError);
});
test('small request chunks are forwarded byte for byte',async()=>{
  const stream=new ReadableStream({start(controller){controller.enqueue(Uint8Array.of(0,255));controller.enqueue(Uint8Array.of(3));controller.close();}});
  assert.deepEqual(new Uint8Array(await boundedBody(stream)),Uint8Array.of(0,255,3));
});

import {forward} from '../lib/proxy.ts';
test('same-origin proxy preserves session, CSRF, separate cookies and redirects', async()=>{
  const req=new Request('https://learn.test/api/v1/auth/logout',{method:'POST',headers:{
    cookie:'__Host-session=test',origin:'https://learn.test','x-csrf-token':'bound-token','x-untrusted':'drop'
  }});
  const result=await forward(req,['auth','logout'],'http://backend',async(url,options)=>{
    assert.equal(url,'http://backend/api/v1/auth/logout');
    assert.equal(options.method,'POST');
    assert.equal(options.headers.get('x-untrusted'),null);
    for(const h of ['cookie','origin','x-csrf-token'])assert.equal(options.headers.get(h),req.headers.get(h));
    assert.equal(options.redirect,'manual');
    const headers=new Headers({location:'/','cache-control':'private, no-store'});
    headers.append('set-cookie','a=1; Secure');headers.append('set-cookie','b=2; Secure');
    return new Response(null,{status:303,headers});
  });
  assert.equal(result.status,303);
  assert.equal(result.headers.get('location'),'/');
  assert.deepEqual(result.headers.getSetCookie(),['a=1; Secure','b=2; Secure']);
});
test('unreachable backend and oversized requests have actionable HTTP outcomes',async()=>{
  const down=()=>{throw new Error('unavailable');};
  const url='https://learn.test/api/v1/executions';
  assert.equal((await forward(new Request(url),['executions'],'http://backend',down)).status,503);
  const large=new Request(url,{method:'POST',body:new Uint8Array(262145)});
  assert.equal((await forward(large,['executions'],'http://backend',down)).status,413);
});
