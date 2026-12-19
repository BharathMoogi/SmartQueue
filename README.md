# SmartQueue

A real-time virtual queue management system built with the MERN stack and Socket.IO. SmartQueue replaces physical waiting lines with digital tickets, live position tracking, estimated waiting times, and role-based staff/admin dashboards—built entirely with free, open-source tools (₹0 budget).

---

## Problem Statement & Solution

**Problem:** Physical queues in clinics, banks, and service desks create crowding, uncertainty around wait times, and manual coordination overhead for staff.

**Solution:** SmartQueue lets visitors join queues digitally as guests (no account required), receive a unique sequential ticket number, and track their live position and estimated wait time in real time. Staff and admins authenticate with JWT-based role permissions to call the next customer, complete or mark no-shows, pause/resume/close queues, and monitor operational metrics.

---

## Main Features

- **Guest Customer Flow:** Browse open queues, view live waiting counts and currently serving tickets, join as a guest (name required, mobile optional), track ticket position and estimated wait time in real time, and cancel using a one-time in-memory cancellation token.
- **Staff Console:** Select queues, view live waiting count and currently serving ticket, call the next customer, mark tickets as `completed` or `no_show`, and pause/resume queues.
- **Admin Console:** Create new queues (name, description, prefix, average service time), monitor all queues, pause/resume/close queues (with confirmation before closing), and view operational metrics (`waiting`, `serving`, `completed`, `no_show`).
- **Real-Time Sync:** Queue-specific Socket.IO rooms (`queue:<queueId>`) broadcast safe, minimal snapshots whenever tickets or queue states change.
- **Concurrency & Security:** Atomic sequence generation, partial unique indexes (standalone MongoDB safe) ensuring at most one `serving` ticket per queue and preventing duplicate active joins, bcrypt password hashing, JWT authentication, and RBAC enforced on the backend.

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Database** | MongoDB Community (local) or MongoDB Atlas M0 (free tier) |
| **Backend** | Node.js, Express, Mongoose, Socket.IO |
| **Validation & Auth** | Zod, `jsonwebtoken`, `bcryptjs` |
| **Frontend** | React, Vite, React Router, Tailwind CSS v4, Axios, `socket.io-client` |
| **Testing** | Vitest, Supertest, `mongodb-memory-server` |

---

## Architecture Overview

- **Monorepo Layout:** Separate `server/` (REST API + Socket.IO) and `client/` (React SPA) directories.
- **Layered Backend:** `routes` → `middleware` (auth/RBAC/validation) → `controllers` → `services` (business logic & atomic MongoDB operations) → `models` (Mongoose schemas).
- **REST as Source of Truth:** All mutations happen over REST endpoints and emit `queue:updated` via Socket.IO **only after** the database update succeeds.
- **App Factory Pattern:** `server/src/app.js` exports the Express app separately from `server/src/server.js` (HTTP + Socket.IO entry point) for clean automated testing.

---

## Project Folder Structure

```text
SmartQueue/
├── client/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── api/            # Axios client, auth, queues, Socket.IO client
│       ├── components/     # Layout, ProtectedRoute
│       ├── context/        # AuthContext
│       ├── hooks/          # useQueueSocket
│       ├── pages/          # Home, Queues, QueueDetail, TicketTracking, Login, Register, StaffDashboard, AdminDashboard
│       ├── utils/          # cancelTokenStore (in-memory only)
│       ├── App.jsx
│       ├── index.css
│       └── main.jsx
├── server/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── config/         # env validation, MongoDB connection
│   │   ├── controllers/    # auth, queue, ticket HTTP handlers
│   │   ├── middleware/     # auth/RBAC, Zod validate, error handler
│   │   ├── models/         # User, Queue, Ticket
│   │   ├── routes/         # health, auth, queue, ticket
│   │   ├── services/       # auth, queue, ticket business logic
│   │   ├── socket/         # Socket.IO rooms & safe snapshot emitter
│   │   ├── validators/     # Zod schemas
│   │   ├── app.js
│   │   └── server.js
│   └── tests/              # health, auth, queue-ticket, socket integration tests
├── .gitignore
└── README.md
```

---

## Prerequisites

- **Node.js** v20+ (verified with `v24.15.0`)
- **npm** v10+ (verified with `11.12.1`)
- **Git** (verified with `2.54.0.windows.1`)
- **MongoDB** (either local MongoDB Community Edition or a free MongoDB Atlas M0 cluster)

---

## Local Installation & Setup

1. **Install dependencies:**
   ```bash
   npm --prefix server install
   npm --prefix client install
   ```

2. **Configure environment variables:**
   - Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` and a strong random `JWT_SECRET`.
   - Copy `client/.env.example` to `client/.env` (defaults point to `http://localhost:5000`).

3. **Run the backend and frontend (two terminals):**
   ```bash
   # Terminal 1 — Backend (http://localhost:5000)
   npm --prefix server run dev

   # Terminal 2 — Frontend (http://localhost:5173)
   npm --prefix client run dev
   ```

4. **Production build (frontend):**
   ```bash
   npm --prefix client run build
   ```

---

## Environment Variable Configuration

### Backend (`server/.env`)
| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `5000` | HTTP server port |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `MONGODB_URI` | **Yes** | — | Local MongoDB or Atlas M0 connection string |
| `JWT_SECRET` | **Yes** | — | Secret key used to sign/verify JWTs |
| `JWT_EXPIRES_IN` | No | `7d` | JWT expiration duration |
| `CLIENT_URL` | No | `http://localhost:5173` | Allowed CORS origin for REST & Socket.IO |

### Frontend (`client/.env`)
| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `VITE_API_URL` | No | `http://localhost:5000/api` | Backend REST API base URL |
| `VITE_SOCKET_URL` | No | `http://localhost:5000` | Backend Socket.IO server URL |

---

## API Endpoint Overview

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server health and DB status |
| `POST` | `/api/auth/register` | Public | Register a `customer` account |
| `POST` | `/api/auth/login` | Public | Log in and receive JWT |
| `GET` | `/api/auth/me` | Authenticated | Get current user profile |
| `GET` | `/api/queues` | Public | List queues with `waitingCount` & `currentlyServing` |
| `GET` | `/api/queues/metrics` | `admin` | Aggregated ticket counts by status |
| `GET` | `/api/queues/:id` | Public | Get queue details |
| `POST` | `/api/queues` | `admin` | Create a queue |
| `PATCH` | `/api/queues/:id/pause` | `staff`, `admin` | Pause an open queue |
| `PATCH` | `/api/queues/:id/resume` | `staff`, `admin` | Resume a paused queue |
| `PATCH` | `/api/queues/:id/close` | `admin` | Permanently close a queue |
| `POST` | `/api/queues/:id/join` | Public / Optional JWT | Join an open queue (returns one-time `cancelToken` for guests) |
| `POST` | `/api/queues/:id/call-next` | `staff`, `admin` | Atomically call the next waiting ticket |
| `GET` | `/api/tickets/:id` | Public | Get safe ticket details |
| `GET` | `/api/tickets/:id/position` | Public | Get position and estimated wait time |
| `PATCH` | `/api/tickets/:id/cancel` | Owner / Guest token / Staff / Admin | Cancel a `waiting` ticket |
| `PATCH` | `/api/tickets/:id/complete` | `staff`, `admin` | Mark a `serving` ticket as `completed` |
| `PATCH` | `/api/tickets/:id/no-show` | `staff`, `admin` | Mark a `serving` ticket as `no_show` |

---

## Authentication & Role Permissions

- **Guest Customers:** No registration required to join queues. Receive a one-time `cancelToken` on join, stored **in memory only** on the frontend and sent via the `x-cancel-token` header on cancellation.
- **Registered Customers (`customer`):** Created via `POST /api/auth/register`. Public registration always assigns `customer` regardless of request payload.
- **Staff (`staff`):** Can pause/resume queues, call next, complete tickets, and mark no-shows. Blocked (`403`) from creating/closing queues and admin metrics.
- **Admins (`admin`):** Full queue management permissions including queue creation, closing, and viewing operational metrics.

---

## Database Models

- **`User`**: `name`, normalized unique `email`, `passwordHash` (`select: false`), `role` (`customer` | `staff` | `admin`).
- **`Queue`**: `name`, `description`, uppercase `prefix`, `status` (`open` | `paused` | `closed`), `avgServiceTimeSec`, `lastTicketSeq` (atomic counter), `createdBy` (ref `User`).
- **`Ticket`**: `queueId` (ref `Queue`), `ticketNumber`, `seq`, `customerName`, optional `customerMobile`, optional `customerId` (ref `User`), `cancelTokenHash` (`select: false`), `status` (`waiting` | `serving` | `completed` | `cancelled` | `no_show`), `joinedAt`, `calledAt`, `completedAt`.
  - Unique index `{ queueId, seq }` guarantees sequential non-duplicate ticket numbers.
  - Partial unique index `{ queueId }` (`status: 'serving'`) enforces at most one serving ticket per queue.
  - Partial unique indexes on `{ queueId, customerMobile }` and `{ queueId, customerId }` (`status ∈ ['waiting', 'serving']`) prevent duplicate active joins without blocking guests who omit mobile numbers.

---

## Real-Time Socket.IO Workflow

- **Client → Server:** `queue:join` (`{ queueId }`) and `queue:leave` (`{ queueId }`). Both validate ObjectId format and queue existence.
- **Server → Client:** `queue:updated` emitted to room `queue:<queueId>` with `{ event, queue, timestamp }`.
- **Safety:** `queue` contains only public fields (`id`, `name`, `prefix`, `status`, `avgServiceTimeSec`, `waitingCount`, `currentlyServing`)—never `customerMobile`, `cancelToken`, `cancelTokenHash`, `customerId`, or `passwordHash`.

---

## Testing Instructions & Actual Results

```bash
npm --prefix server test
```

Latest verified results (two consecutive runs):
- **Run 1:** `4 passed (4)` test files, **`24 passed (24)`** tests (`health.test.js`, `auth.test.js`, `queue-ticket.test.js`, `socket.test.js`).
- **Run 2:** `4 passed (4)` test files, **`24 passed (24)`** tests.
- **Frontend Production Build (`npm --prefix client run build`):** Passed cleanly (`129 modules transformed`).

---

## Screenshots

### Landing Page
<img src="screenshots/Screenshot%202026-12-19%20112627.png" alt="SmartQueue Landing Page" width="750" />

### Available Queues
<img src="screenshots/Screenshot%202026-12-19%20112706.png" alt="SmartQueue Available Queues" width="750" />

### Customer Ticket Tracking
<img src="screenshots/Screenshot%202026-12-19%20112723.png" alt="SmartQueue Customer Ticket Tracking" width="750" />

### Staff / Admin Console
<img src="screenshots/Screenshot%202026-12-19%20112746.png" alt="SmartQueue Staff and Admin Console" width="750" />

---

## Demo Deployment

Not deployed yet. The project is configured for ₹0 free-tier deployment (e.g., Vercel/Netlify for `client/`, Render/Koyeb for `server/`, and MongoDB Atlas M0 for the database) when ready.

---

## Known Limitations

- **Per-staff queue assignment** is not implemented yet; any `staff` user can operate any queue.
- **Guest cancellation token persistence:** Intentionally kept in memory only, so refreshing the browser tab on `/tickets/:ticketId` clears the guest's cancellation token.
- **Socket.IO scaling:** Uses the default in-memory adapter (suitable for a single server instance).
- **Frontend automated tests:** Not yet configured (only backend integration tests and frontend production build verification are currently set up).
- **Mongoose warning:** `{ new: true }` in `findOneAndUpdate()` logs a deprecation warning in favor of `{ returnDocument: 'after' }`.

---

## AI-Assisted Development Experience

- **Antigravity-Assisted Development:** SmartQueue was built incrementally across Phases 0–8 with architecture planning, atomic concurrency guards, RBAC middleware, Socket.IO real-time sync, React + Tailwind UI, automated tests, and security/edge-case reviews performed step-by-step.
- **Code0 Activities:** Code0 was used for read-only repository exploration, workflow tracing, and developer experience analysis (documented below). Code0 did not modify, generate, test, or fix application code.

---

## Code0 Repository Exploration & Developer Experience Analysis

### 1. Repository Architecture Exploration
- **Objective:** Map the monorepo structure, separation of concerns, and entry points across backend and frontend.
- **Areas & File Paths Explored:** `server/src/app.js`, `server/src/server.js`, `server/src/routes/`, `server/src/controllers/`, `server/src/services/`, `server/src/models/`, `client/src/App.jsx`, `client/src/pages/`, `client/src/api/`.
- **Key Findings:** Clear separation between `app.js` (Express app factory) and `server.js` (HTTP + Socket.IO lifecycle), layered backend (`routes` → `middleware` → `controllers` → `services` → `models`), and modular React SPA pages.
- **Developer Insight:** Keeping `app.js` independent of `server.js` makes Supertest integration testing straightforward without binding network ports.

### 2. Customer Queue-Joining Workflow Analysis
- **Objective:** Trace the end-to-end guest queue-joining flow from UI form submission to MongoDB persistence and cancellation token handling.
- **Areas & File Paths Explored:** `client/src/pages/QueueDetailPage.jsx`, `client/src/pages/TicketTrackingPage.jsx`, `client/src/utils/cancelTokenStore.js`, `server/src/validators/queue.validator.js`, `server/src/services/ticket.service.js`, `server/src/models/Ticket.js`.
- **Key Findings:** Guests join with a required name and optional mobile number; `joinQueue` atomically increments `Queue.lastTicketSeq` via `findOneAndUpdate`, creates the `Ticket`, hashes a one-time `cancelToken` into `cancelTokenHash`, and returns the raw token once to be held in memory (`cancelTokenStore.js`).
- **Developer Insight:** Partial unique indexes on `{ queueId, customerMobile }` and `{ queueId, customerId }` prevent duplicate active joins without blocking guests who omit mobile numbers.

<img src="screenshots/code0/02-customer-joining-workflow.png" alt="Code0 Customer Queue-Joining Workflow Analysis" width="750" />

### 3. Real-Time Socket.IO Workflow Analysis
- **Objective:** Inspect how Socket.IO rooms, event broadcasts, and frontend subscriptions stay synchronized with REST mutations.
- **Areas & File Paths Explored:** `server/src/socket/index.js`, `server/src/services/queue.service.js`, `server/src/services/ticket.service.js`, `client/src/api/socket.js`, `client/src/hooks/useQueueSocket.js`.
- **Key Findings:** Clients subscribe to `queue:<queueId>` rooms; `queue:join` validates ObjectId format and queue existence; services emit `queue:updated` with a public-safe snapshot only after DB writes succeed; `useQueueSocket` cleans up listeners and leaves the room on unmount.
- **Developer Insight:** Using REST as the single source of truth and Socket.IO purely for invalidation/snapshot delivery keeps state consistent.

<img src="screenshots/code0/03-socketio-workflow.png" alt="Code0 Real-Time Socket.IO Workflow Analysis" width="750" />

### 4. Authentication and Role-Based Access Control Analysis
- **Objective:** Verify JWT handling, password storage, public registration boundaries, and backend/frontend RBAC enforcement.
- **Areas & File Paths Explored:** `server/src/models/User.js`, `server/src/services/auth.service.js`, `server/src/middleware/auth.js`, `server/src/routes/queue.routes.js`, `server/src/routes/ticket.routes.js`, `client/src/context/AuthContext.jsx`, `client/src/components/ProtectedRoute.jsx`, `client/src/api/client.js`.
- **Key Findings:** Passwords are hashed with `bcryptjs` (`passwordHash` has `select: false`); public registration hardcodes `role: 'customer'`; `authenticate` and `authorize(...)` enforce `staff`/`admin` permissions on the backend; Axios clears stored JWTs on `401` responses.
- **Developer Insight:** Backend middleware remains the authoritative security boundary, with `ProtectedRoute` providing matching UX guards on the frontend.

<img src="screenshots/code0/04-authentication-rbac.png" alt="Code0 Authentication and RBAC Analysis" width="750" />

### 5. Developer Experience and Maintainability Review
- **Objective:** Identify structural improvements to strengthen reliability, testability, and long-term maintainability.
- **Areas & File Paths Explored:** `server/src/services/`, `server/src/socket/index.js`, `server/src/models/`, `client/src/api/`, `client/package.json`.
- **Key Findings & Recommended Improvements:**
  - **High:** Atomic ticket sequence allocation and creation (ensure sequence increment and ticket creation cannot drift if ticket insertion fails).
  - **High:** Decouple business operations from Socket.IO (emit domain events or use an event bus rather than calling `emitQueueUpdated` directly inside service functions).
  - **Medium:** Centralize queue snapshots and statistics (share one helper between `queue.service.js` and `socket/index.js` instead of duplicating `waitingCount` / `currentlyServing` queries).
  - **High:** Introduce frontend testing infrastructure (add Vitest + React Testing Library for critical customer, staff, and admin UI flows).
  - **Medium:** Centralize API contracts and role definitions (share route/role constants so frontend and backend stay aligned).

<img src="screenshots/code0/05a-maintainability-findings.png" alt="Code0 Maintainability Findings" width="750" />

<img src="screenshots/code0/05b-maintainability-recommendations.png" alt="Code0 Maintainability Recommendations" width="750" />
