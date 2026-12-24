# HisaabKitab: Group Trip Expense Splitter
[![CI](https://github.com/MZunurainTahir/HisaabKitaabProject-/actions/workflows/ci.yml/badge.svg)](https://github.com/MZunurainTahir/HisaabKitaabProject-/actions)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react) ![Express](https://img.shields.io/badge/Express-4-000000?logo=express) ![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose_8-47A248?logo=mongodb) ![Node.js](https://img.shields.io/badge/Node.js-22+-339933?logo=nodedotjs) ![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite) ![JWT](https://img.shields.io/badge/JWT-Auth-black?logo=jsonwebtokens)

`mern` `expense-splitter` `rest-api` `web-engineering` `nust`

Split trip costs fairly, see who owes whom, and settle up. CS-344 Web Engineering group project, NUST.

**Course instructor:** Dr. Khuram Shehzad

**Live demo:** _add your Render link here_

## Features
- Trips with leader, member and viewer roles
- Expenses in several currencies; equal, exact, percent and share splits
- Balances with debt simplification; payments confirmed by the receiver
- Budget, category and daily summaries; activity log
- CSV trip statement (formula-injection safe) and copyable settle-up message

## Screenshots
![Overview](docs/screenshots/overview.png)
![Balances](docs/screenshots/balances.png)
![Expenses](docs/screenshots/expenses.png)
<img src="docs/screenshots/mobile_overview.png" alt="Mobile view" width="300">

## Quick start
```bash
git clone https://github.com/MZunurainTahir/HisaabKitaabProject-.git
cd HisaabKitaabProject-
npm run install:all
# macOS/Linux, no database needed (set any 32+ character secret)
JWT_SECRET=replace-with-a-long-random-secret-value npm run demo
# Windows PowerShell
$env:JWT_SECRET="replace-with-a-long-random-secret-value"; $env:STORE="memory"; npm run build; npm start
```
Open http://localhost:5000. For persistent data, copy `server/.env.example` to `server/.env`, set `MONGODB_URI` and `JWT_SECRET`, then run `npm run build && npm start`. Demo data: `npm run seed`, or load the demo trip in the app.

## Tests
`npm test` (the MongoDB integration suite may be skipped where no MongoDB binary is available).

## Structure
`client/` React app · `server/` Express API, business rules, tests · `docs/` report and team evidence · `render.yaml` deployment blueprint

## API
All trip routes need `Authorization: Bearer <token>`.

| Method | Path |
|---|---|
| GET | `/api/health` |
| GET | `/api/docs` |
| POST | `/api/auth/register` |
| POST | `/api/auth/login` |
| GET | `/api/auth/me` |
| GET | `/api/trips` |
| POST | `/api/trips` |
| GET | `/api/trips/:tripId` |
| PATCH | `/api/trips/:tripId` |
| DELETE | `/api/trips/:tripId` |
| POST | `/api/trips/:tripId/members` |
| PATCH | `/api/trips/:tripId/members/:memberId` |
| DELETE | `/api/trips/:tripId/members/:memberId` |
| GET | `/api/trips/:tripId/expenses` |
| POST | `/api/trips/:tripId/expenses` |
| GET | `/api/trips/:tripId/expenses/:expenseId` |
| PUT | `/api/trips/:tripId/expenses/:expenseId` |
| DELETE | `/api/trips/:tripId/expenses/:expenseId` |
| POST | `/api/trips/:tripId/expenses/:expenseId/restore` |
| POST | `/api/trips/:tripId/expenses/:expenseId/repeat` |
| GET | `/api/trips/:tripId/summary` |
| GET | `/api/trips/:tripId/export.csv` |
| GET | `/api/trips/:tripId/settle-message` |
| GET | `/api/trips/:tripId/settlements` |
| POST | `/api/trips/:tripId/settlements` |
| POST | `/api/trips/:tripId/settlements/:settlementId/confirm` |
| POST | `/api/trips/:tripId/settlements/:settlementId/reject` |
| GET | `/api/trips/:tripId/activity` |
| DELETE | `/api/trips/:tripId/activity` |

## Team
| Member | CMS | Responsibilities |
|---|---|---|
| Muhammad Zun U Rain Tahir (**Team Lead**) | 527352 | Architecture, REST API, authentication, integration, code review, repository and deployment |
| Ehsan Ullah Jamshed | 506935 | MongoDB models, money and settlement rules, CSV export, automated tests, defect tracking |
| Taha Hassnain Shah | 501857 | React screens, responsive and accessible UI, settle-up sharing, documentation, demo |

## Credits
AI assistance disclosure: an AI assistant (Claude, by Anthropic) was used to add the statement export and settle-up message, their tests, the CI workflow and footer update, capture screenshots and measurements, and draft this documentation. The team must review and understand all of it. The base application is Muhammad Zun U Rain Tahir's CS-344 Assignment 3; third-party libraries are listed in the package.json files.
