// A fake req/res pair in the Vercel style, for handler tests.
export function fakeReq(body, passcode = 'test-pass', method = 'POST') {
  return { method, headers: passcode ? { 'x-passcode': passcode } : {}, body };
}

export function fakeRes() {
  const res = { statusCode: 200, body: null };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => { res.body = obj; return res; };
  return res;
}

process.env.SITE_PASSCODE = 'test-pass';
