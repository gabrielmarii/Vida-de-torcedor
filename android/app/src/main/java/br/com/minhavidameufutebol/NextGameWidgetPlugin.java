package br.com.minhavidameufutebol;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Recebe do jogo (JS) o próximo jogo do time e atualiza o widget da tela inicial. */
@CapacitorPlugin(name = "NextGameWidget")
public class NextGameWidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences.Editor e = ctx.getSharedPreferences(NextGameWidget.PREFS, Context.MODE_PRIVATE).edit();
        e.putString("title", call.getString("title", ""));
        e.putString("when", call.getString("when", ""));
        e.putString("detail", call.getString("detail", ""));
        e.apply();
        NextGameWidget.refreshAll(ctx);
        call.resolve();
    }
}
