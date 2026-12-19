package jp.flowview.android;

import static org.junit.Assert.*;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class WebLinkTest {
    private static final String WATCH = "https://m.youtube.com/watch?v=abc";
    private static final String HTTP = "http://example.org/text";
    private static boolean tap(String url){
        return MainActivity.shouldOpenBrowser(WATCH,url,true,false);
    }

    @Test public void descriptionLinksUseBrowser(){
        assertTrue(tap(HTTP));
        assertTrue(tap("https://example.org/text#part"));
        assertTrue(tap("https://www.youtube.com/redirect?event=video_description&q=http%3A%2F%2Fexample.org"));
    }

    @Test public void viewingAndLoginStayInSession(){
        assertFalse(tap(WATCH));
        assertFalse(tap("https://youtu.be/abc"));
        assertFalse(tap("https://accounts.google.com/ServiceLogin"));
    }

    @Test public void noExternalLaunchForAutomaticOrUnsafeNavigation(){
        assertFalse(MainActivity.shouldOpenBrowser(WATCH,HTTP,false,false));
        assertFalse(MainActivity.shouldOpenBrowser(WATCH,HTTP,true,true));
        assertFalse(MainActivity.shouldOpenBrowser("https://example.org",HTTP,true,false));
        assertFalse(tap("intent://example.org"));
        assertFalse(tap("javascript:alert(1)"));
        assertFalse(tap("https://user@example.org/"));
    }
}
