import http.server
import json
import re
import socketserver
import urllib.error
import urllib.parse
import urllib.request

PORT = 8765
USER_AGENT = "ChessReview/1.0 (local PGN viewer)"


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_chesscom_pgn(game_url: str, username: str | None) -> str:
    parsed = urllib.parse.urlparse(game_url)
    match = re.search(r"/game/(?:live|daily)/([a-zA-Z0-9-]+)", parsed.path, re.I)
    if not match:
        raise ValueError("Chess.com o'yin ID'si topilmadi (masalan: /game/live/189736043034).")
    game_id = match.group(1)

    qs = urllib.parse.parse_qs(parsed.query)
    user = (username or (qs.get("username") or [None])[0] or "").strip().lower()
    if not user:
        raise ValueError("Havolada ?username= topilmadi. Iltimos, Chess.com nikingizni kiriting.")

    arch_url = f"https://api.chess.com/pub/player/{urllib.parse.quote(user)}/games/archives"
    try:
        arch_data = fetch_json(arch_url)
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            raise ValueError(f'"{user}" foydalanuvchisi Chess.com\'da topilmadi.')
        raise ValueError(f"Chess.com API xatosi: HTTP {exc.code}")

    archives = list(reversed(arch_data.get("archives") or []))
    if not archives:
        raise ValueError("Bu foydalanuvchida o'yinlar arxivi topilmadi.")

    for m_url in archives[:12]:
        try:
            m_data = fetch_json(m_url)
        except Exception:
            continue
        for g in m_data.get("games") or []:
            if (g.get("url") and game_id in g["url"]) or (g.get("pgn") and game_id in g["pgn"]):
                if g.get("pgn"):
                    return g["pgn"]

    raise ValueError("Bu o'yin yaqin oylardagi arxivdan topilmadi. PGN'ni qo'lda nusxalab qo'ying.")


class ChessReviewHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/chesscom":
            qs = urllib.parse.parse_qs(parsed.query)
            game_url = (qs.get("url") or [""])[0].strip()
            username = (qs.get("username") or [""])[0].strip() or None
            try:
                pgn = fetch_chesscom_pgn(game_url, username)
                body = json.dumps({"pgn": pgn}).encode("utf-8")
                self.send_response(200)
            except Exception as exc:
                body = json.dumps({"error": str(exc)}).encode("utf-8")
                self.send_response(400)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        super().do_GET()


if __name__ == "__main__":
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("127.0.0.1", PORT), ChessReviewHandler) as httpd:
        print(f"ChessReview server running at http://localhost:{PORT}")
        httpd.serve_forever()
