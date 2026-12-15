package de.wortheft.lernen;

import android.app.Activity;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.webkit.JavascriptInterface;
import java.io.IOException;
import java.util.Arrays;
import java.util.List;

final class StudySound {
    private static final List<String> CUES = Arrays.asList("right", "wrong", "slash", "hint", "start");
    private final Activity host;
    private MediaPlayer effect;
    private boolean active;

    StudySound(Activity host) { this.host = host; }

    @JavascriptInterface public void cue(String name) {
        if (CUES.contains(name)) host.runOnUiThread(() -> playCue(name));
    }

    private void playCue(String name) {
        if (!active || host.isFinishing() || host.isDestroyed()) return;
        release();
        MediaPlayer clip = new MediaPlayer();
        effect = clip;
        try (AssetFileDescriptor asset = host.getAssets().openFd("effects/" + name + ".wav")) {
            clip.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            clip.setDataSource(asset.getFileDescriptor(), asset.getStartOffset(), asset.getLength());
            clip.setOnPreparedListener(ready -> { if (effect == ready && active) ready.start(); });
            clip.setOnCompletionListener(ready -> { if (effect == ready) release(); });
            clip.setOnErrorListener((ready, code, extra) -> { if (effect == ready) release(); return true; });
            clip.prepareAsync();
        } catch (IOException | RuntimeException error) { release(); }
    }

    private void release() {
        if (effect != null) { effect.release(); effect = null; }
    }

    void setActive(boolean value) {
        active = value;
        if (!active) release();
    }
}
