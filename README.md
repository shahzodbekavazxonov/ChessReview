# ♟ ChessReview

Unlimited, free Chess.com-style Game Review & PGN Analyzer powered by **Stockfish WASM** running directly in your browser.

## ✨ Features
- **PGN & Direct Chess.com URL Import:** Paste any PGN or enter a Chess.com live game URL (fetched via the built-in `/api/chesscom` Python proxy to avoid CORS issues).
- **Stockfish WASM Engine:** Client-side Web Worker analysis with selectable depth (`Depth 10 / 13 / 16`), evaluation bar, best-move arrows/recommendations, and position evaluation (`cp` / `mate`).
- **Win-Probability Move Classification:** Classifies moves using win-probability drop (`winProb`) and sacrifice detection into **Brilliant (`!!`)**, **Great (`!`)**, **Best (`★`)**, **Inaccuracy (`?!`)**, **Mistake (`?`)**, and **Blunder (`??`)**.
- **Clean Dark UI:** Responsive chessboard with SVG pieces, interactive move navigation, and game accuracy stats.

## 🚀 Running Locally

1. Run `start.bat` (or run the Python server manually):
   ```bash
   python server.py
   ```
2. Open `http://localhost:8765` in your browser.

## 🛠 Tech Stack
- **Frontend:** HTML5, CSS3, Vanilla JavaScript, Web Workers, `chess.js`
- **Engine:** Stockfish (`stockfish.js` + `stockfish.wasm`)
- **Backend Proxy:** Python (`http.server` + `/api/chesscom`)
