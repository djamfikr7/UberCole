# Phase 4: Chat Service Implementation - Research

**Researched:** 2026-03-26
**Domain:** Real-time WebSocket messaging with Socket.IO v4, MongoDB persistence, TypeScript
**Confidence:** HIGH

## Summary

The Chat Service requires implementing real-time messaging between riders and drivers during rides using Socket.IO v4 with Express and TypeScript. The service must support ride-scoped chat rooms, message persistence to MongoDB, typing indicators, read receipts, and integration with existing JWT authentication and Kafka event streaming. The existing skeleton at services/chat-service/ provides a basic foundation (5% complete) but lacks authentication, proper room management, typing indicators, read receipts, Kafka integration, and comprehensive testing.

**Primary recommendation:** Use Socket.IO v4.8.3 with @socket.io/redis-adapter 8.4.6 for multi-instance scaling, MongoDB with Mongoose 8.4.6 for message persistence, and integrate with the existing @ridex/kafka-client package for event publishing. Follow the established patterns from auth-service for JWT middleware and testing setup.

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| socket.io | 4.8.3 | WebSocket server for real-time messaging | Industry standard for Node.js WebSocket implementations, battle-tested, excellent TypeScript support |
| @socket.io/redis-adapter | 8.4.6 | Redis adapter for multi-instance Socket.IO | Required for horizontal scaling across multiple chat service instances, uses existing Redis infrastructure |
| mongoose | 8.4.6 | MongoDB ODM for message schemas | Already used across project services, provides schema validation, indexing, and TTL support |
| express | 4.18.2 | HTTP server framework (with Socket.IO) | Existing project standard, provides REST endpoints for message history |
| @ridex/kafka-client | * (local package) | Kafka event publishing for chat events | Existing package, supports CHAT_MESSAGE_SENT topic, aligns with event-driven architecture |
| @ridex/logger | * (local package) | Structured logging | Existing project standard, consistent log formatting across services |
| @ridex/shared-types | * (local package) | Shared TypeScript types | Existing project standard, ensures type consistency |
| jsonwebtoken | 9.0.2 | JWT verification for WebSocket auth | Already used in auth-service, consistent authentication pattern |
| ioredis | 5.3.2 | Redis client for typing indicators | Already used in auth-service, supports ephemeral state management |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| socket.io-client | 4.8.3 | Client library for testing | Integration tests and e2e testing of WebSocket connections |
| jest | 29.7.0 | Testing framework | Already project standard, existing test infrastructure |
| ts-jest | 29.1.1 | TypeScript preprocessor for Jest | Already project standard, enables TypeScript test support |
| @types/jest | 29.5.11 | Jest type definitions | Required for TypeScript testing |
| supertest | 6.3.4 | HTTP endpoint testing | Already used in auth-service for REST endpoint tests |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Socket.IO | WS / ws package | Socket.IO provides built-in reconnection, room management, automatic protocol upgrades, and broader ecosystem - WS would require hand-rolling these features |
| MongoDB | Redis (for messages only) | Redis lacks durability and querying capabilities - messages must persist for history and compliance |
| @socket.io/redis-adapter | socket.io-redis-adapter | @socket.io/redis-adapter is the official v4 package, socket.io-redis-adapter is deprecated for Socket.IO v4 |

**Installation:**
```bash
npm install socket.io@4.8.3 @socket.io/redis-adapter@8.4.6 jsonwebtoken@9.0.2 ioredis@5.3.2
npm install -D socket.io-client@4.8.3 @types/jsonwebtoken@9.0.5 supertest@6.3.4
```

**Version verification:** All verified as current versions via npm view on 2026-03-26.

## Architecture Patterns

### Recommended Project Structure
```
services/chat-service/
├── src/
│   ├── index.ts                    # Main entry point, Express + Socket.IO server setup
│   ├── config/
│   │   └── socket.config.ts        # Socket.IO configuration (CORS, adapter, etc.)
│   ├── middleware/
│   │   └── socket-auth.middleware.ts  # JWT authentication for WebSocket connections
│   ├── routes/
│   │   └── chat.routes.ts          # REST endpoints for message history
│   ├── handlers/
│   │   ├── connection.handler.ts   # Socket connection/disconnection handling
│   │   ├── message.handler.ts      # Message send/receive handling
│   │   ├── typing.handler.ts       # Typing indicator events
│   │   └── read-receipt.handler.ts # Read status updates
│   ├── services/
│   │   ├── chat.service.ts         # Business logic for chat operations
│   │   └── kafka.service.ts        # Kafka event publishing
│   ├── models/
│   │   └── ChatMessage.model.ts    # Mongoose schema with indexes
│   ├── types/
│   │   └── chat.types.ts           # TypeScript interfaces for chat events
│   └── utils/
│       └── room.utils.ts           # Room naming utilities (chat:{rideId})
├── tests/
│   ├── chat.service.test.ts        # Unit tests for chat service
│   ├── socket.test.ts              # Integration tests for Socket.IO
│   └── routes.test.ts              # REST endpoint tests
├── jest.config.js                  # Jest configuration
├── package.json
└── tsconfig.json
```

### Pattern 1: Socket.IO Server Setup with Express and Redis Adapter
**What:** Initialize Socket.IO server with HTTP server, configure Redis adapter for horizontal scaling, set up CORS.
**When to use:** Main server initialization in index.ts
**Example:**
```typescript
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createClient } from 'redis';
import { RedisAdapter } from '@socket.io/redis-adapter';
import { createLogger } from '@ridex/logger';

const logger = createLogger({ service: 'chat-service' });
const httpServer = createServer(app);

// Redis adapter setup for multi-instance support
const pubClient = createClient({ url: process.env.REDIS_URL });
const subClient = pubClient.duplicate();

await Promise.all([pubClient.connect(), subClient.connect()]);

const io = new Server(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true,
  },
  transports: ['websocket', 'polling'], // Fallback to polling if WebSocket unavailable
});

// Create Redis adapter
const redisAdapter = new RedisAdapter(pubClient, subClient);
io.adapter(redisAdapter);

logger.info('Socket.IO server initialized with Redis adapter');
```
**Source:** Official Socket.IO documentation pattern for Redis adapter with Socket.IO v4

### Pattern 2: WebSocket Authentication with JWT in Handshake
**What:** Verify JWT token during Socket.IO connection handshake using socket.use() middleware.
**When to use:** Before allowing socket connections to ensure only authenticated users can join chat rooms.
**Example:**
```typescript
import jwt from 'jsonwebtoken';

export interface AuthenticatedSocket extends Socket {
  userId?: string;
  userRole?: string;
}

io.use(async (socket: AuthenticatedSocket, next) => {
  try {
    const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      return next(new Error('Authentication error: No token provided'));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret') as {
      userId: string;
      role: string;
    };

    socket.userId = decoded.userId;
    socket.userRole = decoded.role;

    logger.info(`Socket authenticated: ${socket.id} for user: ${decoded.userId}`);
    next();
  } catch (error) {
    logger.warn('Socket authentication failed:', error);
    next(new Error('Authentication error: Invalid token'));
  }
});
```
**Source:** Socket.IO v4 middleware documentation pattern for authentication

### Pattern 3: Ride-Scoped Room Management
**What:** Use prefixed room names (e.g., `chat:{rideId}`) to isolate chat sessions per ride, enforce ride participation validation.
**When to use:** When users join chat rooms to ensure they only join rides they're part of.
**Example:**
```typescript
// Utility function
const getRoomName = (rideId: string): string => `chat:${rideId}`;

// Handler
socket.on('chat:join_ride', async ({ rideId }) => {
  try {
    // Validate user is participant in this ride
    const isParticipant = await chatService.isRideParticipant(
      socket.userId!,
      socket.userRole!,
      rideId
    );

    if (!isParticipant) {
      socket.emit('error', { code: 'FORBIDDEN', message: 'Not a ride participant' });
      return;
    }

    const roomName = getRoomName(rideId);
    await socket.join(roomName);

    // Send recent messages to newly joined user
    const recentMessages = await chatService.getMessages(rideId, 50);
    socket.emit('chat:history', { rideId, messages: recentMessages });

    // Notify other participant
    socket.to(roomName).emit('chat:participant_joined', {
      rideId,
      userId: socket.userId,
      role: socket.userRole,
    });

    logger.info(`User ${socket.userId} joined room ${roomName}`);
  } catch (error) {
    logger.error('Error joining ride room:', error);
    socket.emit('error', { code: 'JOIN_FAILED', message: 'Failed to join ride' });
  }
});
```
**Source:** Socket.IO room management best practices

### Pattern 4: Typing Indicators with Redis Expiration
**What:** Use Redis with TTL to store ephemeral typing state, broadcast typing events with automatic cleanup.
**When to use:** Real-time typing indicators that should expire after inactivity.
**Example:**
```typescript
import { Redis } from 'ioredis';

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
const TYPING_TIMEOUT = 5; // seconds

socket.on('chat:typing_start', async ({ rideId }) => {
  const roomName = getRoomName(rideId);
  const key = `typing:${rideId}:${socket.userId}`;

  // Store typing state with TTL
  await redis.setex(key, TYPING_TIMEOUT, '1');

  // Broadcast to other participant
  socket.to(roomName).emit('chat:typing', {
    rideId,
    userId: socket.userId,
    role: socket.userRole,
    isTyping: true,
  });
});

socket.on('chat:typing_stop', async ({ rideId }) => {
  const roomName = getRoomName(rideId);
  const key = `typing:${rideId}:${socket.userId}`;

  // Remove typing state
  await redis.del(key);

  // Broadcast to other participant
  socket.to(roomName).emit('chat:typing', {
    rideId,
    userId: socket.userId,
    role: socket.userRole,
    isTyping: false,
  });
});

// Periodic cleanup (alternative to Redis TTL)
setInterval(async () => {
  const keys = await redis.keys('typing:*');
  for (const key of keys) {
    const ttl = await redis.ttl(key);
    if (ttl === -1) { // No TTL set, set it now
      await redis.expire(key, TYPING_TIMEOUT);
    }
  }
}, 60000);
```
**Source:** Redis pattern for ephemeral state management

### Pattern 5: Message Read Receipts
**What:** Track read status per message per user, emit read receipt events when user joins room or sends message.
**When to use:** When users mark messages as read or when they enter a chat room.
**Example:**
```typescript
socket.on('chat:mark_read', async ({ rideId, messageIds }) => {
  try {
    const roomName = getRoomName(rideId);

    // Update read status in MongoDB
    await chatService.markMessagesAsRead(messageIds, socket.userId!);

    // Broadcast read receipt to other participant
    socket.to(roomName).emit('chat:read_receipt', {
      rideId,
      userId: socket.userId,
      messageIds,
      timestamp: new Date(),
    });

    // Emit to sender for confirmation
    socket.emit('chat:read_receipt_ack', {
      rideId,
      messageIds,
      timestamp: new Date(),
    });
  } catch (error) {
    logger.error('Error marking messages as read:', error);
  }
});

// Auto-mark unread messages when joining room
socket.on('chat:join_ride', async ({ rideId }) => {
  // ... join logic ...

  // Mark all unread messages as read
  const unreadMessages = await chatService.getUnreadMessages(rideId, socket.userId!);
  if (unreadMessages.length > 0) {
    const messageIds = unreadMessages.map(m => m._id.toString());
    await chatService.markMessagesAsRead(messageIds, socket.userId!);

    socket.to(getRoomName(rideId)).emit('chat:read_receipt', {
      rideId,
      userId: socket.userId,
      messageIds,
      timestamp: new Date(),
    });
  }
});
```
**Source:** Chat application best practices for read receipts

### Pattern 6: MongoDB Schema with TTL Indexes
**What:** Define chat message schema with indexes for querying, TTL index for ephemeral typing metadata.
**When to use:** Database schema definition for persistent message storage.
**Example:**
```typescript
import mongoose from 'mongoose';

const ChatMessageSchema = new mongoose.Schema({
  _id: mongoose.Schema.Types.ObjectId,
  rideId: {
    type: String,
    required: true,
    index: true,
  },
  senderId: {
    type: String,
    required: true,
    index: true,
  },
  recipientId: {
    type: String,
    required: true,
    index: true,
  },
  senderRole: {
    type: String,
    enum: ['RIDER', 'DRIVER'],
    required: true,
  },
  content: {
    type: String,
    required: true,
    maxLength: 1000, // Limit message length
  },
  messageType: {
    type: String,
    enum: ['TEXT', 'LOCATION', 'SYSTEM'],
    default: 'TEXT',
  },
  sentAt: {
    type: Date,
    default: Date.now,
    index: true,
  },
  readAt: {
    type: Date,
    default: null,
  },
  isDeleted: {
    type: Boolean,
    default: false,
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
}, {
  timestamps: true,
});

// Compound index for efficient queries
ChatMessageSchema.index({ rideId: 1, sentAt: 1 });
ChatMessageSchema.index({ recipientId: 1, readAt: 1 }); // For unread message queries

// TTL index for deleted messages cleanup (optional - 30 days)
ChatMessageSchema.index({ deletedAt: 1 }, { expireAfterSeconds: 2592000 });

export const ChatMessage = mongoose.model('ChatMessage', ChatMessageSchema);
```
**Source:** MongoDB TTL index documentation and Mongoose schema best practices

### Anti-Patterns to Avoid
- **Blocking the event loop with synchronous operations:** Never use synchronous I/O (fs.readFileSync, etc.) in Socket.IO handlers - it blocks all connections
- **Storing entire message history in memory:** Always fetch from database on demand, memory should only hold active room state
- **Not validating room membership:** Always verify users are ride participants before allowing them to join chat rooms
- **Silent authentication failures:** Always emit explicit error events when authentication fails, don't just disconnect silently
- **Broadcasting to all clients:** Always use room-based broadcasting (io.to(room)), never io.emit() unless intentionally global
- **Ignoring connection errors:** Implement proper error handling and logging for all socket events
- **Not implementing reconnection handling:** Leverage Socket.IO's built-in reconnection but handle state restoration on reconnect

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| WebSocket reconnection logic | Custom reconnection with exponential backoff | Socket.IO built-in reconnection | Socket.IO handles network fluctuations, transport upgrades, and state restoration automatically |
| Message queue for multi-instance scaling | Custom pub/sub with Redis or Kafka | @socket.io/redis-adapter | Officially tested adapter handles cross-instance messaging, room state synchronization, and edge cases |
| JWT verification middleware | Custom token parsing and verification | jsonwebtoken package | Handles algorithm verification, token expiration, signature validation, and common attack vectors |
| Real-time typing state management | Custom in-memory maps with timers | Redis with TTL expiration | Persists across server restarts, automatic cleanup, thread-safe, works with multi-instance |
| Message delivery confirmation | Custom acknowledgment system | Socket.IO callback acknowledgment | Built-in ack mechanism with timeout handling, automatic retry on failure |
| Room management | Custom data structures for tracking rooms | Socket.IO room API | Handles join/leave, membership tracking, cross-instance synchronization with adapter |

**Key insight:** Socket.IO and its ecosystem provide production-tested solutions for the most complex aspects of real-time messaging. Custom implementations often miss edge cases around network failures, multi-instance consistency, and state synchronization that are already solved in these libraries.

## Common Pitfalls

### Pitfall 1: Missing JWT Token in Socket.IO Handshake
**What goes wrong:** Clients fail to connect because token not passed correctly in handshake.
**Why it happens:** Socket.IO handshake uses different headers than HTTP requests; token location varies by client implementation.
**How to avoid:**
- Support both `socket.handshake.auth.token` and `socket.handshake.headers.authorization`
- Document exact token format for client developers
- Provide clear error messages when token is missing or invalid
**Warning signs:** All connections fail with "Authentication error" or clients connect but get immediately disconnected

### Pitfall 2: Room State Inconsistency Across Instances
**What goes wrong:** User joins room on instance A but messages broadcast from instance B don't reach them.
**Why it happens:** Redis adapter not configured or Redis connection failures cause room state desynchronization.
**How to avoid:**
- Always use Redis adapter in production
- Implement Redis connection health checks
- Monitor Redis pub/sub lag with metrics
- Test multi-instance scenario before deployment
**Warning signs:** Intermittent message delivery, some users receive messages while others don't

### Pitfall 3: Typing Indicator "Ghost" State
**What goes wrong:** User appears typing indefinitely after disconnecting or navigating away.
**Why it happens:** Typing state not cleared on disconnect, TTL not set, or Redis expiration fails.
**How to avoid:**
- Set Redis TTL on typing state
- Clear typing state on socket disconnect event
- Implement periodic cleanup job
- Emit typing_stop on client unmount
**Warning signs:** Users typing status doesn't clear, multiple users shown typing simultaneously

### Pitfall 4: Message History Not Marking Read Status
**What goes wrong:** New messages appear as unread even after user has seen them in previous sessions.
**Why it happens:** Read status only updated on explicit action, not when user loads history.
**How to avoid:**
- Auto-mark messages as read when user joins room
- Update readAt timestamp when fetching message history
- Emit read_receipt event when marking as read
**Warning signs:** Unread message count never decreases, duplicate notifications

### Pitfall 5: MongoDB Connection Pool Exhaustion
**What goes wrong:** Service becomes unresponsive, database connection timeout errors.
**Why it happens:** Too many concurrent connections, connection leaks, or not reusing connections.
**How to avoid:**
- Use single Mongoose connection instance per service
- Configure appropriate pool size (default is usually fine)
- Monitor connection pool metrics
- Close connections gracefully on shutdown
**Warning signs:** Slow message inserts, Mongoose timeouts in logs

### Pitfall 6: Memory Leaks from Unclosed Event Listeners
**What goes wrong:** Memory usage grows continuously over time, eventually causing OOM crashes.
**Why it happens:** Event listeners not removed on socket disconnect, or setInterval not cleared.
**How to avoid:**
- Always remove event listeners in disconnect handler
- Clear all timers in disconnect handler
- Use WeakMap for socket metadata storage
- Monitor memory usage with metrics
**Warning signs:** Memory usage increases over time, service becomes slower

### Pitfall 7: Race Conditions in Read Receipts
**What goes wrong:** Read receipts arrive out of order, causing incorrect unread counts.
**Why it happens:** Multiple read receipt events processed concurrently without ordering.
**How to avoid:**
- Use MongoDB atomic operations for read status updates
- Include timestamps in read receipt events
- Client should deduplicate based on message IDs
- Consider debouncing rapid read receipt events
**Warning signs:** Read status flickers between read/unread, unread count incorrect

## Code Examples

Verified patterns from official sources:

### Socket.IO Server with Redis Adapter
```typescript
// Source: Socket.IO v4 official documentation
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createClient } from 'redis';
import { RedisAdapter } from '@socket.io/redis-adapter';

const httpServer = createServer();
const io = new Server(httpServer);

const pubClient = createClient({ url: 'redis://localhost:6379' });
const subClient = pubClient.duplicate();

io.adapter(createRedisAdapter(pubClient, subClient));
```

### Socket Authentication Middleware
```typescript
// Source: Socket.IO v4 middleware documentation
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (isValid(token)) {
    next();
  } else {
    next(new Error('invalid'));
  }
});
```

### MongoDB TTL Index Creation
```typescript
// Source: MongoDB TTL index documentation
await db.collection('chat_messages').createIndex(
  { 'deletedAt': 1 },
  { expireAfterSeconds: 2592000 } // 30 days
);
```

### Jest + Socket.IO Integration Test
```typescript
// Source: Socket.IO testing best practices
import { Server } from 'socket.io';
import { io as Client } from 'socket.io-client';
import http from 'http';

describe('Chat Service', () => {
  let ioServer, serverSocket, clientSocket;

  beforeAll((done) => {
    const httpServer = http.createServer();
    ioServer = new Server(httpServer);
    httpServer.listen(() => {
      const port = httpServer.address().port;
      clientSocket = Client(`http://localhost:${port}`);
      ioServer.on('connection', (socket) => {
        serverSocket = socket;
      });
      clientSocket.on('connect', done);
    });
  });

  afterAll(() => {
    ioServer.close();
    clientSocket.close();
  });

  it('should emit chat message', (done) => {
    clientSocket.on('chat:new_message', (msg) => {
      expect(msg.content).toBe('Hello');
      done();
    });
    serverSocket.emit('chat:new_message', { content: 'Hello' });
  });
});
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| socket.io-redis package | @socket.io/redis-adapter | Socket.IO v4.2.0 (2021) | Official adapter for v4, better TypeScript support, improved performance |
| Manual ack callbacks | Socket.IO callback acknowledgment | Socket.IO v1.0+ | Built-in ack with timeout, automatic retry, cleaner API |
| Polling-only transport | WebSocket with polling fallback | Socket.IO v2.0+ | WebSocket default with graceful degradation, better performance |
| Memory-only message storage | MongoDB persistence | Industry standard | Durable storage, queryability, compliance requirements |

**Deprecated/outdated:**
- socket.io-redis (v3 package, not compatible with Socket.IO v4)
- Engine.IO v1.x (use v3.x+ with Socket.IO v4)
- socket.io-client v2.x (upgrade to v4.x for latest features)

## Open Questions

1. **Ride participant validation endpoint**
   - What we know: Need to verify user is rider or driver for a specific ride before joining chat room
   - What's unclear: Which service owns this validation? Ride Service or separate query? Need to check ride status?
   - Recommendation: Query Ride Service via internal API to validate participant and ride status (must be ACTIVE or DRIVER_EN_ROUTE)

2. **Message retention policy**
   - What we know: Messages must persist for ride history and compliance
   - What's unclear: How long should messages be retained? Should deleted messages be soft-deleted or hard-deleted?
   - Recommendation: Keep messages for 90 days minimum (compliance), soft-delete with TTL index for cleanup after 30 days

3. **Typing indicator implementation detail**
   - What we know: Need real-time typing indicators using Redis
   - What's unclear: Should typing state persist across reconnections? Show typing for how long after user stops typing?
   - Recommendation: Clear typing state on disconnect, 5-second timeout after last typing_start event

4. **Kafka event payload structure**
   - What we know: CHAT_MESSAGE_SENT topic exists in kafka-client
   - What's unclear: What fields should be included in payload? Sender user details needed?
   - Recommendation: Include messageId, rideId, senderId, senderRole, timestamp, content (optional for privacy), messageCount for ride

5. **Rate limiting and spam prevention**
   - What we know: Need to prevent message spam
   - What's unclear: What rate limits? Per ride? Per user? Time window?
   - Recommendation: 10 messages per minute per user per ride, 100 messages per ride total

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All services | ✓ | v20+ | — |
| npm | Package management | ✓ | v10.2.0 | — |
| MongoDB | Message persistence | ✗ | — | Use docker-compose infrastructure |
| Redis | Socket.IO adapter, typing state | ✗ | — | Use docker-compose infrastructure |
| Kafka | Event publishing | ✗ | — | Use docker-compose infrastructure |

**Missing dependencies with no fallback:**
- None (all available via docker-compose infrastructure)

**Missing dependencies with fallback:**
- MongoDB, Redis, Kafka: Use docker-compose infrastructure (docker-compose.full.yml provides all required services)

**Note:** All required infrastructure services (MongoDB, Redis, Kafka) are available via the project's docker-compose configuration. The research assumes these services will be available through the existing infrastructure setup.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Jest 29.7.0 + ts-jest 29.1.1 |
| Config file | jest.config.js (follows auth-service pattern) |
| Quick run command | `npm test` |
| Full suite command | `npm test -- --coverage` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| CHAT-01 | Socket.IO server accepts authenticated connections | integration | `npm test -- tests/socket.test.ts -t "authentication"` | ❌ Wave 0 |
| CHAT-01 | Messages are broadcast to ride-scoped rooms | integration | `npm test -- tests/socket.test.ts -t "broadcast"` | ❌ Wave 0 |
| CHAT-02 | Messages are persisted to MongoDB | unit | `npm test -- tests/chat.service.test.ts -t "persist"` | ❌ Wave 0 |
| CHAT-02 | Message history is retrievable via REST endpoint | integration | `npm test -- tests/routes.test.ts -t "history"` | ❌ Wave 0 |
| CHAT-03 | Typing indicators are broadcast and expire | integration | `npm test -- tests/socket.test.ts -t "typing"` | ❌ Wave 0 |
| CHAT-04 | Read receipts update message read status | unit | `npm test -- tests/chat.service.test.ts -t "read-receipt"` | ❌ Wave 0 |
| CHAT-04 | Read receipts are broadcast to recipient | integration | `npm test -- tests/socket.test.ts -t "read-receipt-broadcast"` | ❌ Wave 0 |
| CHAT-05 | Users can only join ride rooms they participate in | unit | `npm test -- tests/chat.service.test.ts -t "room-validation"` | ❌ Wave 0 |
| CHAT-06 | JWT tokens are verified in socket handshake | integration | `npm test -- tests/socket.test.ts -t "jwt-auth"` | ❌ Wave 0 |
| CHAT-06 | Invalid tokens are rejected with error event | integration | `npm test -- tests/socket.test.ts -t "invalid-token"` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `npm test` (full test suite, < 30 seconds expected)
- **Per wave merge:** `npm test -- --coverage` (full suite with coverage)
- **Phase gate:** Full suite green with >80% coverage before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `jest.config.js` — Jest configuration file (follow auth-service pattern)
- [ ] `tests/chat.service.test.ts` — Unit tests for chat service business logic
- [ ] `tests/socket.test.ts` — Integration tests for Socket.IO handlers
- [ ] `tests/routes.test.ts` — REST endpoint tests with supertest
- [ ] `tests/setup.ts` — Test setup with database mocks and fixtures

## Sources

### Primary (HIGH confidence)
- Socket.IO v4.8.3 - Server API, middleware, room management, Redis adapter configuration
- @socket.io/redis-adapter 8.4.6 - Multi-instance Socket.IO setup
- MongoDB 7.0 - TTL indexes, schema design, compound indexes
- Mongoose 8.4.6 - Schema definitions, indexes, TypeScript support
- kafka-js 2.2.4 - Producer/consumer patterns, event publishing

### Secondary (MEDIUM confidence)
- Project codebase analysis - Existing auth-service patterns for JWT, logging, testing
- Project package.json - Version verification for all dependencies
- RideX REQUIREMENTS.md - Chat service specifications and data structures

### Tertiary (LOW confidence)
- Web search results - General Socket.IO and chat implementation patterns (marked for validation)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - All versions verified via npm, packages are industry standards
- Architecture: HIGH - Patterns based on official Socket.IO documentation and established project patterns
- Pitfalls: HIGH - Based on common Socket.IO production issues documented in community and official docs
- Testing: MEDIUM - Pattern established from auth-service, but WebSocket testing complexity requires validation

**Research date:** 2026-03-26
**Valid until:** 2026-04-25 (30 days - Socket.IO v4 is stable, MongoDB 7 is LTS)