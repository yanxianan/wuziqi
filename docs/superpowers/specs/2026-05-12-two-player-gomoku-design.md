# Two Player Gomoku Design

## Goal

Build a simple mobile-first web version of "双人五子棋" for two remote players. The first version avoids accounts, ads, sharing links, chat, matchmaking, rankings, and spectators.

## User Experience

The user opens the web app on a phone. On first use, they enter a nickname. The nickname and a generated device id are saved in the browser so the user does not need to enter the nickname every time.

The home screen has two main actions:

- Create a room and receive a six-digit room code.
- Enter a six-digit room code to join an existing room.

When two players are in the room, the game starts. The board is 15 by 15. Black moves first. The app shows whose turn it is, each player's nickname and color, the room code, and actions to restart or leave.

## Architecture

The app uses a small Node.js server with no external runtime dependencies. The server serves static frontend files and hosts a WebSocket endpoint implemented over Node's HTTP upgrade API.

The server owns authoritative room state: players, board, turn, winner, and connection status. The browser sends intent messages such as join, place stone, restart, and leave. The server validates each action and broadcasts a full room snapshot to both players.

## Data Model

Each player has:

- `deviceId`: stable browser-generated id stored locally.
- `nickname`: browser-stored display name.
- `color`: `black` or `white`.
- `connected`: whether their WebSocket is currently active.

Each room has:

- `code`: six-digit numeric string.
- `players`: up to two players.
- `board`: 15 by 15 array of `null`, `black`, or `white`.
- `turn`: current color.
- `winner`: `null`, `black`, `white`, or `draw`.
- `moves`: list of move coordinates and color.

## Rules

Rooms accept at most two players. If the same `deviceId` reconnects, the server restores that player to their existing seat.

A move is valid only when:

- The room exists.
- The sender is a seated player.
- The game has no winner.
- It is the sender's turn.
- The target cell is empty and inside the 15 by 15 board.

After each valid move, the server checks horizontal, vertical, and both diagonal lines. Five or more consecutive stones win.

## First Version Scope

Included:

- Mobile-first web UI.
- Local nickname and device id memory.
- Six-digit room codes.
- Two-player real-time game.
- Win and draw detection.
- Restart game.
- Basic disconnect and reconnect support.

Excluded:

- Login.
- Avatars.
- Chat.
- Undo.
- Spectators.
- Matchmaking.
- Persistent history.
- Rankings.
