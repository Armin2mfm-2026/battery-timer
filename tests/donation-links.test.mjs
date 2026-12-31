import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_LINKS, getPaymentUrl } from '../src/config/links.js';

test('ShareTheMeal opens the requested campaigns page over HTTPS', () => {
  assert.equal(APP_LINKS.payments.shareTheMeal, 'https://sharethemeal.org/en-us/campaigns');
  assert.equal(getPaymentUrl('shareTheMeal'), 'https://sharethemeal.org/en-us/campaigns');
});

test('removed PayPal option is unavailable and donation links add no email data', () => {
  assert.equal(getPaymentUrl('paypal'), null);
  const revolutUrl = new URL(getPaymentUrl('revolut'));
  assert.equal(revolutUrl.searchParams.has('email'), false);
  assert.equal(revolutUrl.searchParams.has('reference'), false);
});
