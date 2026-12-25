package jp.flowview.android;

import android.net.Uri;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.List;
import java.util.function.Consumer;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoView;
import org.mozilla.geckoview.WebExtension;

/** Owns only the secondary session. The playback session stays attached to its view. */
final class GeminiPanel {
    private final LinearLayout panel;
    private final TextView origin;
    private final GeckoView view;
    final GeckoSession session = new GeckoSession();
    private String pendingUrl;

    GeminiPanel(FlowUi ui, LinearLayout column, String videoUrl, Consumer<String> copy, Runnable close) {
        pendingUrl = videoUrl;
        panel = ui.column();
        LinearLayout bar = ui.row();
        bar.setPadding(ui.dp(8), 0, 0, 0);
        origin = ui.text("gemini.google.com", 14, FlowUi.TEXT);
        origin.setSingleLine(true);
        origin.setEllipsize(android.text.TextUtils.TruncateAt.MIDDLE);
        bar.addView(origin, new LinearLayout.LayoutParams(0, -2, 1));
        bar.addView(ui.icon("copy", "動画URLをコピー", () -> copy.accept(videoUrl), false),
                new LinearLayout.LayoutParams(ui.dp(48), ui.dp(48)));
        ui.splitControls(bar, panel);
        bar.addView(ui.icon("close", "Geminiを閉じる", close, false),
                new LinearLayout.LayoutParams(ui.dp(48), ui.dp(48)));
        panel.addView(bar);
        view = new GeckoView(ui.a);
        panel.addView(view, new LinearLayout.LayoutParams(-1, 0, 1));
        column.addView(panel, new LinearLayout.LayoutParams(-1, 0, 1));
    }

    void open(GeckoRuntime runtime, WebExtension extension) {
        session.open(runtime);
        view.setSession(session);
        if (extension != null) {
            session.getWebExtensionController().setMessageDelegate(extension, new WebExtension.MessageDelegate() {
                @Override public GeckoResult<Object> onMessage(String app, Object message, WebExtension.MessageSender sender) {
                    if (sender.session != session || !sender.isTopLevel() || sender.url == null
                            || !sender.url.startsWith("https://gemini.google.com/")) return null;
                    if ("draft".equals(message)) return GeckoResult.fromValue(pendingUrl);
                    if ("handled".equals(message)) pendingUrl = null;
                    return null;
                }
            }, "satimod_gemini");
        }
        session.loadUri("https://gemini.google.com/app");
    }

    void setOrigin(String host) {
        origin.setText(host);
    }

    void dismiss(LinearLayout column) {
        pendingUrl = null;
        view.releaseSession();
        if (session.isOpen()) session.close();
        column.removeView(panel);
    }

    // Keep just the video's identity. Playlist, tracking and account-specific parameters stay local.
    static String videoUrl(String url) {
        Uri uri = Uri.parse(url);
        if (!"https".equals(uri.getScheme()) || uri.getUserInfo() != null
                || (uri.getPort() != -1 && uri.getPort() != 443)) return null;
        String host = uri.getHost();
        List<String> path = uri.getPathSegments();
        String id = null;
        if ("youtu.be".equals(host) && path.size() == 1) {
            id = path.get(0);
        } else if ("youtube.com".equals(host) || "m.youtube.com".equals(host) || "www.youtube.com".equals(host)) {
            if (path.size() == 1 && "watch".equals(path.get(0))) id = uri.getQueryParameter("v");
            if (path.size() == 2 && ("shorts".equals(path.get(0)) || "live".equals(path.get(0))
                    || "embed".equals(path.get(0)))) id = path.get(1);
        }
        return id != null && id.matches("[A-Za-z0-9_-]{11}") ? "https://www.youtube.com/watch?v=" + id : null;
    }
}
