---
tags: [notifications, push, real-time, backend-service]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Notification Service

Push notification management stored in PostgreSQL, delivered via WebSocket.

## Features
- `create()` — insert notification with type, title, body, JSON data
- `getUnread()` — fetch unread notifications for user
- `markRead()` — mark single notification as read

## Usage
Called by [[Order Service]] on status changes to notify customers. WebSocket broadcast via Socket.IO (`req.io.to(order:${id}).emit()`).

## Route
No dedicated route — used internally by other services and the orders route.
