package de.wortheft.lernen;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** Provider credentials are never returned through the WebView bridge. */
public final class ModelSettings {
    private static final String ALIAS = "wortheft.model.v1";
    private static final String OPENAI = "https://api.openai.com/v1";
    private final SharedPreferences prefs;
    ModelSettings(Context context) { prefs = context.getSharedPreferences("model", Context.MODE_PRIVATE); }

    @JavascriptInterface public synchronized boolean configured() {
        return hasKey(prefs.getString("base", OPENAI), false);
    }
    @JavascriptInterface public synchronized boolean clear() {
        return clearFor(prefs.getString("base", OPENAI), false);
    }
    private static String baseOf(String input) throws Exception {
        String base = input.trim().replaceAll("/+$", "");
        URI uri = new URI(base);
        if (!"https".equals(uri.getScheme()) || uri.getHost()==null || uri.getUserInfo()!=null
                || uri.getQuery()!=null || uri.getFragment()!=null || !uri.normalize().equals(uri)
                || base.endsWith("/chat/completions") || base.endsWith("/audio/speech")) throw new IllegalArgumentException();
        return base;
    }
    private String legacyBase() {
        return prefs.getString("legacyBase", prefs.getString("base", OPENAI));
    }
    private static String slot(String base, boolean audio) throws Exception {
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(base.getBytes(StandardCharsets.UTF_8));
        return (audio ? "voice." : "dictionary.") + Base64.encodeToString(hash, Base64.NO_WRAP | Base64.URL_SAFE) + ".";
    }
    @JavascriptInterface public synchronized boolean hasKey(String input, boolean audio) {
        try {
            String base = baseOf(input);
            return prefs.contains(slot(base, audio)+"ciphertext")
                || (!audio && base.equals(legacyBase()) && prefs.contains("ciphertext"));
        } catch (Exception error) { return false; }
    }
    @JavascriptInterface public synchronized boolean clearFor(String input, boolean audio) {
        try {
            String base = baseOf(input), prefix = slot(base, audio);
            SharedPreferences.Editor edit = prefs.edit().remove(prefix+"ciphertext").remove(prefix+"iv");
            if (!audio && base.equals(legacyBase())) edit.remove("ciphertext").remove("iv");
            if (!audio && base.equals(prefs.getString("base", OPENAI))) edit.putBoolean("enabled", false);
            return edit.commit();
        } catch (Exception error) { return false; }
    }

    private static SecretKey secret(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (!store.containsAlias(ALIAS) && create) {
            KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            gen.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
            return gen.generateKey();
        }
        return (SecretKey) store.getKey(ALIAS, null);
    }

    private void encrypt(SharedPreferences.Editor editor, String prefix, String key) throws Exception {
        if (key.isEmpty() || key.length() > 4096 || key.chars().anyMatch(c -> c < 33 || c > 126))
            throw new IllegalArgumentException();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, secret(true));
        editor.putString(prefix+"iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
              .putString(prefix+"ciphertext", Base64.encodeToString(cipher.doFinal(key.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP));
    }

    @JavascriptInterface public synchronized boolean store(String key) {
        try {
            SharedPreferences.Editor edit = prefs.edit();
            encrypt(edit, slot(prefs.getString("base", OPENAI), false), key.trim());
            return edit.commit();
        } catch (Exception error) { return false; }
    }

    synchronized String keyFor(JSONObject snapshot, boolean audio) throws Exception {
        JSONObject current = config();
        String setting = audio ? "ttsBase" : "base";
        String base = snapshot.getString(setting);
        String enabledSetting=audio?"ttsEnabled":"enabled";
        if (!snapshot.getBoolean(enabledSetting) || !current.getBoolean(enabledSetting)
                || !base.equals(current.getString(setting))) throw new IllegalStateException();
        String prefix = slot(base, audio);
        if (audio && !prefs.contains(prefix+"ciphertext") && base.equals(current.getString("base")))
            prefix = slot(base, false);
        if (!prefs.contains(prefix+"ciphertext") && base.equals(legacyBase())
                && (!audio || base.equals(current.getString("base")))) prefix = "";
        if (!prefs.contains(prefix+"ciphertext")) throw new IllegalStateException();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, secret(false), new GCMParameterSpec(128,
                Base64.decode(prefs.getString(prefix+"iv", ""), Base64.DEFAULT)));
        return new String(cipher.doFinal(Base64.decode(prefs.getString(prefix+"ciphertext", ""), Base64.DEFAULT)), StandardCharsets.UTF_8);
    }

    synchronized JSONObject config() throws Exception {
        String base = prefs.getString("base", OPENAI);
        String ttsBase = prefs.getString("ttsBase", base);
        return new JSONObject().put("base", base).put("ttsBase", ttsBase)
            .put("ttsEnabled",prefs.getBoolean("ttsEnabled",prefs.getBoolean("enabled",false)&&!prefs.getString("ttsModel","").isEmpty()))
            .put("jsonMode", prefs.getBoolean("jsonMode", true))
            .put("model", prefs.getString("model", "gpt-4o-mini"))
            .put("ttsModel", prefs.getString("ttsModel", "")).put("voice", prefs.getString("voice", "alloy"))
            .put("enabled", prefs.getBoolean("enabled", false)).put("configured", configured());
    }
    @JavascriptInterface public synchronized String options() {
        try { return config().toString(); } catch (Exception error) { return "{}"; }
    }
    @JavascriptInterface public synchronized boolean configure(String raw, String key, String ttsKey) {
        if (raw == null || raw.length() > 4096 || key == null || ttsKey == null) return false;
        try {
            JSONObject v = new JSONObject(raw);
            String base = baseOf(v.getString("base"));
            String ttsBase = baseOf(v.getString("ttsBase"));
            String model = v.getString("model").trim(), tts = v.getString("ttsModel").trim(), voice = v.getString("voice").trim();
            String pattern = "[a-zA-Z0-9._:/-]{1,128}";
            if (!model.matches(pattern) || (!tts.isEmpty() && (!tts.matches(pattern) || !voice.matches(pattern)))) return false;
            boolean enabled = v.getBoolean("enabled");
            boolean ttsEnabled=v.optBoolean("ttsEnabled",false);
            if (enabled && key.trim().isEmpty() && !hasKey(base, false)) return false;
            if(ttsEnabled&&(tts.isEmpty()||(!hasKey(ttsBase,true)&&ttsKey.trim().isEmpty()
                &&!(base.equals(ttsBase)&&(hasKey(base,false)||!key.trim().isEmpty())))))return false;
            SharedPreferences.Editor edit = prefs.edit().putString("legacyBase", legacyBase());
            if (!key.trim().isEmpty()) encrypt(edit, slot(base,false), key.trim());
            if (!ttsKey.trim().isEmpty()) encrypt(edit, slot(ttsBase,true), ttsKey.trim());
            return edit.putString("base",base).putString("model",model).putString("ttsModel",tts)
                .putString("ttsBase",ttsBase).putBoolean("ttsEnabled",ttsEnabled).putBoolean("jsonMode",v.optBoolean("jsonMode",true))
                .putString("voice",voice).putBoolean("enabled",enabled).commit();
        } catch (Exception error) { return false; }
    }
}
