package app.lupus;

import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/** The same small server as server/main.cjs: game page plus message relay between the host page and the guests. */
final class LanServer {
    interface Files { byte[] read(String name); }

    private static final int MAX_CLIENTS = 48, MAX_CONNECTIONS = 160;
    private static final String CSP = "default-src 'self'; connect-src 'self' ws:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
    private static final byte[] END = new byte[0];

    private final Files files;
    private final String key;
    private final Map<String, Peer> clients = new ConcurrentHashMap<>();
    private final AtomicInteger next = new AtomicInteger(1), connections = new AtomicInteger();
    private volatile Peer host;
    private ServerSocket server;
    int port;

    LanServer(Files files, String key) { this.files = files; this.key = key; }

    void start(int wanted) throws IOException {
        IOException last = null;
        for (int p = wanted; p <= wanted + 10; p++) {
            ServerSocket s = new ServerSocket();
            try {
                s.setReuseAddress(true);
                s.bind(new InetSocketAddress(p));
                server = s;
                port = p;
                Thread t = new Thread(this::accept, "lupus-accept");
                t.setDaemon(true);
                t.start();
                return;
            } catch (IOException e) { last = e; s.close(); }
        }
        throw last;
    }

    void stop() {
        try { server.close(); } catch (IOException ignored) { }
        Peer h = host;
        if (h != null) h.close();
        for (Peer c : clients.values()) c.close();
    }

    private void accept() {
        while (!server.isClosed()) {
            try {
                Socket s = server.accept();
                if (connections.incrementAndGet() > MAX_CONNECTIONS) { connections.decrementAndGet(); s.close(); continue; }
                Thread t = new Thread(() -> {
                    try (Socket x = s) { serve(x); } catch (Exception ignored) { /* the other side left or sent nonsense */ } finally { connections.decrementAndGet(); }
                }, "lupus-peer");
                t.setDaemon(true);
                t.start();
            } catch (IOException e) { if (server.isClosed()) return; }
        }
    }

    private static String line(InputStream in) throws IOException {
        StringBuilder b = new StringBuilder();
        for (int c; (c = in.read()) != '\n'; ) {
            if (c < 0) throw new EOFException();
            if (b.length() > 8192) throw new IOException("header too long");
            if (c != '\r') b.append((char) c);
        }
        return b.toString();
    }

    private void serve(Socket s) throws Exception {
        s.setSoTimeout(10000);
        s.setTcpNoDelay(true);
        InputStream in = new BufferedInputStream(s.getInputStream());
        OutputStream out = s.getOutputStream();
        String[] first = line(in).split(" ");
        Map<String, String> head = new HashMap<>();
        for (String l; !(l = line(in)).isEmpty(); ) {
            int i = l.indexOf(':');
            if (head.size() > 60) return;
            if (i > 0) head.put(l.substring(0, i).trim().toLowerCase(Locale.ROOT), l.substring(i + 1).trim());
        }
        if (first.length < 2) return;
        String target = first[1], query = "";
        int q = target.indexOf('?');
        if (q >= 0) { query = target.substring(q + 1); target = target.substring(0, q); }
        if ("websocket".equalsIgnoreCase(head.get("upgrade"))) { socket(s, in, out, target, query, head); return; }

        String name = target.equals("/") ? "index.html" : target.startsWith("/") ? target.substring(1) : "..";
        boolean clean = first[0].equals("GET") && name.matches("[A-Za-z0-9_./-]+") && !name.contains("..");
        byte[] body = clean ? files.read(name) : null;
        String top = body == null ? "HTTP/1.1 404 Not Found\r\n" : "HTTP/1.1 200 OK\r\nContent-Type: " + type(name) + "; charset=utf-8\r\nContent-Security-Policy: " + CSP
                + "\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nCache-Control: no-store\r\n";
        if (body == null) body = "Not found".getBytes(StandardCharsets.UTF_8);
        out.write((top + "Content-Length: " + body.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        out.write(body);
        out.flush();
    }

    private static String type(String name) {
        switch (name.substring(name.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "svg": return "image/svg+xml";
            default: return "application/octet-stream";
        }
    }

    private void socket(Socket s, InputStream in, OutputStream out, String path, String query, Map<String, String> head) throws Exception {
        String wsKey = head.get("sec-websocket-key"), origin = head.get("origin");
        boolean sameSite = origin != null && origin.equals("http://" + head.get("host")); // other web pages must not drive the game
        boolean asHost = path.equals("/host");
        boolean allowed = asHost ? s.getInetAddress().isLoopbackAddress() && query.equals("key=" + key) : path.equals("/ws") && clients.size() < MAX_CLIENTS;
        if (wsKey == null || !sameSite || !allowed) {
            out.write("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
            return;
        }
        byte[] sha = MessageDigest.getInstance("SHA-1").digest((wsKey + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.US_ASCII));
        out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "
                + Base64.encodeToString(sha, Base64.NO_WRAP) + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        s.setSoTimeout(12000); // every peer answers a ping each 4 seconds
        Peer me = new Peer(s, new DataInputStream(in), out, asHost ? 1 << 20 : 8192);
        if (asHost) hostLoop(me); else guestLoop(me);
    }

    private void hostLoop(Peer me) throws Exception {
        Peer old = host;
        host = me;
        if (old != null) old.close();
        for (Peer c : clients.values()) c.close(); // they rejoin by themselves with their key
        try {
            me.send(info());
            for (String text; (text = me.read()) != null; ) {
                JSONObject m = new JSONObject(text);
                if (m.optString("t").equals("info")) { me.send(info()); continue; }
                Peer c = clients.get(m.optString("c"));
                if (c == null) continue;
                if (m.optBoolean("close")) c.close(); else if (m.has("d")) c.send(m.get("d").toString());
            }
        } finally {
            me.close();
            if (host == me) host = null;
        }
    }

    private void guestLoop(Peer me) throws Exception {
        String id = "c" + next.getAndIncrement();
        clients.put(id, me);
        try {
            for (String text; (text = me.read()) != null; ) {
                JSONObject d = new JSONObject(text);
                Peer h = host;
                if (h != null) h.send(new JSONObject().put("t", "msg").put("c", id).put("d", d).toString());
                else me.send("{\"t\":\"err\",\"k\":\"noHost\"}");
            }
        } finally {
            clients.remove(id);
            me.close();
            Peer h = host;
            if (h != null) h.send(new JSONObject().put("t", "close").put("c", id).toString());
        }
    }

    private String info() throws JSONException {
        return new JSONObject().put("t", "info").put("port", port).put("addresses", addresses()).put("native", "android").toString();
    }

    /** Addresses other devices can use, most likely first. Mobile data is left out: nobody can reach it. */
    static JSONArray addresses() throws JSONException {
        String[] order = {"hotspot", "wifi", "lan", "bluetooth", "virtual"};
        Map<String, List<String>> found = new HashMap<>();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                String name = n.getName().toLowerCase(Locale.ROOT);
                if (name.matches(".*(rmnet|ccmni|pdp|clat|dummy|seth|radio).*")) continue;
                String kind = name.matches("(ap|swlan|softap|wlan[1-9]|wigig).*") ? "hotspot" : name.startsWith("wlan") ? "wifi"
                        : name.matches("(bt|bnep).*") ? "bluetooth" : name.matches("(tun|tap|ppp|wg|tailscale).*") ? "virtual" : "lan";
                for (InetAddress a : Collections.list(n.getInetAddresses())) {
                    if (a instanceof Inet4Address && !a.isLinkLocalAddress()) found.computeIfAbsent(kind, k -> new ArrayList<>()).add(a.getHostAddress());
                }
            }
        } catch (IOException ignored) { /* no network */ }
        JSONArray list = new JSONArray();
        for (String kind : order) for (String ip : found.getOrDefault(kind, Collections.emptyList())) list.put(new JSONObject().put("ip", ip).put("kind", kind));
        return list;
    }

    /** One WebSocket. Writing happens on its own thread, so a slow phone never holds up the others. */
    private static final class Peer {
        private final Socket socket;
        private final DataInputStream in;
        private final OutputStream out;
        private final int limit;
        private final BlockingQueue<byte[]> queue = new ArrayBlockingQueue<>(256);

        Peer(Socket socket, DataInputStream in, OutputStream out, int limit) {
            this.socket = socket; this.in = in; this.out = out; this.limit = limit;
            Thread t = new Thread(this::write, "lupus-writer");
            t.setDaemon(true);
            t.start();
        }

        private void write() {
            try {
                long ping = System.nanoTime();
                while (!socket.isClosed()) {
                    byte[] f = queue.poll(1, TimeUnit.SECONDS);
                    if (f == END) break;
                    if (f != null) out.write(f);
                    if (System.nanoTime() - ping > 4_000_000_000L) { ping = System.nanoTime(); out.write(frame(9, END)); }
                }
            } catch (IOException | InterruptedException ignored) { /* gone */ }
            try { socket.close(); } catch (IOException ignored) { }
        }

        void send(String text) { put(frame(1, text.getBytes(StandardCharsets.UTF_8))); }
        /** Says goodbye after what is already queued. */
        void close() { put(frame(8, END)); put(END); }
        private void put(byte[] f) { if (!queue.offer(f)) try { socket.close(); } catch (IOException ignored) { } }

        static byte[] frame(int op, byte[] data) {
            int n = data.length, h = n < 126 ? 2 : n < 65536 ? 4 : 10;
            byte[] f = new byte[h + n];
            f[0] = (byte) (0x80 | op);
            f[1] = (byte) (h == 2 ? n : h == 4 ? 126 : 127);
            for (int i = 0; h > 2 && i < 4 && i < h - 2; i++) f[h - 1 - i] = (byte) (n >>> (8 * i));
            System.arraycopy(data, 0, f, h, n);
            return f;
        }

        /** Next text message, or null when the other side closes. */
        String read() throws IOException {
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            while (true) {
                int a = in.readUnsignedByte(), b = in.readUnsignedByte(), op = a & 15;
                long n = b & 127;
                if ((b & 0x80) == 0) throw new IOException("unmasked");
                if (n == 126) n = in.readUnsignedShort(); else if (n == 127) n = in.readLong();
                if (n < 0 || n + text.size() > limit) throw new IOException("too big");
                byte[] mask = new byte[4], data = new byte[(int) n];
                in.readFully(mask);
                in.readFully(data);
                for (int i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
                if (op == 8) return null;
                if (op == 9) { put(frame(10, data)); continue; }
                if (op == 10) continue;
                text.write(data);
                if ((a & 0x80) != 0) return new String(text.toByteArray(), StandardCharsets.UTF_8);
            }
        }
    }
}
