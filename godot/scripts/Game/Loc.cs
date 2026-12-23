using Godot;

namespace Backrooms.Game;

/// <summary>
/// EN/RU text helper backed by Godot's TranslationServer. Literal strings are
/// imported from assets/i18n/translations.csv; interpolated strings fall back
/// to the passed Russian argument.
/// </summary>
public static class Loc
{
    private static bool _ru;
    private static bool _loaded;

    public static bool Ru
    {
        get => _ru;
        set
        {
            _ru = value;
            EnsureLoaded();
            TranslationServer.SetLocale(value ? "ru" : "en");
        }
    }

    private static void EnsureLoaded()
    {
        if (_loaded) return;
        _loaded = true;
        foreach (var locale in new[] { "en", "ru" })
        {
            string path = $"res://assets/i18n/translations.{locale}.translation";
            if (!ResourceLoader.Exists(path)) continue;
            var translation = GD.Load<Translation>(path);
            if (translation != null) TranslationServer.AddTranslation(translation);
        }
    }

    public static string T(string en, string ru)
    {
        if (!_ru) return en;
        string translated = TranslationServer.Translate(en);
        return translated == en ? ru : translated;
    }
}
