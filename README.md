# Mini Store — Practical System Design in Node.js

A hands-on backend system built incrementally from scratch in **Node.js (without Docker)** to implement and verify core System Design concepts: RESTful APIs, relational transactions, horizontal scaling, distributed caching & rate limiting, multi-protocol communication (GraphQL, WebSockets, Message Queues, gRPC), and defense-in-depth security.

---

## Architecture Overview

```text
                        [Client / Browser / API Consumer]
                                       │
                                       ▼
                        [Custom Load Balancer :3000]
                         (Round Robin + Health Checks)
                       ╱               │               ╲
                      ▼                ▼                ▼
                [API :3001]       [API :3002]      [API :3003]
                (REST, GraphQL, WebSockets, JWT/RBAC, Helmet/CORS)
                   │     ╲             │             ╱     │
                   │      ▼            ▼            ▼      │
                   │   [Central State Server :4000]        │
                   │   (In-Memory Cache + Atomic RateLimit)│
                   │                                       │
                   ├─────────────► [gRPC Inventory :50051] │
                   │               (HTTP/2 + Protobuf)     │
                   ▼                                       ▼
                     [SQLite Database (store.db - WAL)]
                       ▲                            │
                       │ (Jobs Table / Outbox)      │
                       └──── [Background Worker] ───┘
                             (ACK, Retry, DLQ, Idempotency)
```

---

## Implemented System Design Concepts

- **REST API & Clean Architecture:** Layered structure (`Routes -> Controllers -> Services`), URI versioning (`/api/v1`), strict input validation, filtering, whitelisted sorting, and pagination.
- **Data Persistence & Consistency:** Native Node.js SQLite (`node:sqlite`) in WAL mode with ACID transactions and atomic stock updates (`WHERE stock >= ?`) to prevent overselling.
- **Horizontal Scaling & Load Balancing:** Custom HTTP Load Balancer (`src/load-balancer.js`) implementing Round Robin distribution, active health checks (`/health`), automatic failover/recovery, and `X-Forwarded-For` IP forwarding.
- **Distributed State (Mini Redis):** Standalone in-memory state server (`src/state-server.js`) solving horizontal scaling inconsistencies:
  - **Cache-Aside** with TTL and post-commit invalidation.
  - **Atomic Sliding Window Rate Limiting** shared across all API instances.
  - **Fail-Open Resilience** with short timeouts (`200ms`) so API reads degrade gracefully to SQLite if the state server goes down.
- **Multi-Protocol Communication:**
  - **GraphQL (`/graphql`):** Flexible nested queries (`products` + `reviews`) with context-based authentication and rate limiting.
  - **WebSockets (`/ws`):** Real-time order status subscriptions (`PENDING -> PROCESSING -> SHIPPED`).
  - **Message Queue & Background Worker (`src/worker.js`):** Durable SQLite-backed job queue using the Transactional Outbox pattern, supporting `ACK`, retries, Dead Letter Queue (`DEAD_LETTER`), and idempotency checks.
  - **gRPC Microservice (`src/grpc/`):** Standalone Inventory service over HTTP/2 + Protocol Buffers (`inventory.proto`) with client deadlines and gRPC-to-HTTP error code translation.
- **Defense-in-Depth Security:**
  - **AuthN & AuthZ:** `bcryptjs` password hashing, stateless JWT Bearer tokens, RBAC (`admin`, `customer`, `system`), and order resource ownership checks.
  - **Service-to-Service Auth:** Internal API key validated via `crypto.timingSafeEqual` (SHA-256) with least-privilege route scoping.
  - **API Hardening:** Global & strict login rate limiters, whitelisted CORS, `helmet` security headers, parameterized SQL queries (SQLi prevention), and HTML-escaping sanitization (Stored XSS prevention).

---

## Tech Stack

- **Runtime:** Node.js (v22.5+ required for native `node:sqlite`)
- **Core Libraries:** `express`, `graphql`, `graphql-http`, `ws`, `@grpc/grpc-js`, `@grpc/proto-loader`, `jsonwebtoken`, `bcryptjs`, `cors`, `helmet`

---

## Project Structure

```text
src/
├── cache/              # Centralized cache client (Fail-Open)
├── controllers/        # HTTP request/response handling & validation
├── db/                 # SQLite schema, WAL setup, migrations & seed data
├── graphql/            # GraphQL schema & resolvers
├── grpc/               # inventory.proto, gRPC server (:50051) & client
├── middlewares/        # JWT/Internal Auth, RBAC, Distributed Rate Limiter
├── queue/              # SQLite-backed FIFO job queue (enqueue, claim, ack, fail)
├── realtime/           # WebSocket server & order subscription manager
├── routes/             # Express route definitions
├── services/           # Business logic & SQLite transactions
├── utils/              # XSS input sanitizer
├── load-balancer.js    # Custom Round Robin LB with health checks (:3000)
├── server.js           # Main API server (Express + GraphQL + WS)
├── state-server.js     # Centralized in-memory Cache & Rate Limit server (:4000)
└── worker.js           # Asynchronous order fulfillment worker
```

---

## Getting Started

### 1. Install Dependencies

```powershell
npm install
```

### 2. Run in Single-Instance Mode (Quick Start)

Start the core API server (runs with Fail-Open fallback if the state server is not running):

```powershell
node src/server.js
```

To enable all auxiliary services, run each in a separate terminal:

```powershell
node src/state-server.js            # Central Cache & Rate Limiter (:4000)
node src/worker.js                  # Background Queue Worker
node src/grpc/inventory.server.js   # gRPC Inventory Microservice (:50051)
```

### 3. Run in Horizontally Scaled Mode (3 API Servers + Load Balancer)

Open separate PowerShell terminals and start in this order:

```powershell
# Terminal 1: Central State Server
node src/state-server.js

# Terminals 2, 3, 4: Three API Server Instances
$env:PORT=3001; node src/server.js
$env:PORT=3002; node src/server.js
$env:PORT=3003; node src/server.js

# Terminal 5: Load Balancer (entry point on http://localhost:3000)
node src/load-balancer.js
```

---

## Key Endpoints

| Protocol / Method | Endpoint                                      | Auth / Role                | Description                                 |
| :---------------- | :-------------------------------------------- | :------------------------- | :------------------------------------------ |
| `GET`             | `/health`                                     | Public                     | Health check & server port info             |
| `POST`            | `/api/v1/auth/register`                       | Public                     | Register a new `customer` account           |
| `POST`            | `/api/v1/auth/login`                          | Public (5 req/min)         | Authenticate & receive JWT                  |
| `GET`             | `/api/v1/products`                            | Public                     | List products (filter, sort, paginate)      |
| `GET`             | `/api/v1/products/:id`                        | Public                     | Get product (Cache-Aside, `X-Cache` header) |
| `POST`            | `/api/v1/products`                            | `admin`                    | Create a new product                        |
| `GET`             | `/api/v1/products/:id/stock-check?quantity=1` | Public                     | Check stock via gRPC Inventory service      |
| `GET` / `POST`    | `/api/v1/products/:id/reviews`                | Public / Auth              | Read or create sanitized product reviews    |
| `POST`            | `/api/v1/orders`                              | Authenticated              | Atomic checkout + enqueue background job    |
| `GET`             | `/api/v1/orders/:id`                          | Owner / `admin` / `system` | Get order details                           |
| `PATCH`           | `/api/v1/orders/:id/status`                   | `admin` / `system`         | Update order status & broadcast via WS      |
| `POST`            | `/graphql`                                    | Public / Auth (mutations)  | GraphQL queries & authenticated mutations   |
| `WS`              | `ws://localhost:3000/ws`                      | Public                     | Subscribe to live order status updates      |

**Default Dev Admin Credentials (auto-seeded):** `admin@ministore.com` / `Admin123!`

---

## Known Limitations & Production Trade-offs

This repository is designed as a local architectural study rather than a production deployment. Notable intentional trade-offs include:

- **Single Points of Failure:** Running on a single machine with one SQLite file (`store.db`), one Load Balancer process, and one State Server process. Production requires a managed RDBMS (e.g., PostgreSQL with replication), a cloud Load Balancer, and a Redis cluster.
- **Mini State Server vs. Redis:** `src/state-server.js` communicates over HTTP/JSON for zero-dependency local testing and lacks automatic eviction for stale rate-limit keys. Production should replace it with Redis (RESP protocol + Lua scripts + key TTLs).
- **Queue Visibility Timeout:** If `worker.js` crashes mid-job, the job remains in `PROCESSING` state; production brokers (RabbitMQ / SQS) handle this via visibility timeouts and heartbeats.
- **Secrets & Transport Security:** Fallback secrets (`JWT_SECRET`, `INTERNAL_API_KEY`) and insecure local gRPC/HTTP bindings are for local development only. Production requires environment-injected secrets, HTTPS/TLS termination, and mTLS or short-lived tokens for internal services.
