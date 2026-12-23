using Godot;

namespace Backrooms.Game;

/// <summary>Telegram Mini App bridge for the web export (window.Telegram.WebApp).</summary>
public static class TelegramBridge
{
    public static bool IsWeb => OS.HasFeature("web");

    public static bool IsTelegram =>
        IsWeb && JavaScriptBridge.Eval("!!(window.Telegram && window.Telegram.WebApp)", true).AsBool();

    public static string InitData =>
        IsWeb ? JavaScriptBridge.Eval("(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) || ''", true).AsString() : "";

    public static void Ready()
    {
        if (!IsTelegram) return;
        JavaScriptBridge.Eval("window.Telegram.WebApp.ready(); window.Telegram.WebApp.expand();", true);
    }
}
