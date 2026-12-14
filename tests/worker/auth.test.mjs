import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../worker/index.js';

function makeDb() {
  const statements=[];
  const DB={
    prepare(sql){ return {sql,params:[],bind(...params){this.params=params;return this;},async first(){ if(sql.includes('SELECT id FROM users WHERE email_normalized')) return null; return null;},async run(){statements.push({sql,params:this.params});return {success:true};},async all(){return {results:[]};} }; },
    async batch(items){ for(const item of items) statements.push({sql:item.sql,params:item.params}); return items.map(()=>({success:true})); },
  };
  return {DB,statements};
}

test('registration writes only compatible D1 identity/profile tables and never creates admin', async()=>{
  const {DB,statements}=makeDb();
  const request=new Request('https://inventafrik-staging.cyberagonet.workers.dev/api/v1/auth/register',{
    method:'POST',headers:{origin:'https://inventafrik-staging.cyberagonet.workers.dev','content-type':'application/json'},
    body:JSON.stringify({name:'Awa Test',email:'awa@example.org',password:'SecurePassword123',role:'inventor',countryCode:'CI',city:'Abidjan',organization:'Atelier Awa',professionalTitle:'Ingénieure'}),
  });
  const response=await worker.fetch(request,{DB});
  assert.equal(response.status,201);
  const body=await response.json();
  assert.equal(body.data.status,'pending');
  assert.equal(body.data.role,'inventor');
  assert.equal(statements.length,4);
  assert.match(statements[0].sql,/INSERT INTO users/);
  assert.match(statements[1].sql,/INSERT INTO user_roles/);
  assert.match(statements[2].sql,/INSERT INTO profiles/);
  assert.match(statements[3].sql,/INSERT INTO inventor_profiles/);
  assert.doesNotMatch(statements[0].sql,/admin/);
  // 100000 = plafond du runtime Cloudflare Workers (voir docs/PHASE7_PBKDF2_COMPATIBILITY.md)
  assert.match(statements[0].params[3],/^pbkdf2-sha256\$100000\$/);
});

test('registration rejects weak passwords and unsupported roles', async()=>{
  const {DB}=makeDb();
  const request=new Request('https://inventafrik-staging.cyberagonet.workers.dev/api/v1/auth/register',{
    method:'POST',headers:{origin:'https://inventafrik-staging.cyberagonet.workers.dev','content-type':'application/json'},
    body:JSON.stringify({name:'Awa Test',email:'awa@example.org',password:'weak',role:'admin'}),
  });
  const response=await worker.fetch(request,{DB});
  assert.equal(response.status,400);
});
