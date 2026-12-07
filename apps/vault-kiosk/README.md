# TLD Vault Kiosk

Non-custodial Decentraweb TLD ownership check + renewal, straight against the on-chain contracts (no Decentraweb web UI, no subgraph, no backend).

- Reads Ethereum **and** Polygon (a TLD lives on whichever chain it was registered on).
- Renew flow: quote (DWEB) -> approve (exact amount by default) -> **dry-run simulation** -> send.
- Renewal functions differ per chain (per @decentraweb/core ABIs):
  - Ethereum `renew(string[],uint256[],bool isFeeInDWEBToken,uint256 fee)` selector `0xdf416101`
  - Polygon  `renew(string[],uint256[],address feeToken,uint256 fee)` selector `0x8970632e`
- `fee` = rentPrice + 10% (same buffer the SDK registrars use).
- No wallets or personal data hard-coded; TLD list is stored only in the user's browser.

## Run
    npm install && npm run dev      # local
    npm test                        # namehash tests
    npm run build                   # -> dist/

## Deploy (Cloudflare Pages)
Root directory `apps/vault-kiosk`, build `npm run build`, output `dist`. `public/_headers` sets CSP/security headers.

## Unverified (needs a browser with RPC access)
Live reads and a real renewal have not been exercised yet. Test read-only first, then renew one TLD for 1 year.
