import { ethers } from 'ethers';
import { CHAINS } from './chains.js';

export function hasWallet() {
  return typeof window !== 'undefined' && !!window.ethereum;
}

export async function connect() {
  if (!hasWallet()) throw new Error('No browser wallet found. Install Rabby or MetaMask.');
  const web3 = new ethers.providers.Web3Provider(window.ethereum, 'any');
  await web3.send('eth_requestAccounts', []);
  const signer = web3.getSigner();
  const account = await signer.getAddress();
  const { chainId } = await web3.getNetwork();
  return { web3, signer, account, chainId };
}

export async function switchChain(chainKey) {
  const c = CHAINS[chainKey];
  try {
    await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: c.chainHex }] });
  } catch (e) {
    if (e.code === 4902 && chainKey === 'polygon') {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [{ chainId: c.chainHex, chainName: 'Polygon Mainnet', nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 }, rpcUrls: ['https://polygon-rpc.com'], blockExplorerUrls: [c.explorer] }],
      });
    } else throw e;
  }
}
