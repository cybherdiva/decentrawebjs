// Same hashing as @decentraweb/core utils/name.ts (ENS-style namehash over TR46-normalised labels),
// reimplemented with ethers v5 so the browser bundle needs no Buffer polyfill.
import { ethers } from 'ethers';
import { toUnicode } from 'tr46';

export function normalizeName(input) {
  const raw = String(input || '').trim().replace(/^\./, '');
  if (!raw) throw new Error('Empty name');
  const res = toUnicode(raw, { useSTD3ASCIIRules: true });
  if (res.error) throw new Error(`Invalid name: ${input}`);
  return res.domain;
}

export function hashName(input) {
  const name = normalizeName(input);
  let node = ethers.constants.HashZero;
  for (const label of name.split('.').reverse()) {
    const labelHash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(label));
    node = ethers.utils.keccak256(ethers.utils.concat([node, labelHash]));
  }
  return node;
}
