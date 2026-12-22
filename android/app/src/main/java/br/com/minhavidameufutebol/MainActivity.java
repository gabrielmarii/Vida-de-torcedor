package br.com.minhavidameufutebol;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NextGameWidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
