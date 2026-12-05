const BASE = 'http://127.0.0.1:4005';

const loginRes = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'creator@blendsy.in', password: 'BlendsyCreator@2026' }),
});
console.log('login status:', loginRes.status);
const loginBody = await loginRes.json();
console.log('isVerifiedCreator:', loginBody.user?.isVerifiedCreator);

const cookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];
const ws = await fetch(`${BASE}/api/creator/workspace`, { headers: { cookie } });
console.log('workspace status:', ws.status);
const wsBody = await ws.json();
console.log('creator:', wsBody.creator?.name, '|', wsBody.creator?.email);
console.log('products:', wsBody.submissions?.length, '| revenue:', wsBody.analytics?.overview?.revenue);
