# DilMart Driver development application

Isolated synthetic Driver application for local and Android debug use. It is not the customer app and it is not a production Driver release.

```text
node prototypes/driver-app/serve.mjs
```

Open `http://127.0.0.1:4175/`.

Synthetic phone `07701234567` and code `482196`. Device approval and server results are under أدوات التطوير. The loopback development API stores synthetic state in `dev-server/data/state.json`. No production service is called.

## Replacing the development API

The client transport is only `www/src/dev-api.js`. Its origin is `http://127.0.0.1:8787` and the contract name is `dilmart-driver-dev-api/1` under `/dev/driver`. The reducer does not call the network. A future approved Driver backend replaces that module and maps its responses into the existing reducer actions. It must not reuse `X-Dev-Dispatch`, development accounts, or simulation ledger actions. The client must not send `user_id`, `merchant_id`, totals, or price as authority. Production endpoints and credentials are not part of this application.

Android debug id: `com.dilmart.driver.dev`. Do not use the customer id `com.dilmart.store`.
