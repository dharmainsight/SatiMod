package jp.flowview.android;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class GeminiPanelTest {
    @Test public void sharesOnlyTheVideoIdentity() {
        String id = "abc_def-123";
        String canonical = "https://www.youtube.com/watch?v=" + id;
        for (String source : new String[]{"https://m.youtube.com/watch?list=my-list&v=" + id,
                "https://youtube.com/shorts/" + id, "https://www.youtube.com/live/" + id,
                "https://www.youtube.com/embed/" + id, "https://youtu.be/" + id + "?si=tracking"}) {
            assertEquals(canonical, GeminiPanel.videoUrl(source));
        }
    }

    @Test public void refusesNonVideoPagesAndOtherOrigins() {
        for (String source : new String[]{"https://m.youtube.com/", "https://youtube.com/watch",
                "https://m.youtube.com/results?search_query=private", "https://youtube.com/watch?v=bad",
                "https://youtube.com.example/watch?v=abc_def-123", "https://youtu.be:8443/abc_def-123",
                "http://youtu.be/abc_def-123"}) {
            assertNull(GeminiPanel.videoUrl(source));
        }
    }
}
