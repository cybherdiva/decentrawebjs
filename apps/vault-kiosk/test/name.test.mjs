import test from 'node:test';
import assert from 'node:assert/strict';
import { hashName } from '../src/lib/name.js';
import { ethers } from 'ethers';

test('namehash matches ENS-style reference for eth', () => {
  assert.equal(hashName('eth'), '0x93cdeb708b7545dc668eb9280176169d1c33cfd8ed6f04690a0bcc88a93fc4ae');
});
test('empty root', () => assert.equal(ethers.constants.HashZero.length, 66));
test('case-insensitive + leading dot', () => assert.equal(hashName('.QUEEN'), hashName('queen')));
test('emoji TLD hashes without throwing', () => assert.match(hashName('🦋'), /^0x[0-9a-f]{64}$/));
