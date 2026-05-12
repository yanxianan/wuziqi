# Two Player Gomoku Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a simple mobile-first, room-code-based two-player Gomoku web app.

**Architecture:** A dependency-light Node.js server serves static files and manages WebSocket rooms in memory. The frontend is plain HTML/CSS/JavaScript optimized for mobile browsers and stores nickname plus device id in `localStorage`.

**Tech Stack:** Node.js HTTP server, Node.js native WebSocket upgrade handling, HTML, CSS, JavaScript.

---

### Task 1: Project Skeleton

**Files:**
- Create: `package.json`
- Create: `src/server.js`
- Create: `public/index.html`
- Create: `public/styles.css`
- Create: `public/app.js`

- [ ] Create package scripts for starting the server.
- [ ] Add an HTTP server that serves files from `public`.
- [ ] Add a basic mobile page shell.

### Task 2: Room and Game Logic

**Files:**
- Create: `src/game.js`
- Modify: `src/server.js`

- [ ] Implement board creation.
- [ ] Implement six-digit room code generation.
- [ ] Implement join/reconnect behavior by `deviceId`.
- [ ] Implement move validation.
- [ ] Implement win and draw detection.
- [ ] Broadcast room snapshots after state changes.

### Task 3: WebSocket Protocol

**Files:**
- Modify: `src/server.js`
- Modify: `public/app.js`

- [ ] Support client messages: `join`, `place`, `restart`, and `leave`.
- [ ] Support server messages: `joined`, `state`, `error`, and `left`.
- [ ] Keep messages as JSON text frames.
- [ ] Close invalid WebSocket frames gracefully.

### Task 4: Mobile UI

**Files:**
- Modify: `public/index.html`
- Modify: `public/styles.css`
- Modify: `public/app.js`

- [ ] Save nickname and device id in local storage.
- [ ] Render home, waiting, and board states.
- [ ] Render a 15 by 15 board with tappable intersections.
- [ ] Show current turn, winner, players, room code, and connection status.
- [ ] Add restart and leave controls.

### Task 5: Verification

**Files:**
- Modify: none unless defects are found.

- [ ] Run the Node syntax checker on server and frontend JavaScript.
- [ ] Start the local server.
- [ ] Verify the page loads at `http://localhost:3000`.
- [ ] Verify two browser tabs can join the same room and complete a winning line.
