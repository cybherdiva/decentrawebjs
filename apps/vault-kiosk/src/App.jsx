import React, { useEffect, useMemo, useState } from 'react';
import { ethers } from 'ethers';
import { CHAINS } from './lib/chains.js';
import { readTld, quoteRenewal, walletState, approveDweb, simulateRenewal, sendRenewal, formatDweb } from './lib/dweb.js';
import { connect, switchChain, hasWallet } from './lib/wallet.js';

const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '—');
const LS_KEY = 'vaultKiosk.tlds';
function loadList() { try { return localStorage.getItem(LS_KEY) || ''; } catch { return ''; } }
function saveList(v) { try { localStorage.setItem(LS_KEY, v); } catch { /* storage unavailable */ } }

export default function App() {
  const [wallet, setWallet] = useState(null);
  const [list, setList] = useState(loadList());
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [sel, setSel] = useState(null);

  async function onConnect() {
    try { setWallet(await connect()); setMsg(''); } catch (e) { setMsg(e.message); }
  }
  useEffect(() => {
    if (!hasWallet()) return;
    const reload = () => window.location.reload();
    window.ethereum.on?.('chainChanged', reload);
    window.ethereum.on?.('accountsChanged', reload);
    return () => { window.ethereum.removeListener?.('chainChanged', reload); window.ethereum.removeListener?.('accountsChanged', reload); };
  }, []);

  async function lookup() {
    const names = [...new Set(list.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean))];
    saveList(list);
    setBusy(true); setRows([]); setMsg('');
    const out = [];
    for (const n of names) {
      for (const chain of Object.keys(CHAINS)) {
        try {
          const r = await readTld(chain, n);
          if (r.status !== 'unregistered') out.push(r);
        } catch (e) { out.push({ chain, name: n, status: 'error', error: String(e.reason || e.message).slice(0, 140) }); }
      }
      if (!out.some((r) => r.name.endsWith(n.replace(/^\./, '').toLowerCase()) && r.status !== 'error')) {
        out.push({ chain: '—', name: n, status: 'unregistered' });
      }
    }
    setRows(out); setBusy(false);
  }

  const mine = (r) => wallet && r.owner && r.owner.toLowerCase() === wallet.account.toLowerCase();

  return (
    <main>
      <h1>TLD Vault Kiosk</h1>
      <p className="sub">Check Decentraweb TLD ownership and renew directly against the on-chain contracts. Non-custodial: your wallet signs everything, nothing is stored on a server.</p>

      <section className="panel">
        <div className="row">
          {wallet ? <span>Connected <span className="mono">{short(wallet.account)}</span> · chain {wallet.chainId}</span>
            : <button onClick={onConnect}>Connect wallet</button>}
          <span className="note">Lookups work without a wallet. A wallet is only needed to renew.</span>
        </div>
        {msg && <p className="err">{msg}</p>}
      </section>

      <section className="panel">
        <h2>Your TLDs</h2>
        <textarea value={list} onChange={(e) => setList(e.target.value)} placeholder={'one per line, e.g.\nqueen\nvault'} />
        <div className="row" style={{ marginTop: 10 }}>
          <button onClick={lookup} disabled={busy || !list.trim()}>{busy ? 'Reading chain…' : 'Check ownership & expiry'}</button>
          <span className="note">The list is kept only in this browser. Checks both Ethereum and Polygon.</span>
        </div>
      </section>

      {rows.length > 0 && (
        <section className="panel">
          <table>
            <thead><tr><th>TLD</th><th>Chain</th><th>Status</th><th>Expires</th><th>Owner</th><th /></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>.{r.name}</td><td>{r.chain === '—' ? '—' : CHAINS[r.chain]?.label}</td>
                  <td><span className={`tag ${r.status}`}>{r.status}</span>{r.error && <div className="err note">{r.error}</div>}</td>
                  <td>{r.status === 'permanent' ? 'never' : r.expiry ? r.expiry.toISOString().slice(0, 10) : '—'}</td>
                  <td className="mono">{r.owner ? `${short(r.owner)}${mine(r) ? ' (you)' : ''}` : '—'}</td>
                  <td>{['active', 'grace'].includes(r.status) && <button className="ghost" onClick={() => setSel(r)}>Renew…</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {sel && <RenewPanel row={sel} wallet={wallet} onConnect={onConnect} onClose={() => setSel(null)} />}
    </main>
  );
}

function RenewPanel({ row, wallet, onConnect, onClose }) {
  const chain = CHAINS[row.chain];
  const [years, setYears] = useState(1);
  const [quote, setQuote] = useState(null);
  const [ws, setWs] = useState(null);
  const [sim, setSim] = useState(null);
  const [unlimited, setUnlimited] = useState(false);
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');
  const [tx, setTx] = useState(null);

  const onRightChain = wallet && wallet.chainId === chain.chainId;
  useEffect(() => { setQuote(null); setSim(null); quoteRenewal(row.chain, row.name, years).then(setQuote).catch((e) => setErr(e.message)); }, [row, years]);
  const refreshWs = () => wallet && walletState(row.chain, wallet.account).then(setWs).catch(() => {});
  useEffect(() => { refreshWs(); }, [wallet, row]); // eslint-disable-line

  const enough = quote && ws && ws.balance.gte(quote.fee);
  const approved = quote && ws && ws.allowance.gte(quote.fee);
  const payerIsOwner = wallet && row.owner && wallet.account.toLowerCase() === row.owner.toLowerCase();

  async function doApprove() {
    setErr(''); setStatus('Waiting for wallet…');
    try {
      const amt = unlimited ? ethers.constants.MaxUint256 : quote.fee;
      const t = await approveDweb(row.chain, wallet.signer, amt);
      setStatus('Approval pending…'); await t.wait(1); setStatus('Approved.'); refreshWs();
    } catch (e) { setErr(e?.reason || e.message); setStatus(''); }
  }
  async function doSimulate() {
    setErr(''); setSim(null); setStatus('Simulating against the live contract…');
    const s = await simulateRenewal(row.chain, wallet.signer, row.name, years);
    setSim(s); setStatus('');
  }
  async function doSend() {
    setErr(''); setStatus('Waiting for wallet…');
    try {
      const t = await sendRenewal(row.chain, wallet.signer, sim);
      setTx(t.hash); setStatus('Renewal pending…'); await t.wait(1); setStatus('Renewed. Re-run the ownership check to see the new expiry.');
    } catch (e) { setErr(e?.reason || e.message); setStatus(''); }
  }

  return (
    <section className="panel">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2>Renew .{row.name} on {chain.label}</h2><button className="ghost" onClick={onClose}>Close</button>
      </div>
      {!wallet && <button onClick={onConnect}>Connect wallet to renew</button>}
      {wallet && !onRightChain && <div className="row"><span className="warnbox">Wallet is on a different network.</span><button onClick={() => switchChain(row.chain).then(() => window.location.reload())}>Switch to {chain.label}</button></div>}
      {wallet && onRightChain && (<>
        <div className="row">
          <label>Years <select value={years} onChange={(e) => setYears(+e.target.value)}>{[1, 2, 3, 4, 5].map((y) => <option key={y}>{y}</option>)}</select></label>
          {quote && <span>Price <b>{formatDweb(quote.price)} DWEB</b> · max authorised <b>{formatDweb(quote.fee)}</b> (+10% buffer, unused portion is not charged by the SDK convention — verify in simulation)</span>}
        </div>
        {ws && <p className="note">Your DWEB: {formatDweb(ws.balance)} · allowance to controller: {formatDweb(ws.allowance)} · {chain.nativeSymbol} for gas: {Number(ethers.utils.formatEther(ws.native)).toFixed(4)}</p>}
        {!payerIsOwner && <p className="warnbox">Connected wallet is not the TLD owner. Renewals can be paid from another wallet, but the TLD stays with {short(row.owner)}.</p>}
        {ws && quote && !enough && <p className="err">Not enough DWEB in this wallet for the quoted fee.</p>}
        <div className="row" style={{ marginTop: 10 }}>
          {!approved && <>
            <label className="note"><input type="checkbox" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} /> unlimited approval (default: exact amount only)</label>
            <button onClick={doApprove} disabled={!quote || !enough}>1. Approve DWEB</button>
          </>}
          <button onClick={doSimulate} disabled={!quote || !approved || !enough}>{approved ? '2. Simulate renewal (no signing)' : '2. Simulate (after approval)'}</button>
          <button onClick={doSend} disabled={!sim?.ok}>3. Send renewal</button>
        </div>
        {sim && (sim.ok
          ? <p className="good">Simulation passed. Estimated gas {sim.gas.toString()}. Safe to send.</p>
          : <p className="err">Simulation failed — nothing was sent. Contract said: {sim.error}</p>)}
        {status && <p className="note">{status}</p>}
        {err && <p className="err">{err}</p>}
        {tx && <p><a href={`${chain.explorer}/tx/${tx}`} target="_blank" rel="noreferrer">View transaction</a></p>}
      </>)}
    </section>
  );
}
