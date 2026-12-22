# OpenRide Community Lab

An original, open-source ride-negotiation sandbox inspired by community-owned and zero-commission marketplaces. It is a **simulation only**, not a passenger transportation service. No money, real addresses, identity documents, GPS or private contact information are collected or required.

## Quick start

Use Node.js 24 or later (built-in HTTP, SQLite and Fetch; no dependencies to install).

```sh
npm test
npm start
```

Open http://127.0.0.1:3000. The first visit selects the fictional rider Maya. Use **Switch persona** or the Rider / Driver / Operator tabs. In another browser tab, switch to Sam or Jordan and quote a request; the rider sees updates immediately. Accept a quote, switch to the chosen driver, and start and complete the simulated trip.

- English / Chinese interface; responsive phone and desktop layouts.
- Local SQLite persistence (default: `data/openride.sqlite`).
- Real multi-tab/multi-client update stream (SSE); no external providers.
- Rider-specified budget, driver-set quotes, quote revision, accept/cancel/start/complete.
- Fictional approval, categorized reports, operator audit events, and simulation/hold gate.
- All roles deliberately use test personas with no real authentication.

**This release cannot activate real, paid rides.** It deliberately accepts only six fictional zone labels, no real addresses or location data, and has no payment functionality.

### Environment variables

| Name | Default | Purpose |
|---|---|---|
| HOST | 127.0.0.1 | Bind address; keep local for initial testing |
| PORT | 3000 | HTTP port |
| DB_PATH | data/openride.sqlite | SQLite file |

To reset the local demo, stop the server and remove the `data/openride.sqlite` database and its accompanying SQLite sidecar files, if you no longer need its contents. Start again to reseed. To test multi-client behavior locally, use separate tabs and explicitly switch personas.

## Docker

```sh
docker build -t openride-lab .
docker run --rm -p 127.0.0.1:3000:3000 -v openride-demo:/app/data openride-lab
```

This binds to loopback on your host. Do not expose the shared personas or operator controls on a public internet deployment. Use an access-controlled staging environment if collaborators need to test it remotely.

## Tests

```sh
npm run check
npm test
```

The automated tests exercise login, role visibility, validation, live update delivery, multiple bids, stale-price handling, concurrent acceptance, state transitions, driver approval, reporting, holding the market, and database restart. They use temporary databases.

## Architecture

```
responsive HTML / JavaScript UI
  | REST JSON + authorization header
  | authenticated SSE invalidation notifications
Node HTTP server
  | role & request validation
  | SQLite transactions / atomic state updates
local SQLite
```

The server is intentionally dependency-free for a reproducible MVP. It does not implement distributed production scheduling, real identity verification, routing or commercial transportation operations. See [ROADMAP](docs/ROADMAP.md) and [SAFETY](docs/SAFETY.md).

## Contributing

Keep this branch simulation-only. Start with a failing test for bug fixes, avoid using actual user information in fixtures, and document security/privacy implications. No credentials or generated databases should be committed. The project is licensed under Apache-2.0; it is independently written and is not affiliated with Empower or LibreTaxi.

## 中文

OpenRide 是一个开源的出行议价和撮合**模拟实验室**。运行 `npm start` 后可在手机尺寸或桌面浏览器中测试两端交互；切换到司机身份报价，乘客接受，司机执行模拟行程。使用虚构区域、身份，不处理真实费用、地址或身份资料。正式运营需要单独完成许可、商业保险、隐私安全和真实身份审核；详见路线图。
