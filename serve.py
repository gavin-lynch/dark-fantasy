"""Serve this folder with caching off, plus a way for the page to save what it renders:
  POST /video/<name>?w=&h=&fps=&up=   body = one raw RGBA frame (bottom-up), sent in order -> piped into ffmpeg
  POST /video/<name>/end              closes the encoder -> work/<name>.mp4
  POST /png/<name>                    body = a PNG -> work/<name>.png (contact sheets)
Frames arrive at the low internal resolution and are scaled up `up` times with nearest neighbour,
so the pixels stay square and crisp.
  python3 serve.py [port] [--lan]
--lan also serves the game to phones and tablets on the same network (it prints the address to open); the
saving endpoints above still only answer this machine."""
import http.server, os, re, shutil, subprocess, sys, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(HERE)
FFMPEG = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
encoders = {}


class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()

    def do_POST(self):
        if self.client_address[0] not in ("127.0.0.1", "::1"):          # saving files: this machine only
            self.send_error(403); return
        url = urllib.parse.urlparse(self.path)
        data = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        img = re.fullmatch(r"/png/([A-Za-z0-9_]{1,24})", url.path)
        if img:
            os.makedirs("work", exist_ok=True)
            open(f"work/{img.group(1)}.png", "wb").write(data)
            self.send_response(204); self.end_headers(); return
        v = re.fullmatch(r"/video/([A-Za-z0-9_]{1,24})(/end)?", url.path)
        if not v:
            self.send_error(404); return
        name = v.group(1)
        if v.group(2):
            p = encoders.pop(name, None)
            if p:
                p.stdin.close(); p.wait()
        else:
            if name not in encoders:
                q = urllib.parse.parse_qs(url.query)
                w, h, fps, up = int(q["w"][0]), int(q["h"][0]), int(q["fps"][0]), int(q.get("up", ["3"])[0])
                os.makedirs("work", exist_ok=True)
                encoders[name] = subprocess.Popen(
                    [FFMPEG, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{w}x{h}", "-r", str(fps),
                     "-i", "-", "-vf", f"vflip,scale={w*up}:{h*up}:flags=neighbor", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                     "-crf", "14", "-preset", "slow", "-tune", "animation", "-movflags", "+faststart", f"work/{name}.mp4"],
                    stdin=subprocess.PIPE)
            encoders[name].stdin.write(data)
        self.send_response(204); self.end_headers()

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    lan = "--lan" in sys.argv
    port = int(args[0]) if args else 8181
    if lan:
        import socket
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("10.255.255.255", 1))                       # picks the network interface; sends nothing
            ip = s.getsockname()[0]
        except OSError:
            ip = "<this computer's address>"
        finally:
            s.close()
        print(f"Hollowmere: on this computer http://localhost:{port}  on a phone on the same Wi-Fi http://{ip}:{port}", flush=True)
    http.server.ThreadingHTTPServer(("0.0.0.0" if lan else "127.0.0.1", port), H).serve_forever()
