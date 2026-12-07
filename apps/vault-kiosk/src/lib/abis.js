// Minimal human-readable ABIs, signatures verified against @decentraweb/core contracts/abi/*.json
export const REGISTRY_ABI = [
  'function owner(bytes32 node) view returns (address)',
  'function domainExpiryBatch(bytes32[] nodes) view returns (uint256[])',
  'function domainExpired(bytes32 node) view returns (bool)',
  'function GRACE_PERIOD() view returns (uint256)',
];
export const ERC20_ABI = [
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address,address) view returns (uint256)',
  'function approve(address,uint256) returns (bool)',
];
export const CONTROLLER_ABI = {
  ethereum: [
    'function rentPrice(string name, uint256 duration, bool isFeeInDWEBToken) view returns (uint256)',
    'function renew(string[] name, uint256[] duration, bool isFeeInDWEBToken, uint256 fee) payable',
  ],
  polygon: [
    'function rentPrice(string name, uint256 duration, address feeTokenAddress) view returns (uint256)',
    'function renew(string[] name, uint256[] duration, address feeTokenAddress, uint256 fee)',
  ],
};
