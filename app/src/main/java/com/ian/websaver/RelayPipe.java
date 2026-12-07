package com.ian.websaver;

import android.content.Context;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * 公用中繼（Piping Server）傳檔：改由原生程式在背景傳，App 切到背景、從最近使用滑掉也繼續等對方來拿。
 * 格式跟網頁版一樣（get.html 不用改）：
 *   PUT {srv}/ws-{id}-m  → AES-GCM(manifest JSON)
 *   PUT {srv}/ws-{id}-{i} → 每 6 MB 一塊：[4 bytes 長度][12 bytes IV][密文＋16 bytes 標籤]…
 * 前景服務（KeepAlive）讓程式不會被系統收掉；通知列顯示進度。
 */
final class RelayPipe {
    private RelayPipe() {}
    static final int CHUNK = 6 * 1024 * 1024;
    private static volatile Thread cur;
    private static volatile boolean cancel;
    private static volatile HttpURLConnection conn;
    private static volatile String state = "";

    static boolean busy() { Thread t = cur; return t != null && t.isAlive(); }
    static String state() { return state; }

    static void cancel(Context c) {
        cancel = true;
        try { HttpURLConnection h = conn; if (h != null) h.disconnect(); } catch (Throwable t) { /* ignore */ }
        KeepAlive.set(c, "relay", null);
    }

    /** cfg: {srv, id, key(base64url 16 bytes), files:[{id,name}]} */
    static String start(final Context ctx, final String cfgJson) {
        if (busy()) return "busy";
        final Context app = ctx.getApplicationContext();
        try {
            final JSONObject cfg = new JSONObject(cfgJson);
            final String srv = cfg.optString("srv").replaceAll("/+$", "");
            final String id = cfg.optString("id");
            final byte[] key = Base64.decode(cfg.optString("key"), Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
            final JSONArray fs = cfg.optJSONArray("files");
            if (srv.isEmpty() || id.isEmpty() || key.length != 16 || fs == null || fs.length() == 0) return "bad";
            final Lib lib = Lib.get(app);
            final File[] files = new File[fs.length()];
            final String[] names = new String[fs.length()];
            final JSONObject man = new JSONObject();
            man.put("v", 1); man.put("cs", CHUNK);
            JSONArray mf = new JSONArray();
            for (int i = 0; i < fs.length(); i++) {
                JSONObject f = fs.getJSONObject(i);
                files[i] = lib.fileOf(f.optString("id"));
                names[i] = f.optString("name");
                if (files[i] == null || !files[i].exists()) return "nofile";
                long s = files[i].length();
                mf.put(new JSONObject().put("n", names[i]).put("s", s).put("c", Math.max(1, (int) ((s + CHUNK - 1) / CHUNK))));
            }
            man.put("files", mf);
            cancel = false;
            set(app, "wait", -1, "", "公用中繼：等待對方打開連結…");
            cur = new Thread(new Runnable() { @Override public void run() {
                try {
                    put(srv + "/ws-" + id + "-m", null, enc(key, man.toString().getBytes("UTF-8")), null);
                    for (int i = 0; i < files.length && !cancel; i++) {
                        set(app, "send", i, names[i], "公用中繼：傳送中（" + (i + 1) + "/" + files.length + "）" + names[i]);
                        put(srv + "/ws-" + id + "-" + i, files[i], null, key);
                    }
                    if (cancel) { set(app, "cancel", -1, "", null); return; }
                    set(app, "done", -1, "", null);
                    MainActivity.toast("✓ 公用中繼：全部傳完了");
                } catch (Throwable e) {
                    if (cancel) set(app, "cancel", -1, "", null);
                    else { set(app, "err", -1, String.valueOf(e.getMessage()), null); MainActivity.toast("公用中繼傳送失敗：" + e.getMessage()); }
                } finally { conn = null; KeepAlive.set(app, "relay", null); }
            } }, "relay-pipe");
            cur.start();
            return "ok";
        } catch (Throwable e) { return "err:" + e.getMessage(); }
    }

    private static void set(Context c, String s, int i, String name, String note) {
        state = s;
        if (note != null) KeepAlive.set(c, "relay", note);
        try { MainActivity.emit("relayPipe", new JSONObject().put("s", s).put("i", i).put("name", name).toString()); } catch (Throwable t) { /* ignore */ }
    }

    private static byte[] enc(byte[] key, byte[] plain) throws Exception {
        byte[] iv = new byte[12]; new SecureRandom().nextBytes(iv);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        byte[] ct = c.doFinal(plain);
        byte[] out = new byte[12 + ct.length];
        System.arraycopy(iv, 0, out, 0, 12); System.arraycopy(ct, 0, out, 12, ct.length);
        return out;
    }

    /** 送一個 PUT：body 是現成的資料，或是一個檔案（邊讀邊加密，一次只在記憶體放一塊）。對方開始下載時這個連線才會真的傳出去 */
    private static void put(String url, File file, byte[] body, byte[] key) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        conn = h;
        h.setRequestMethod("PUT");
        h.setDoOutput(true);
        h.setConnectTimeout(30000);
        h.setReadTimeout(0);
        h.setRequestProperty("Content-Type", "application/octet-stream");
        if (body != null) h.setFixedLengthStreamingMode(body.length);
        else {
            long n = file.length(), chunks = Math.max(1, (n + CHUNK - 1) / CHUNK);
            h.setFixedLengthStreamingMode(n + chunks * (4 + 12 + 16));
        }
        OutputStream out = h.getOutputStream();
        try {
            if (body != null) out.write(body);
            else {
                InputStream in = new FileInputStream(file);
                try {
                    byte[] buf = new byte[CHUNK];
                    long left = file.length();
                    boolean first = true;
                    while (left > 0 || first) {
                        first = false;
                        int want = (int) Math.min(CHUNK, left), got = 0;
                        while (got < want) { int r = in.read(buf, got, want - got); if (r < 0) break; got += r; }
                        if (cancel) throw new Exception("已取消");
                        byte[] part = new byte[got]; System.arraycopy(buf, 0, part, 0, got);
                        byte[] e = enc(key, part);
                        out.write(new byte[]{(byte) (e.length >>> 24), (byte) (e.length >>> 16), (byte) (e.length >>> 8), (byte) e.length});
                        out.write(e);
                        left -= got;
                        if (got == 0) break;
                    }
                } finally { try { in.close(); } catch (Throwable t) { /* ignore */ } }
            }
            out.flush();
        } finally { try { out.close(); } catch (Throwable t) { /* ignore */ } }
        int code = h.getResponseCode();
        try { InputStream r = code < 400 ? h.getInputStream() : h.getErrorStream(); if (r != null) { byte[] b = new byte[4096]; while (r.read(b) > 0) { /* drain */ } r.close(); } } catch (Throwable t) { /* ignore */ }
        h.disconnect();
        if (code >= 400) throw new Exception("中繼站回應 " + code);
    }
}
