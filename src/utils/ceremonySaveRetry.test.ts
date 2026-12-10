import { ceremonySaveWasRejected } from './ceremonySaveRetry';
test('definite invalid-input and duplicate-number rejections allow correcting the form', () => {
  expect(ceremonySaveWasRejected({response:{status:400}})).toBe(true);
  expect(ceremonySaveWasRejected({response:{status:409,data:{message:'Ceremony #12 already exists.'}}})).toBe(true);
});
test('uncertain network/server responses, busy operations and reused-key conflicts retain the original retry key', () => {
  for (const error of [new Error('Network failed'),{response:{status:500}},{response:{status:409,data:{message:'Another ceremony operation is pending.'}}},{response:{status:409,data:{message:'This operation key belongs to a different request.'}}}]) expect(ceremonySaveWasRejected(error)).toBe(false);
});
