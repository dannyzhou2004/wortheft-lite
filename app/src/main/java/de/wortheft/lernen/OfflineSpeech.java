package de.wortheft.lernen;

import android.content.res.AssetManager;
import android.content.res.AssetFileDescriptor;
import android.content.Intent;
import android.net.Uri;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.k2fsa.sherpa.onnx.GeneratedAudio;
import com.k2fsa.sherpa.onnx.GenerationConfig;
import com.k2fsa.sherpa.onnx.OfflineTts;
import com.k2fsa.sherpa.onnx.OfflineTtsConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsSupertonicModelConfig;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicInteger;

final class OfflineSpeech {
    private static final String MODEL_ASSETS = "local-tts/";
    private static final String[] MODEL_FILES = {"duration_predictor.int8.onnx", "text_encoder.int8.onnx",
            "vector_estimator.int8.onnx", "vocoder.int8.onnx", "tts.json", "unicode_indexer.bin", "voice.bin"};
    private final StudyActivity activity;
    private final WebView page;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicInteger sequence = new AtomicInteger();
    private volatile boolean active;
    private volatile boolean closed;
    private OfflineTts engine;
    boolean availableForBuild() { return true; }
    private MediaPlayer player;
    private File playingFile;
    OfflineSpeech(StudyActivity activity, WebView page) {
        this.activity = activity;
        this.page = page;
        File[] leftovers = activity.getCacheDir().listFiles((dir, name) ->
                (name.startsWith("offline-speech-") && name.endsWith(".wav")));
        if (leftovers != null) for (File file : leftovers) file.delete();
        File[] stagedModels = activity.getCacheDir().listFiles((dir, name) -> name.startsWith("offline-model-"));
        if (stagedModels != null) for (File folder : stagedModels) {
            if (System.currentTimeMillis() - folder.lastModified() > 600_000L) cleanModelStage(folder);
        }
    }

    void setActive(boolean value) {
        active = value;
        if (!value) cancel();
    }

    @JavascriptInterface public void cancel() {
        sequence.incrementAndGet();
        main.post(this::releasePlayer);
    }

    @JavascriptInterface public void speak(String id, String text, boolean waitForAudio, float speed) {
        enqueueSpeech(id, text, waitForAudio, speed);
    }

    private void enqueueSpeech(String id, String text, boolean waitForAudio, float speed) {
        if (id == null || !id.matches("[0-9]{1,14}") || closed) return;
        if (text == null || text.trim().isEmpty() || text.length() > 650 || !text.matches("(?s).*\\p{IsLatin}.*") || !active) {
            main.post(() -> reply(id, false, "请输入最多 650 字的德语文本。", 0));
            return;
        }
        int ticket = sequence.incrementAndGet();
        main.post(this::releasePlayer);
        float rate = Float.isFinite(speed) ? Math.max(.60f, Math.min(1.40f, speed)) : 1f;
        try {
            worker.execute(() -> synthesize(id, ticket, text, waitForAudio, rate));
        } catch (RejectedExecutionException ignored) {
            main.post(() -> reply(id, false, "离线朗读暂不可用。", 0));
        }
    }

    @JavascriptInterface public void recorded(String id, long offset, long length, boolean wait, float speed) {
        if (closed || id == null || !id.matches("[0-9]{1,14}")) return;
        int ticket = sequence.incrementAndGet();
        main.post(() -> {
            if (!current(ticket)) return;
            float rate = Float.isFinite(speed) ? Math.min(1.5f, Math.max(.6f, speed)) : 1f;
            play(id, ticket, null, wait, 24000, rate, target -> {
                try (android.content.res.AssetFileDescriptor fd = activity.getAssets().openFd("study-speech.bank")) {
                    if (offset < 0 || length < 32 || length > 4194304 || offset > fd.getLength()-length)
                        throw new java.io.IOException("Invalid clip");
                    target.setDataSource(fd.getFileDescriptor(), fd.getStartOffset()+offset, length);
                }
            });
        });
    }

    private boolean current(int ticket) {
        return active && !closed && ticket == sequence.get();
    }

    private OfflineTts engine() throws IOException {
        if (engine != null) return engine;
        if (engine != null) { engine.release(); engine = null; }
        File directory = Files.createTempDirectory(activity.getCacheDir().toPath(), "offline-model-").toFile();
        try {
            stageModel(directory);
            String path = directory.getAbsolutePath() + File.separator;
            OfflineTtsSupertonicModelConfig voice = new OfflineTtsSupertonicModelConfig();
            voice.setDurationPredictor(path + MODEL_FILES[0]);
            voice.setTextEncoder(path + MODEL_FILES[1]);
            voice.setVectorEstimator(path + MODEL_FILES[2]);
            voice.setVocoder(path + MODEL_FILES[3]);
            voice.setTtsJson(path + MODEL_FILES[4]);
            voice.setUnicodeIndexer(path + MODEL_FILES[5]);
            voice.setVoiceStyle(path + MODEL_FILES[6]);
            OfflineTtsModelConfig model = new OfflineTtsModelConfig();
            model.setSupertonic(voice);
            model.setNumThreads(2);
            OfflineTtsConfig config = new OfflineTtsConfig();
            config.setModel(model);
            // Supertonic reads its JSON configuration from the filesystem even on Android.
            engine = new OfflineTts(null, config);
            return engine;
        } finally {
            cleanModelStage(directory);
        }
    }

    private void stageModel(File directory) throws IOException {
        byte[] buffer = new byte[65536];
        for (String file : MODEL_FILES) {
            File staged = new File(directory, file);
            try (InputStream input = activity.getAssets().open(MODEL_ASSETS + file, AssetManager.ACCESS_STREAMING);
                 FileOutputStream output = new FileOutputStream(staged)) {
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            }
            if (staged.length() == 0) throw new IOException("Empty model component " + file);
        }
    }

    private static void cleanModelStage(File directory) {
        if (!directory.isDirectory() || Files.isSymbolicLink(directory.toPath())) return;
        for (String file : MODEL_FILES) new File(directory, file).delete();
        directory.delete();
    }

    // Serialized on the speech worker. Only prefetch the current and next two heads.
    private File prepare(String text,float rate) throws IOException {
        File dir=new File(activity.getCacheDir(),"supertonic3-v1");
        if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException();
        String key;
        try{key=android.util.Base64.encodeToString(java.security.MessageDigest.getInstance("SHA-256")
                .digest((rate+"|"+text).getBytes(java.nio.charset.StandardCharsets.UTF_8)),11);}
        catch(java.security.NoSuchAlgorithmException e){throw new IOException(e);}
        File dst=new File(dir,key+".wav");
        if(dst.length()>44){dst.setLastModified(System.currentTimeMillis());return dst;}
        File tmp=null;
        try{
            GenerationConfig settings = new GenerationConfig();
            settings.setExtra(Collections.singletonMap("lang", "de"));
            settings.setSid((text.hashCode() & 1) == 0 ? 0 : 5);
            settings.setNumSteps(8);
            settings.setSpeed(rate);
            GeneratedAudio audio = engine().generateWithConfig(text, settings);
            if (audio.getSampleRate() <= 0 || audio.getSamples().length == 0) throw new IOException("Empty audio");
            tmp = File.createTempFile("offline-speech-", ".wav", activity.getCacheDir());
            if (!audio.save(tmp.getAbsolutePath()) || tmp.length() <= 44) throw new IOException("Unwritten audio");
            Files.move(tmp.toPath(),dst.toPath(),java.nio.file.StandardCopyOption.REPLACE_EXISTING);
            File[] files=dir.listFiles();
            if(files!=null){
                java.util.Arrays.sort(files,java.util.Comparator.comparingLong(File::lastModified).reversed());
                long used=dst.length();
                for(File file:files)if(!file.equals(dst)&&(used+=file.length())>32L*1024*1024)file.delete();
            }
            return dst;
        }finally{if(tmp!=null)tmp.delete();}
    }
    private final AtomicInteger warmGeneration=new AtomicInteger();
    @JavascriptInterface public void prefetch(String first,String second,String third){
        if(closed||!active)return;
        int batch=warmGeneration.incrementAndGet();
        int ticket=sequence.get();
        worker.execute(()->{
            for(String text:new String[]{first,second,third}){
                if(!current(ticket)||warmGeneration.get()!=batch)return;
                if(text==null||text.isEmpty()||text.length()>100)continue;
                try{prepare(text,1f);}catch(IOException|RuntimeException|LinkageError ignored){}
            }
        });
    }

    private void synthesize(String id, int ticket, String text, boolean wait, float rate) {
        if (!current(ticket)) return;
        File recording = null;
        try {
            File cached=prepare(text,rate);
            if(!current(ticket))return;
            recording=File.createTempFile("offline-speech-", ".wav", activity.getCacheDir());
            Files.copy(cached.toPath(),recording.toPath(),java.nio.file.StandardCopyOption.REPLACE_EXISTING);
            File result=recording;
            int sampleRate;
            try(java.io.RandomAccessFile wav=new java.io.RandomAccessFile(result,"r")){wav.seek(24);sampleRate=Integer.reverseBytes(wav.readInt());}
            main.post(() -> play(id, ticket, result, wait, sampleRate, 1f,
                    target -> target.setDataSource(result.getAbsolutePath())));
        } catch (IOException | RuntimeException | LinkageError error) {
            StackTraceElement[] frames = error.getStackTrace();
            Log.w("WortheftOffline", "Offline speech failed: " + error.getClass().getSimpleName()
                    + (frames.length > 0 ? " at " + frames[0] : ""));
            if (recording != null) recording.delete();
            main.post(() -> { if (current(ticket)) reply(id, false, "离线语音合成失败，请重试。", 0); });
        }
    }

    private interface Source { void open(MediaPlayer target) throws IOException; }

    private void play(String id, int ticket, File recording, boolean wait, int sampleRate, float speed, Source source) {
        play(id, ticket, recording, wait, sampleRate, speed, source, "default");
    }

    private void play(String id, int ticket, File recording, boolean wait, int sampleRate, float speed, Source source, String variation) {
        if (!current(ticket)) { if (recording != null) recording.delete(); return; }
        releasePlayer();
        playingFile = recording;
        boolean packed = recording == null;
        player = new MediaPlayer();
        try {
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            source.open(player);
            player.setOnPreparedListener(ready -> {
                if (ready != player || !current(ticket)) return;
                try {
                    if (speed != 1f) ready.setPlaybackParams(new PlaybackParams().allowDefaults().setSpeed(speed));
                    ready.start();
                    if (packed) android.util.Log.d("LiteAudio","cached playback started");
                    if (!wait) reply(id, true, "", sampleRate, packed, variation);
                } catch (RuntimeException error) {
                    releasePlayer();
                    reply(id, false, "无法播放离线录音。", 0);
                }
            });
            player.setOnCompletionListener(done -> {
                if (done != player) return;
                releasePlayer();
                if (wait && current(ticket)) reply(id, true, "", sampleRate, packed, variation);
            });
            player.setOnErrorListener((failed, what, extra) -> {
                if (failed == player) releasePlayer();
                if (current(ticket)) reply(id, false, "无法播放离线录音。", 0);
                return true;
            });
            player.prepareAsync();
        } catch (IOException | RuntimeException error) {
            releasePlayer();
            reply(id, false, "无法播放离线录音。", 0);
        }
    }

    private void reply(String id, boolean ok, String error, int sampleRate) {
        reply(id, ok, error, sampleRate, false);
    }

    private void reply(String id, boolean ok, String error, int sampleRate, boolean packed) {
        reply(id, ok, error, sampleRate, packed, "default");
    }

    private void reply(String id, boolean ok, String error, int sampleRate, boolean packed, String variation) {
        if (closed) return;
        String result = ok ? "{offline:true,packed:" + packed + ",sampleRate:" + sampleRate
                + ",variation:" + JSONObject.quote(variation) + "}" : JSONObject.quote(error);
        page.evaluateJavascript("window.wortheftOfflineReply?.(" + JSONObject.quote(id) + ',' + ok + ',' + result + ")", null);
    }

    private void releasePlayer() {
        if (player != null) { player.release(); player = null; }
        if (playingFile != null) { playingFile.delete(); playingFile = null; }
    }

    void close() {
        closed = true;
        setActive(false);
        worker.execute(() -> { if (engine != null) engine.release(); });
        worker.shutdown();
    }
}
