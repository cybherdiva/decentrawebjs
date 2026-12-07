import { ethers } from 'ethers';
import { CHAINS, DURATION } from './chains.js';
import { REGISTRY_ABI, ERC20_ABI, CONTROLLER_ABI } from './abis.js';
import { hashName, normalizeName } from './name.js';

const providers = {};

// Tries each RPC in order for every call; one bad public node must not break lookups.
class FailoverProvider extends ethers.providers.StaticJsonRpcProvider {
  constructor(urls, chainId) {
    super(urls[0], chainId);
    this.urls = urls;
    this.pool = urls.map((u) => new ethers.providers.StaticJsonRpcProvider(u, chainId));
  }
  async send(method, params) {
    let lastErr;
    for (const p of this.pool) {
      try { return await p.send(method, params); } catch (e) {
        // A contract revert is a real answer, not a node failure: surface it immediately.
        if (/revert|execution reverted/i.test(e?.message || '') || e?.code === 3) throw e;
        lastErr = e;
      }
    }
    throw lastErr;
  }
}

export function readProvider(chainKey) {
  if (!providers[chainKey]) {
    const c = CHAINS[chainKey];
    providers[chainKey] = new FailoverProvider(c.rpcs, c.chainId);
  }
  return providers[chainKey];
}

export function formatDweb(wei) {
  return Number(ethers.utils.formatEther(wei)).toLocaleString(undefined, { maximumFractionDigits: 4 });
}

/** Read-only: owner + expiry for one TLD on one chain. Never needs a wallet. */
export async function readTld(chainKey, input) {
  const c = CHAINS[chainKey];
  const name = normalizeName(input);
  const node = hashName(name);
  const registry = new ethers.Contract(c.registry, REGISTRY_ABI, readProvider(chainKey));
  // owner() reverts ("nonexistent token") when the name was never minted on this chain.
  const owner = await registry.owner(node).catch((e) => {
    if (/nonexistent token|CALL_EXCEPTION|revert/i.test(`${e?.reason} ${e?.code} ${e?.message}`)) return ethers.constants.AddressZero;
    throw e;
  });
  if (owner === ethers.constants.AddressZero) {
    return { chain: chainKey, name, node, owner: null, expiry: null, graceEnds: null, status: 'unregistered' };
  }
  const [[expiry], grace] = await Promise.all([
    registry.domainExpiryBatch([node]),
    registry.GRACE_PERIOD().catch(() => ethers.BigNumber.from(90 * 86400)),
  ]);
  const exists = owner !== ethers.constants.AddressZero;
  const expirySec = expiry.toNumber();
  const now = Math.floor(Date.now() / 1000);
  let status = 'unregistered';
  if (exists) {
    if (!expirySec) status = 'permanent';
    else if (now <= expirySec) status = 'active';
    else if (now <= expirySec + grace.toNumber()) status = 'grace';
    else status = 'expired';
  }
  return {
    chain: chainKey,
    name,
    node,
    owner: exists ? owner : null,
    expiry: expirySec ? new Date(expirySec * 1000) : null,
    graceEnds: expirySec ? new Date((expirySec + grace.toNumber()) * 1000) : null,
    status,
  };
}

function controllerFor(chainKey, signerOrProvider) {
  const c = CHAINS[chainKey];
  return new ethers.Contract(c.controller, CONTROLLER_ABI[chainKey], signerOrProvider);
}

/** Price quote in DWEB for renewing `years` (1-5). `fee` passed on-chain = price + 10% (same buffer as the SDK registrars). */
export async function quoteRenewal(chainKey, tld, years) {
  const c = CHAINS[chainKey];
  const duration = DURATION[years];
  if (!duration) throw new Error('Years must be 1-5');
  const ctrl = controllerFor(chainKey, readProvider(chainKey));
  const feeArg = c.feeMode === 'bool' ? true : c.dweb;
  const price = await ctrl.rentPrice(normalizeName(tld), duration, feeArg);
  const fee = price.mul(110).div(100);
  return { price, fee, duration, feeArg };
}

export async function walletState(chainKey, account) {
  const c = CHAINS[chainKey];
  const p = readProvider(chainKey);
  const dweb = new ethers.Contract(c.dweb, ERC20_ABI, p);
  const [balance, allowance, native] = await Promise.all([
    dweb.balanceOf(account),
    dweb.allowance(account, c.controller),
    p.getBalance(account),
  ]);
  return { balance, allowance, native };
}

export async function approveDweb(chainKey, signer, amount) {
  const c = CHAINS[chainKey];
  const dweb = new ethers.Contract(c.dweb, ERC20_ABI, signer);
  const tx = await dweb.approve(c.controller, amount);
  return tx;
}

/**
 * Dry-run the renewal against the live contract from the connected account.
 * Returns { ok, gas, error }. No transaction is sent; nothing is signed.
 */
export async function simulateRenewal(chainKey, signer, tld, years) {
  const q = await quoteRenewal(chainKey, tld, years);
  const ctrl = controllerFor(chainKey, signer);
  const args = [[normalizeName(tld)], [q.duration], q.feeArg, q.fee];
  const overrides = chainKey === 'ethereum' ? { value: 0 } : {};
  try {
    await ctrl.callStatic.renew(...args, overrides);
    const gas = await ctrl.estimateGas.renew(...args, overrides);
    return { ok: true, gas, quote: q, args, overrides };
  } catch (e) {
    return { ok: false, error: e?.error?.message || e?.reason || e?.message || String(e), quote: q };
  }
}

export async function sendRenewal(chainKey, signer, sim) {
  const ctrl = controllerFor(chainKey, signer);
  const gasLimit = sim.gas.mul(120).div(100);
  return ctrl.renew(...sim.args, { ...sim.overrides, gasLimit });
}
