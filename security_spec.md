# Hearth Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation**: Every document lives under `/users/{userId}` and can only be read, listed, created, updated, or deleted by an authenticated, email-verified user whose `request.auth.uid == userId`.
2. **PII Isolation**: User `email` resides strictly inside `/users/{userId}` with owner-only `get`, `create`, and `update` (never `list` across users).
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never be mutated after creation. `createdAt` and `updatedAt` must match `request.time`.
4. **Master Gate Integrity**: A `SessionMessage` inside `/users/{userId}/sessions/{sessionId}/messages/{messageId}` can only be created if the parent session exists and belongs to `request.auth.uid`.
5. **Strict Schema & Bounds**: Every string field enforces `.size()` limits synchronized verbatim with `firebase-blueprint.json`. No shadow/unknown fields are allowed on create or update.
6. **Safe List Queries**: Every `allow list` explicitly validates `resource.data.ownerId == request.auth.uid` so client queries cannot escape user scope.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Cross-user profile read**: User B attempts `get /users/userA`.
2. **Unverified email write**: User A with `email_verified: false` attempts `create /users/userA/journal/j1`.
3. **Identity spoofing on create**: User A attempts `create /users/userA/sessions/s1` with `{ ownerId: "userB", ... }`.
4. **Shadow field injection on create**: User A attempts `create /users/userA/journal/j1` with extra key `{ isAdmin: true }`.
5. **Shadow field injection on update**: User A attempts `update /users/userA/sessions/s1` adding `{ verified: true }`.
6. **Ownership transfer on update**: User A attempts `update /users/userA/journal/j1` changing `ownerId` to `"userB"`.
7. **Forged timestamp**: User A attempts `create /users/userA/checkins/c1` with client-picked `createdAt` not equal to `request.time`.
8. **ID poisoning**: User A attempts `create /users/userA/sessions/bad$id!with*chars` or >128 chars.
9. **Oversized message payload**: User A attempts `create /users/userA/sessions/s1/messages/m1` with `content.size() == 12000`.
10. **Invalid enum mood**: User A attempts `create /users/userA/journal/j1` with `mood: "hacker"`.
11. **Orphaned message**: User A attempts `create /users/userA/sessions/nonexistent/messages/m1`.
12. **Blanket collection list**: User B attempts `list /users/userA/sessions` or `list /users`.
