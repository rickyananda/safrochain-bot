#!/usr/bin/env node
const { DirectSecp256k1HdWallet } = require('@cosmjs/proto-signing');
const { SigningStargateClient, GasPrice } = require('@cosmjs/stargate');

const MNEMONIC = 'dry plug garage autumn door equal drama sea verify sauce holiday present';
const RPC = 'https://rpc.testnet.safrochain.com';
const REST = 'https://rest.testnet.safrochain.com';
const PREFIX = 'addr_safro';

async function main() {
  const count = parseInt(process.argv[2]) || 20;

  const wallet = await DirectSecp256k1HdWallet.fromMnemonic(MNEMONIC, { prefix: PREFIX });
  const [account] = await wallet.getAccounts();

  const client = await SigningStargateClient.connectWithSigner(RPC, wallet, {
    gasPrice: GasPrice.fromString('0.025usaf')
  });

  console.log(`\n═══ Safrochain Daily Activity ═══`);
  console.log(`Wallet: ${account.address}`);
  console.log(`Target: ${count} txs\n`);

  // Get initial balance
  let balance = await client.getAllBalances(account.address);
  const initBal = parseInt(balance[0]?.amount || '0');
  console.log(`Balance: ${initBal / 1e6} SAF\n`);

  let success = 0;
  let fail = 0;

  // 1. Self-transfers
  console.log(`--- Self-Transfers ---`);
  for (let i = 0; i < count; i++) {
    try {
      const result = await client.sendTokens(
        account.address,
        account.address,
        [{ denom: 'usaf', amount: '1' }],
        { amount: [{ denom: 'usaf', amount: '500' }], gas: '100000' }
      );
      console.log(`  ✓ TX ${i+1} ${result.transactionHash?.slice(0, 16)}`);
      success++;
    } catch (e) {
      console.log(`  ✗ TX ${i+1} ${e.message?.slice(0, 60)}`);
      fail++;
    }
  }

  // 2. Delegate to validators (every 5 txs)
  console.log(`\n--- Delegations ---`);
  try {
    const resp = await fetch(`${REST}/cosmos/staking/v1beta1/validators?status=BOND_STATUS_BONDED`);
    const data = await resp.json();
    const vals = data.validators.slice(0, 3);

    for (const val of vals) {
      try {
        const result = await client.delegateTokens(
          account.address,
          val.operator_address,
          { denom: 'usaf', amount: '100000' },
          { amount: [{ denom: 'usaf', amount: '5000' }], gas: '200000' }
        );
        console.log(`  ✓ Delegated to ${val.description?.moniker} ${result.transactionHash?.slice(0, 16)}`);
        success++;
      } catch (e) {
        console.log(`  ✗ Delegate ${val.description?.moniker}: ${e.message?.slice(0, 60)}`);
        fail++;
      }
    }
  } catch (e) {
    console.log(`  ✗ Failed to fetch validators: ${e.message?.slice(0, 60)}`);
  }

  // Final balance
  balance = await client.getAllBalances(account.address);
  const finalBal = parseInt(balance[0]?.amount || '0');
  console.log(`\n═══ Done: ${success} success / ${fail} failed ═══`);
  console.log(`Balance: ${finalBal / 1e6} SAF (used ${(initBal - finalBal) / 1e6} SAF)`);

  await client.disconnect();
}

main().catch(console.error);
