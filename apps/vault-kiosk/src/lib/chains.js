// Contract addresses: from Decentraweb deployments (see docs/REGISTRAR-REFERENCE.md in cybherdiva/decentraweb-monitor-ui)
// and @decentraweb/core ABIs. Always interact with the Root Registrar Controller for payments.
export const CHAINS = {
  ethereum: {
    key: 'ethereum',
    label: 'Ethereum',
    chainId: 1,
    chainHex: '0x1',
    nativeSymbol: 'ETH',
    explorer: 'https://etherscan.io',
    rpcs: [
      'https://ethereum-rpc.publicnode.com',
      'https://cloudflare-eth.com',
      'https://eth.llamarpc.com',
    ],
    dweb: '0xE7f58A92476056627f9FdB92286778aBd83b285F',
    registry: '0x8eb93AB94A6Afa8d416aB1884Ebb5A3f00920a7A',
    controller: '0xcCbCa4F9651Ef122D58d7EC5acCa27D806840209',
    feeMode: 'bool', // renew(string[],uint256[],bool isFeeInDWEBToken,uint256 fee)
  },
  polygon: {
    key: 'polygon',
    label: 'Polygon',
    chainId: 137,
    chainHex: '0x89',
    nativeSymbol: 'POL',
    explorer: 'https://polygonscan.com',
    rpcs: [
      'https://polygon-bor-rpc.publicnode.com',
      'https://polygon-rpc.com',
      'https://polygon.llamarpc.com',
    ],
    dweb: '0x8839e639F210B80ffea73AedF51baed8DAc04499',
    registry: '0x9f3eadf2360Dc4432a003699398169A2c7C10211',
    controller: '0x38CcdB2660C63374e475090aAbE4F8339Cf4232E',
    feeMode: 'address', // renew(string[],uint256[],address feeTokenAddress,uint256 fee)
  },
};

export const DURATION = {
  1: 31556926,
  2: 63113852,
  3: 94670778,
  4: 126227704,
  5: 157784630,
};
