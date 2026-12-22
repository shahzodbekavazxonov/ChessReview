/* global Chess */
(function () {
  "use strict";

  const SAMPLE_PGNS = {
    opera: `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
    blunder: `[Event "Casual Blitz"]
[Site "Online"]
[White "Azizbek"]
[Black "Jasur"]
[WhiteElo "1420"]
[BlackElo "1450"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Bd2 Bxd2+ 8. Nbxd2 d5 9. exd5 Nxd5 10. Qb3 Nce7 11. O-O O-O 12. Rfe1 c6 13. Ne4 Qb6 14. Qa3 Qb4 15. Qxb4 Nxb4 16. Nf6+ gxf6 17. Rxe7 b5 18. Bb3 a5 19. a3 Nd3 20. Bc2 Nxb2 21. Rae1 Nc4 22. Re8 Be6 23. Rxa8 Rxa8 24. Be4 Bd5 25. Bxd5 cxd5 26. Nh4 Nxa3 27. Nf5 Nc4 28. Ne7+ Kg7 29. Nxd5 Rd8 30. Nc7 Rxd4 31. Nxb5 Rd5 32. Nc3 Rd3 33. Ne4 a4 34. Nc5 Rd4 35. Nxa4 1-0`
  };

  const CLASS_META = {
    brilliant: { label: "Ajoyib (Brilliant)", sym: "!!", color: "#1baca6" },
    great: { label: "Zo'r yurish (Great)", sym: "!", color: "#5c8bb0" },
    best: { label: "Eng yaxshi (Best)", sym: "★", color: "#96bc4b" },
    excellent: { label: "Mukammal (Excellent)", sym: "👍", color: "#96bc4b" },
    good: { label: "Yaxshi (Good)", sym: "✓", color: "#95af8a" },
    book: { label: "Nazariya (Book)", sym: "📖", color: "#a88865" },
    inaccuracy: { label: "Noaniqlik (Inaccuracy)", sym: "?!", color: "#f7c631" },
    mistake: { label: "Xato (Mistake)", sym: "?", color: "#e6912c" },
    blunder: { label: "Qo'pol xato (Blunder)", sym: "??", color: "#ca3431" }
  };

  const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

  // DOM elements
  const boardEl = document.getElementById("board");
  const arrowOverlay = document.getElementById("arrow-overlay");
  const evalBarBlack = document.getElementById("eval-bar-black");
  const evalScoreTop = document.getElementById("eval-score-top");
  const evalScoreBottom = document.getElementById("eval-score-bottom");

  const topNameEl = document.getElementById("top-player-name");
  const topEloEl = document.getElementById("top-player-elo");
  const topAccEl = document.getElementById("top-accuracy");
  const bottomNameEl = document.getElementById("bottom-player-name");
  const bottomEloEl = document.getElementById("bottom-player-elo");
  const bottomAccEl = document.getElementById("bottom-accuracy");

  const progressCard = document.getElementById("progress-card");
  const progressText = document.getElementById("progress-text");
  const progressPct = document.getElementById("progress-pct");
  const progressFill = document.getElementById("progress-fill");

  const coachBadge = document.getElementById("coach-badge");
  const coachTitle = document.getElementById("coach-title");
  const coachEvalLine = document.getElementById("coach-eval-line");
  const coachComment = document.getElementById("coach-comment");
  const bestMoveBox = document.getElementById("best-move-box");
  const bestMoveSan = document.getElementById("best-move-san");
  const btnShowBest = document.getElementById("btn-show-best");

  const evalGraph = document.getElementById("eval-graph");
  const openingNameEl = document.getElementById("opening-name");
  const movesListEl = document.getElementById("moves-list");
  const summaryGridEl = document.getElementById("summary-grid");

  const pgnModal = document.getElementById("pgn-modal");
  const pgnInput = document.getElementById("pgn-input");
  const pgnFile = document.getElementById("pgn-file");
  const depthSelect = document.getElementById("depth-select");
  const modalError = document.getElementById("modal-error");

  // State
  let gameHeaders = {};
  let positions = []; // [{ fen, move, evalBefore, evalAfter, bestUci, bestSan, cls, cpLoss, comment }]
  let currentPly = 0; // 0 = start position, 1..N = after ply i
  let flipped = false;
  let showBestArrow = false;
  let autoPlayTimer = null;
  let stockfishWorker = null;
  let analyzing = false;

  // Initialize empty board on load
  initBoard();
  renderPosition(0);

  // Event Listeners
  document.getElementById("btn-new-pgn").addEventListener("click", openModal);
  document.getElementById("btn-close-modal").addEventListener("click", closeModal);
  document.getElementById("btn-flip").addEventListener("click", () => {
    flipped = !flipped;
    updatePlayerBars();
    renderPosition(currentPly);
  });

  document.getElementById("btn-first").addEventListener("click", () => goToPly(0));
  document.getElementById("btn-prev").addEventListener("click", () => goToPly(currentPly - 1));
  document.getElementById("btn-next").addEventListener("click", () => goToPly(currentPly + 1));
  document.getElementById("btn-last").addEventListener("click", () => goToPly(positions.length - 1));
  document.getElementById("btn-play").addEventListener("click", toggleAutoPlay);

  btnShowBest.addEventListener("click", () => {
    showBestArrow = !showBestArrow;
    drawArrows();
  });

  document.querySelectorAll(".sample-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.sample;
      pgnInput.value = SAMPLE_PGNS[key] || "";
      modalError.classList.add("hidden");
    });
  });

  pgnFile.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      pgnInput.value = reader.result;
    };
    reader.readAsText(file);
  });

  document.getElementById("btn-analyze").addEventListener("click", startAnalysisFromModal);

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
    });
  });

  document.addEventListener("keydown", (e) => {
    if (!pgnModal.classList.contains("hidden")) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goToPly(currentPly - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goToPly(currentPly + 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      goToPly(0);
    } else if (e.key === "End") {
      e.preventDefault();
      goToPly(positions.length - 1);
    } else if (e.key.toLowerCase() === "f") {
      flipped = !flipped;
      updatePlayerBars();
      renderPosition(currentPly);
    } else if (e.key === " ") {
      e.preventDefault();
      toggleAutoPlay();
    }
  });

  function openModal() {
    modalError.classList.add("hidden");
    pgnModal.classList.remove("hidden");
  }

  function closeModal() {
    pgnModal.classList.add("hidden");
  }

  function initBoard() {
    boardEl.innerHTML = "";
    for (let i = 0; i < 64; i++) {
      const sq = document.createElement("div");
      sq.className = "square";
      boardEl.appendChild(sq);
    }
  }

  function toggleAutoPlay() {
    const btn = document.getElementById("btn-play");
    if (autoPlayTimer) {
      clearInterval(autoPlayTimer);
      autoPlayTimer = null;
      btn.textContent = "▶";
      return;
    }
    if (positions.length <= 1) return;
    btn.textContent = "⏸";
    autoPlayTimer = setInterval(() => {
      if (currentPly >= positions.length - 1) {
        toggleAutoPlay();
      } else {
        goToPly(currentPly + 1);
      }
    }, 900);
  }

  function goToPly(ply) {
    if (!positions.length) return;
    currentPly = Math.max(0, Math.min(ply, positions.length - 1));
    showBestArrow = false;
    renderPosition(currentPly);
  }

  function renderPosition(ply) {
    const pos = positions[ply];
    const fen = pos ? pos.fen : new Chess().fen();
    const chess = new Chess(fen);
    const grid = chess.board();
    const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const squares = boardEl.children;

    const lastMove = pos && pos.move ? pos.move : null;
    const inCheck = chess.in_check();
    const turn = chess.turn();

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const idx = r * 8 + c;
        const boardRow = flipped ? 7 - r : r;
        const boardCol = flipped ? 7 - c : c;
        const sqName = files[boardCol] + (8 - boardRow);
        const isLight = (boardRow + boardCol) % 2 === 0;

        const sqEl = squares[idx];
        sqEl.className = "square " + (isLight ? "light" : "dark");
        if (lastMove && (sqName === lastMove.from || sqName === lastMove.to)) {
          sqEl.classList.add("last-move");
        }

        const piece = grid[boardRow][boardCol];
        if (inCheck && piece && piece.type === "k" && piece.color === turn) {
          sqEl.classList.add("in-check");
        }

        sqEl.innerHTML = "";

        if (c === 0) {
          const rankLbl = document.createElement("span");
          rankLbl.className = "coord-rank";
          rankLbl.textContent = 8 - boardRow;
          sqEl.appendChild(rankLbl);
        }
        if (r === 7) {
          const fileLbl = document.createElement("span");
          fileLbl.className = "coord-file";
          fileLbl.textContent = files[boardCol];
          sqEl.appendChild(fileLbl);
        }

        if (piece) {
          const img = document.createElement("img");
          img.className = "piece-img";
          img.src = `assets/pieces/${piece.color}${piece.type.toUpperCase()}.svg`;
          img.alt = piece.color + piece.type;
          sqEl.appendChild(img);
        }

        if (lastMove && sqName === lastMove.to && pos.cls && CLASS_META[pos.cls]) {
          const meta = CLASS_META[pos.cls];
          const badge = document.createElement("div");
          badge.className = "square-badge";
          badge.style.background = meta.color;
          badge.textContent = meta.sym;
          sqEl.appendChild(badge);
        }
      }
    }

    updateEvalBar(pos ? pos.eval : { cp: 0, mate: null });
    updateCoachCard(ply);
    highlightActiveMove(ply);
    drawArrows();
    renderEvalGraph();
  }

  function updateEvalBar(ev) {
    if (!ev) return;
    let whitePct = 50;
    let label = "0.0";

    if (ev.mate !== null && ev.mate !== undefined) {
      whitePct = ev.mate > 0 ? 100 : 0;
      label = "M" + Math.abs(ev.mate);
    } else {
      const cp = Math.max(-1000, Math.min(1000, ev.cp || 0));
      whitePct = 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1);
      label = ((ev.cp || 0) / 100).toFixed(1);
      if (ev.cp > 0) label = "+" + label;
    }

    const blackPct = flipped ? whitePct : 100 - whitePct;
    evalBarBlack.style.height = blackPct.toFixed(1) + "%";

    const whiteWinning = ev.mate !== null ? ev.mate > 0 : (ev.cp || 0) >= 0;
    if (whiteWinning) {
      evalScoreTop.textContent = "";
      evalScoreBottom.textContent = label;
    } else {
      evalScoreBottom.textContent = "";
      evalScoreTop.textContent = label;
    }
  }

  function updateCoachCard(ply) {
    if (!positions.length || ply === 0) {
      coachBadge.textContent = "★";
      coachBadge.style.background = CLASS_META.best.color;
      coachTitle.textContent = positions.length ? "Boshlang'ich holat" : "O'yin tahliliga xush kelibsiz";
      coachEvalLine.textContent = positions.length
        ? "Keyingi yurishga o'tish uchun → tugmasini bosing"
        : "PGN kiriting yoki namunaviy o'yinni tanlang";
      coachComment.textContent = positions.length
        ? "O'yin boshlanishi. Har bir yurishni bosib Stockfish bahosini va murabbiy tavsiyalarini ko'rishingiz mumkin."
        : "Chess.com yoki Lichess'dan PGN matnini nusxalab tashlang — har bir yurishingiz Stockfish yordamida chuqur tahlil qilinadi.";
      bestMoveBox.classList.add("hidden");
      return;
    }

    const pos = positions[ply];
    const meta = CLASS_META[pos.cls] || CLASS_META.good;
    const moveNum = Math.ceil(ply / 2);
    const sideLabel = pos.move.color === "w" ? `${moveNum}.` : `${moveNum}...`;

    coachBadge.textContent = meta.sym;
    coachBadge.style.background = meta.color;
    coachTitle.textContent = `${sideLabel} ${pos.move.san} — ${meta.label}`;
    coachEvalLine.textContent = `Baho: ${formatEval(pos.eval)}  |  Yo'qotish: ${(pos.cpLoss / 100).toFixed(2)}`;
    coachComment.textContent = pos.comment;

    if (pos.bestSan && pos.bestSan !== pos.move.san && ["inaccuracy", "mistake", "blunder", "good"].includes(pos.cls)) {
      bestMoveSan.textContent = pos.bestSan;
      bestMoveBox.classList.remove("hidden");
    } else {
      bestMoveBox.classList.add("hidden");
    }
  }

  function drawArrows() {
    arrowOverlay.innerHTML = "";
    if (!positions.length || currentPly === 0) return;
    const pos = positions[currentPly];
    const shouldShow =
      showBestArrow || (pos.bestUci && ["inaccuracy", "mistake", "blunder"].includes(pos.cls));
    if (!shouldShow || !pos.bestUci || pos.bestUci.length < 4) return;

    const from = pos.bestUci.slice(0, 2);
    const to = pos.bestUci.slice(2, 4);
    if (pos.move && from === pos.move.from && to === pos.move.to) return;

    const p1 = squareCenter(from);
    const p2 = squareCenter(to);

    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    defs.innerHTML = `
      <marker id="arrowhead" markerWidth="4" markerHeight="4" refX="2.4" refY="2" orient="auto">
        <polygon points="0 0, 4 2, 0 4" fill="rgba(129, 182, 76, 0.92)" />
      </marker>
    `;
    arrowOverlay.appendChild(defs);

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", p1.x);
    line.setAttribute("y1", p1.y);
    line.setAttribute("x2", p2.x);
    line.setAttribute("y2", p2.y);
    line.setAttribute("stroke", "rgba(129, 182, 76, 0.88)");
    line.setAttribute("stroke-width", "16");
    line.setAttribute("stroke-linecap", "round");
    line.setAttribute("marker-end", "url(#arrowhead)");
    arrowOverlay.appendChild(line);
  }

  function squareCenter(sq) {
    const files = "abcdefgh";
    const col = files.indexOf(sq[0]);
    const row = 8 - parseInt(sq[1], 10);
    const drawCol = flipped ? 7 - col : col;
    const drawRow = flipped ? 7 - row : row;
    return {
      x: drawCol * 100 + 50,
      y: drawRow * 100 + 50
    };
  }

  function highlightActiveMove(ply) {
    document.querySelectorAll(".move-cell").forEach((el) => {
      el.classList.toggle("active", Number(el.dataset.ply) === ply);
    });
    const active = document.querySelector(`.move-cell[data-ply="${ply}"]`);
    if (active) {
      active.scrollIntoView({ block: "nearest" });
    }
  }

  function renderMovesList() {
    if (positions.length <= 1) {
      movesListEl.innerHTML = `<div class="empty-state">Hali o'yin yuklanmagan.</div>`;
      return;
    }

    movesListEl.innerHTML = "";
    for (let i = 1; i < positions.length; i += 2) {
      const row = document.createElement("div");
      row.className = "move-row";

      const num = document.createElement("div");
      num.className = "move-num";
      num.textContent = Math.ceil(i / 2) + ".";
      row.appendChild(num);

      row.appendChild(createMoveCell(i, positions[i]));
      if (i + 1 < positions.length) {
        row.appendChild(createMoveCell(i + 1, positions[i + 1]));
      } else {
        row.appendChild(document.createElement("div"));
      }
      movesListEl.appendChild(row);
    }
  }

  function createMoveCell(ply, pos) {
    const cell = document.createElement("div");
    cell.className = "move-cell";
    cell.dataset.ply = ply;
    const meta = CLASS_META[pos.cls];

    if (meta) {
      const dot = document.createElement("span");
      dot.className = "move-dot";
      dot.style.background = meta.color;
      cell.appendChild(dot);
    }

    const txt = document.createElement("span");
    txt.textContent = pos.move.san;
    cell.appendChild(txt);

    cell.addEventListener("click", () => goToPly(ply));
    return cell;
  }

  function renderEvalGraph() {
    evalGraph.innerHTML = "";
    if (positions.length <= 1) return;

    const w = 400;
    const h = 84;
    const mid = h / 2;
    const n = positions.length - 1;

    const points = positions.map((p, idx) => {
      const x = (idx / n) * w;
      const ev = p.eval || { cp: 0, mate: null };
      let val = 0;
      if (ev.mate !== null && ev.mate !== undefined) {
        val = ev.mate > 0 ? 1 : -1;
      } else {
        val = Math.max(-600, Math.min(600, ev.cp || 0)) / 600;
      }
      const y = mid - val * (mid - 4);
      return { x, y, idx, cls: p.cls };
    });

    const areaD =
      `M 0 ${mid} ` +
      points.map((pt) => `L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(" ") +
      ` L ${w} ${mid} Z`;

    const area = document.createElementNS("http://www.w3.org/2000/svg", "path");
    area.setAttribute("d", areaD);
    area.setAttribute("fill", "rgba(240, 240, 240, 0.82)");
    evalGraph.appendChild(area);

    const zeroLine = document.createElementNS("http://www.w3.org/2000/svg", "line");
    zeroLine.setAttribute("x1", 0);
    zeroLine.setAttribute("y1", mid);
    zeroLine.setAttribute("x2", w);
    zeroLine.setAttribute("y2", mid);
    zeroLine.setAttribute("stroke", "rgba(255,255,255,0.2)");
    zeroLine.setAttribute("stroke-width", "1");
    evalGraph.appendChild(zeroLine);

    const curPt = points[currentPly];
    if (curPt) {
      const marker = document.createElementNS("http://www.w3.org/2000/svg", "line");
      marker.setAttribute("x1", curPt.x);
      marker.setAttribute("y1", 0);
      marker.setAttribute("x2", curPt.x);
      marker.setAttribute("y2", h);
      marker.setAttribute("stroke", "#81b64c");
      marker.setAttribute("stroke-width", "2");
      evalGraph.appendChild(marker);
    }

    evalGraph.onclick = (e) => {
      const rect = evalGraph.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / rect.width;
      const targetPly = Math.round(ratio * n);
      goToPly(targetPly);
    };
  }

  function updatePlayerBars() {
    const wName = gameHeaders.White || "Oqlar";
    const bName = gameHeaders.Black || "Qoralar";
    const wElo = gameHeaders.WhiteElo ? `(${gameHeaders.WhiteElo})` : "";
    const bElo = gameHeaders.BlackElo ? `(${gameHeaders.BlackElo})` : "";

    if (flipped) {
      topNameEl.textContent = wName;
      topEloEl.textContent = wElo;
      bottomNameEl.textContent = bName;
      bottomEloEl.textContent = bElo;
    } else {
      topNameEl.textContent = bName;
      topEloEl.textContent = bElo;
      bottomNameEl.textContent = wName;
      bottomEloEl.textContent = wElo;
    }
  }

  function renderSummary(stats) {
    const keys = ["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "blunder"];
    summaryGridEl.innerHTML = `
      <div class="summary-row" style="background:transparent; color:var(--text-muted); font-size:12px;">
        <span>Yurish turi</span>
        <span class="summary-val">Oq</span>
        <span class="summary-val">Qora</span>
      </div>
    `;

    keys.forEach((k) => {
      const meta = CLASS_META[k];
      const row = document.createElement("div");
      row.className = "summary-row";
      row.innerHTML = `
        <span class="summary-label">
          <span class="move-dot" style="background:${meta.color}"></span>
          ${meta.label}
        </span>
        <span class="summary-val" style="color:${meta.color}">${stats.w[k]}</span>
        <span class="summary-val" style="color:${meta.color}">${stats.b[k]}</span>
      `;
      summaryGridEl.appendChild(row);
    });
  }

  // Stockfish Analysis Pipeline
  async function startAnalysisFromModal() {
    if (analyzing) return;
    let rawPgn = pgnInput.value.trim();
    if (!rawPgn) {
      showModalError("Iltimos, PGN matnini yoki Chess.com havolasini kiriting.");
      return;
    }

    const analyzeBtn = document.getElementById("btn-analyze");

    // If user pasted a Chess.com URL, fetch the PGN from Chess.com Public API
    if (/^https?:\/\/(www\.)?chess\.com\//i.test(rawPgn)) {
      try {
        analyzeBtn.disabled = true;
        analyzeBtn.textContent = "⏳ Chess.com'dan yuklanmoqda...";
        modalError.classList.add("hidden");
        rawPgn = await fetchChessComPgn(rawPgn);
        pgnInput.value = rawPgn;
      } catch (err) {
        showModalError(err.message || "Chess.com'dan o'yinni yuklab bo'lmadi.");
        analyzeBtn.disabled = false;
        analyzeBtn.textContent = "🔍 O'yinni tahlil qilish";
        return;
      }
      analyzeBtn.disabled = false;
      analyzeBtn.textContent = "🔍 O'yinni tahlil qilish";
    }

    const chess = new Chess();
    let loaded = chess.load_pgn(rawPgn);
    if (!loaded) {
      const cleaned = sanitizePgn(rawPgn);
      loaded = chess.load_pgn(cleaned);
    }
    if (!loaded) {
      showModalError("PGN formati noto'g'ri. Chess.com yoki Lichess PGN matnini tekshiring.");
      return;
    }

    const history = chess.history({ verbose: true });
    if (!history.length) {
      showModalError("PGN ichida yurishlar topilmadi.");
      return;
    }

    gameHeaders = chess.header();
    openingNameEl.textContent = gameHeaders.Opening || gameHeaders.ECO || "";
    updatePlayerBars();

    // Build initial positions list
    const replay = new Chess();
    positions = [{ fen: replay.fen(), move: null, eval: { cp: 20, mate: null } }];
    for (const m of history) {
      replay.move(m);
      positions.push({
        fen: replay.fen(),
        move: m,
        eval: { cp: 0, mate: null },
        bestUci: null,
        bestSan: null,
        cls: "good",
        cpLoss: 0,
        comment: "Tahlil kutilmoqda..."
      });
    }

    closeModal();
    currentPly = 0;
    renderMovesList();
    renderPosition(0);

    const depth = parseInt(depthSelect.value, 10) || 13;
    await runStockfishReview(depth);
  }

  function showModalError(msg) {
    modalError.textContent = msg;
    modalError.classList.remove("hidden");
  }

  function sanitizePgn(pgn) {
    return pgn
      .replace(/\r\n/g, "\n")
      .replace(/\{[^}]*\}/g, "")
      .replace(/;[^\n]*/g, "")
      .replace(/\s+/g, " ")
      .replace(/\]\s+\[/g, "]\n[")
      .replace(/\]\s+(\d+\.)/g, "]\n\n$1")
      .trim();
  }

  async function fetchChessComPgn(urlStr) {
    if (window.location.protocol === "file:") {
      throw new Error("Ilova file:// orqali ochilgan. Iltimos, Desktopdagi start.bat ni bosing yoki http://localhost:8765 manzilini oching.");
    }

    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch {
      throw new Error("Havola (URL) noto'g'ri formatda.");
    }

    let username = parsed.searchParams.get("username");
    if (!username) {
      username = window.prompt("Chess.com foydalanuvchi nomingizni (username) kiriting:", "");
      if (!username || !username.trim()) {
        throw new Error("Foydalanuvchi nomi kiritilmadi.");
      }
      username = username.trim();
    }

    const apiUrl = `/api/chesscom?url=${encodeURIComponent(urlStr)}&username=${encodeURIComponent(username)}`;
    const res = await fetch(apiUrl);
    const data = await res.json();
    if (!res.ok || !data.pgn) {
      throw new Error(data.error || "Chess.com'dan o'yinni yuklab bo'lmadi.");
    }
    return data.pgn;
  }

  function ensureWorker() {
    if (stockfishWorker) return stockfishWorker;
    stockfishWorker = new Worker("lib/stockfish.js");
    return stockfishWorker;
  }

  function initUci(worker) {
    return new Promise((resolve) => {
      const handler = (e) => {
        if (typeof e.data === "string" && e.data.includes("uciok")) {
          worker.removeEventListener("message", handler);
          resolve();
        }
      };
      worker.addEventListener("message", handler);
      worker.postMessage("uci");
    });
  }

  function evaluatePosition(worker, fen, depth) {
    const chess = new Chess(fen);
    if (chess.game_over()) {
      if (chess.in_checkmate()) {
        const mateForWhite = chess.turn() === "b" ? 1 : -1;
        return Promise.resolve({ cp: mateForWhite * 10000, mate: mateForWhite, bestUci: null });
      }
      return Promise.resolve({ cp: 0, mate: null, bestUci: null });
    }

    const sideToMove = fen.split(" ")[1];
    const sign = sideToMove === "w" ? 1 : -1;

    return new Promise((resolve) => {
      let lastEval = { cp: 0, mate: null };
      const handler = (e) => {
        const line = typeof e.data === "string" ? e.data : "";
        if (line.startsWith("info ") && line.includes(" score ")) {
          const cpMatch = line.match(/score cp (-?\d+)/);
          const mateMatch = line.match(/score mate (-?\d+)/);
          if (mateMatch) {
            lastEval = { cp: null, mate: parseInt(mateMatch[1], 10) * sign };
          } else if (cpMatch) {
            lastEval = { cp: parseInt(cpMatch[1], 10) * sign, mate: null };
          }
        } else if (line.startsWith("bestmove ")) {
          worker.removeEventListener("message", handler);
          const best = line.split(" ")[1];
          resolve({
            cp: lastEval.cp,
            mate: lastEval.mate,
            bestUci: best && best !== "(none)" ? best : null
          });
        }
      };

      worker.addEventListener("message", handler);
      worker.postMessage("position fen " + fen);
      worker.postMessage("go depth " + depth);
    });
  }

  async function runStockfishReview(depth) {
    analyzing = true;
    progressCard.classList.remove("hidden");
    topAccEl.classList.add("hidden");
    bottomAccEl.classList.add("hidden");

    const worker = ensureWorker();
    await initUci(worker);

    const total = positions.length;
    const rawResults = [];

    for (let i = 0; i < total; i++) {
      const pct = Math.round(((i + 1) / total) * 100);
      progressText.textContent = `Stockfish tahlili: ${i + 1} / ${total} holat`;
      progressPct.textContent = pct + "%";
      progressFill.style.width = pct + "%";

      const res = await evaluatePosition(worker, positions[i].fen, depth);
      rawResults.push(res);
      positions[i].eval = { cp: res.cp, mate: res.mate };
    }

    const stats = {
      w: { brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, book: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
      b: { brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, book: 0, inaccuracy: 0, mistake: 0, blunder: 0 }
    };
    const accList = { w: [], b: [] };

    for (let i = 1; i < total; i++) {
      const prev = rawResults[i - 1];
      const curr = rawResults[i];
      const pos = positions[i];
      const color = pos.move.color;

      const bestUci = prev.bestUci;
      pos.bestUci = bestUci;
      pos.bestSan = uciToSan(positions[i - 1].fen, bestUci);

      const prevCp = evalToNumericCp(prev);
      const currCp = evalToNumericCp(curr);

      // Loss from the moving player's perspective
      const cpLoss = Math.max(0, color === "w" ? prevCp - currCp : currCp - prevCp);
      pos.cpLoss = cpLoss;

      // Accuracy for this move
      const wpBefore = winProb(color === "w" ? prevCp : -prevCp);
      const wpAfter = winProb(color === "w" ? currCp : -currCp);
      const wpDrop = Math.max(0, wpBefore - wpAfter);
      const moveAcc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * wpDrop) - 3.1669));
      accList[color].push(moveAcc);

      const playedUci = pos.move.from + pos.move.to + (pos.move.promotion || "");
      const isEngineBest = bestUci && playedUci === bestUci;
      const matDrop = materialBalance(positions[i - 1].fen, color) - materialBalance(pos.fen, color);
      const allowsSacrifice = isCaptureOrSacrifice(pos.fen, curr.bestUci, color);

      pos.cls = classifyMove({
        ply: i,
        wpDrop,
        isEngineBest,
        isSacrifice: matDrop >= 2 || allowsSacrifice,
        currCpForMover: color === "w" ? currCp : -currCp
      });
      stats[color][pos.cls]++;
      pos.comment = buildUzbekComment(pos);
    }

    const wAcc = average(accList.w);
    const bAcc = average(accList.b);
    showAccuracy(wAcc, bAcc);
    renderSummary(stats);
    renderMovesList();
    renderPosition(currentPly);

    progressCard.classList.add("hidden");
    analyzing = false;
  }

  function evalToNumericCp(ev) {
    if (ev.mate !== null && ev.mate !== undefined) {
      return ev.mate > 0 ? 10000 - ev.mate * 20 : -10000 - ev.mate * 20;
    }
    return ev.cp || 0;
  }

  function winProb(cp) {
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  }

  function materialBalance(fen, color) {
    const board = new Chess(fen).board();
    let total = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p) {
          const val = PIECE_VALUES[p.type] || 0;
          total += p.color === color ? val : -val;
        }
      }
    }
    return total;
  }

  function isCaptureOrSacrifice(fenAfterMove, opponentBestUci, moverColor) {
    if (!opponentBestUci || opponentBestUci.length < 4) return false;
    const chess = new Chess(fenAfterMove);
    const fromSq = opponentBestUci.slice(0, 2);
    const toSq = opponentBestUci.slice(2, 4);
    const attacker = chess.get(fromSq);
    const target = chess.get(toSq);
    if (!attacker || !target || target.color !== moverColor) return false;
    const gain = (PIECE_VALUES[target.type] || 0) - (PIECE_VALUES[attacker.type] || 0);
    return gain >= 2 || (PIECE_VALUES[target.type] || 0) >= 3;
  }

  function classifyMove({ ply, wpDrop, isEngineBest, isSacrifice, currCpForMover }) {
    if (ply <= 6 && wpDrop <= 2.5) return "book";
    if (isSacrifice && wpDrop <= 4.0 && currCpForMover >= -40) return "brilliant";
    if (isEngineBest || wpDrop <= 0.8) return "best";
    if (wpDrop <= 2.5) return "excellent";
    if (wpDrop <= 5.5) return "good";
    if (wpDrop <= 10.5) return "inaccuracy";
    if (wpDrop <= 20.0) return "mistake";
    return "blunder";
  }

  function buildUzbekComment(pos) {
    const best = pos.bestSan ? `${pos.bestSan}` : "";
    switch (pos.cls) {
      case "book":
        return `${pos.move.san} — klassik debyut nazariyasiga mos yurish.`;
      case "brilliant":
        return `Ajoyib qurbonlik! ${pos.move.san} yurishi moddiy ustunlikni berib, kuchli hujum yoki hal qiluvchi ustunlik yaratadi.`;
      case "best":
        return `${pos.move.san} — ushbu holatdagi eng kuchli va aniq yurish!`;
      case "excellent":
        return `${pos.move.san} juda kuchli yurish, pozitsiyani mustahkam ushlab turibdi.`;
      case "good":
        return `${pos.move.san} yaxshi va xavfsiz yurish.${best && best !== pos.move.san ? ` Yana ham aniqroq variant: ${best}.` : ""}`;
      case "inaccuracy":
        return `${pos.move.san} biroz noaniq yurish. Buning o'rniga ${best} yurish yaxshiroq edi.`;
      case "mistake":
        return `${pos.move.san} xato yurish bo'ldi va ustunlikni boy berdi. Tavsiya etilgan yurish: ${best}.`;
      case "blunder":
        return `Qo'pol xato! ${pos.move.san} o'yin taqdirini raqib foydasiga o'zgartirishi mumkin. Eng yaxshi himoya/javob: ${best}.`;
      default:
        return `${pos.move.san} yurishi bajarildi.`;
    }
  }

  function uciToSan(fen, uci) {
    if (!uci || uci.length < 4) return null;
    const chess = new Chess(fen);
    const moveObj = {
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined
    };
    const res = chess.move(moveObj);
    return res ? res.san : uci;
  }

  function formatEval(ev) {
    if (!ev) return "0.0";
    if (ev.mate !== null && ev.mate !== undefined) {
      return (ev.mate > 0 ? "+M" : "-M") + Math.abs(ev.mate);
    }
    const val = ((ev.cp || 0) / 100).toFixed(2);
    return (ev.cp || 0) > 0 ? "+" + val : val;
  }

  function average(arr) {
    if (!arr.length) return 0;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  }

  function showAccuracy(wAcc, bAcc) {
    const wText = wAcc.toFixed(1) + "%";
    const bText = bAcc.toFixed(1) + "%";
    if (flipped) {
      topAccEl.textContent = wText;
      bottomAccEl.textContent = bText;
    } else {
      topAccEl.textContent = bText;
      bottomAccEl.textContent = wText;
    }
    topAccEl.classList.remove("hidden");
    bottomAccEl.classList.remove("hidden");
  }
})();
