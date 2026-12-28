import { Address, beginCell, WalletContractV5R1 } from '@ton/ton';

/** Himoya qutisi: o'sha 24 so'z, boshqa subwallet raqami. server/ton.ts va server/rescue.ts bir xil hisoblashi SHART. */
export const makeBox = (publicKey: Buffer, n: number) => WalletContractV5R1.create({ publicKey, walletId: { networkGlobalId: -239, context: { walletVersion: 'v5r1', workchain: 0, subwalletNumber: n } } });
/** NFT o'tkazish buyrug'i (TEP-62); ortgan TON excessTo ga qaytadi */
export const nftBody = (to: Address, excessTo: Address) => beginCell().storeUint(0x5fcc3d14, 32).storeUint(BigInt(Date.now()), 64).storeAddress(to).storeAddress(excessTo).storeBit(0).storeCoins(0n).storeBit(0).endCell();
