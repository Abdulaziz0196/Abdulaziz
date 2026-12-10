# MyPay

Wallet, linked cards and **pay later** ("Keyin to'la"): pay now, repay within 10 days with no interest;
after that interest is charged per overdue day. Zero npm dependencies (Node 22.5+).

```
cd mypay
npm start        # http://localhost:3000
npm test         # 9 tests: interest maths + full API flow
```

> Ishga tushirish: [DEPLOY.md](DEPLOY.md) (o'zbekcha, 5 daqiqa)

## What is real here
- Accounts: phone number + SMS code. Signing in with a new number creates the account (no separate registration).
- Database (SQLite): users, sessions (hashed tokens), OTPs (hashed, 5 attempts, 5 min), ledger, loans, cards.
- Ledger: every money movement is a row; wallet balance is the sum. Transfers between users are atomic.
- Pay later: limit check, 10 days free, then `DAILY_RATE_BP` per overdue day on the unpaid principal,
  capped at `MAX_INTEREST_PCT` of the principal. Payments go to interest first, then principal.
- Card numbers are never stored, only the gateway token and last 4 digits.

## What is NOT real yet (needs outside parties)
| Part | Now | To go live |
|---|---|---|
| SMS | prints the code to the server log (dev also returns it to the page) | Adapter for Eskiz / PlayMobile in `src/providers.js` |
| Cards | `mock` gateway (Luhn check, code `123456`). Refuses to run when `NODE_ENV=production` | Merchant contract with Payme / Click / bank processing, then an adapter with the same 3 methods. Tokenise in the browser so card numbers never reach this server |
| Payouts to Ucell, utilities, etc. | rows in `payouts` with status `queued` | Aggregator/provider API that settles them |
| Real money in the wallet | ledger only | Wallet funds must sit with a licensed bank or payment organisation |
| Pay-later funding | the credit limit is a number | A licensed lender funds it (bank partner or your own MBU licence). Interest rate caps and disclosure rules apply: have a lawyer review `DAILY_RATE_BP` and the text shown to users |
| Credit limit | everyone gets `DEFAULT_CREDIT_LIMIT` | Scoring and KYC (MyID) before giving any limit |

Do not put real users' money through this before the rows above are done.

## Click top-ups (SHOP API)
Set `GATEWAY=click`, `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY`, `BASE_URL` (the public https address of this site).
In merchant.click.uz create a **new** service (kassa) for MyPay and set
`Prepare URL = BASE_URL/click/prepare`, `Complete URL = BASE_URL/click/complete`.
Never reuse a kassa that another site or bot already uses: Click would send its payments here.
The customer pays on my.click.uz, Click calls Prepare and Complete, the wallet is credited once after Complete.
Until a real SMS provider is set, only numbers in `TEST_PHONES` (comma separated) can sign in when the gateway is `click`.

## Config (env vars)
`PORT`, `DB_FILE`, `GRACE_DAYS` (10), `DAILY_RATE_BP` (30 = 0.30%/day), `MAX_INTEREST_PCT` (100),
`DEFAULT_CREDIT_LIMIT` (1 000 000), `SMS_PROVIDER`, `GATEWAY`, `NODE_ENV`.
