package io.opensource.laylatalmafia;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep WebView safely below the Android status bar (clock/battery) and above nav bar
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(Color.parseColor("#0D0C0E"));
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
        }

        WebView initialWebView = getBridge() != null ? getBridge().getWebView() : null;
        if (initialWebView != null) {
            initialWebView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    finish();
                    return;
                }
                webView.evaluateJavascript(
                    "(function(){ if (window.__mafiaOnHome) { return 'HOME'; } window.dispatchEvent(new CustomEvent('android-back-pressed')); return 'HANDLED'; })()",
                    value -> {
                        if ("\"HOME\"".equals(value)) {
                            moveTaskToBack(true);
                        }
                    }
                );
            }
        });
    }
}
