using System;
using System.Collections.Generic;
using Godot;

namespace Backrooms.Game;

/// <summary>Local save file for settings and survival records (user://backrooms_save.cfg).</summary>
public static class SaveData
{
    private const string Path = "user://backrooms_save.cfg";
    private const string Section = "backrooms";

    public static float BestSurvival { get; private set; } = -1f;
    public static int UnlockedLevels => Unlocked;
    public static float BestLevel0Time => _bestLevel0;
    public static string CampaignJson { get; private set; } = "";
    public static string PlayerName { get; private set; } = "";
    public static bool Captions { get; private set; } = true;
    public static bool Russian { get; private set; }
    public static int Quality { get; private set; } = 2;
    public static float Sensitivity { get; private set; } = 1f;
    public static float FieldOfView { get; private set; } = 72f;
    public static float Volume { get; private set; } = 1f;
    public static bool ReducedFlashes { get; private set; }
    public static bool InvertY { get; private set; }
    private static readonly HashSet<string> SurvivalTips = new();

    // Preserve legacy campaign fields without using them to choose a public mode.
    private static int Unlocked;
    private static bool SeenPrologue;
    private static float _bestLevel0 = -1f;

    private sealed class Binding(string inputAction, Key defaultKey, Key alternate = Key.None)
    {
        public readonly string InputAction = inputAction;
        public readonly Key Default = defaultKey;
        public readonly Key Alternate = alternate;
        public Key Current = defaultKey;
    }

    private static readonly Dictionary<string, Binding> Bindings = new()
    {
        ["forward"] = new("move_forward", Key.W, Key.Up),
        ["back"] = new("move_back", Key.S, Key.Down),
        ["left"] = new("move_left", Key.A, Key.Left),
        ["right"] = new("move_right", Key.D, Key.Right),
        ["sprint"] = new("sprint", Key.Shift),
        ["jump"] = new("jump", Key.Space),
        ["crouch"] = new("crouch", Key.C, Key.Ctrl),
        ["use"] = new("use", Key.E),
        ["drop"] = new("drop", Key.G),
    };

    public static void Load()
    {
        using var cfg = new ConfigFile();
        if (cfg.Load(Path) == Error.Ok)
        {
            float ReadFloat(string key, float fallback)
            {
                float value = (float)cfg.GetValue(Section, key, fallback);
                return float.IsFinite(value) ? value : fallback;
            }

            BestSurvival = ReadFloat("best_survival", -1f);
            Captions = (bool)cfg.GetValue(Section, "captions", true);
            Russian = (bool)cfg.GetValue(Section, "russian", false);
            Unlocked = Mathf.Clamp((int)cfg.GetValue(Section, "unlocked", 0), 0, 1);
            SeenPrologue = (bool)cfg.GetValue(Section, "seen_prologue", false);
            Quality = Mathf.Clamp((int)cfg.GetValue(Section, "quality", 2), 0, 2);
            Sensitivity = Mathf.Clamp(ReadFloat("sensitivity", 1f), 0.25f, 3f);
            FieldOfView = Mathf.Clamp(ReadFloat("fov", 72f), 55f, 110f);
            Volume = Mathf.Clamp(ReadFloat("volume", 1f), 0f, 1f);
            ReducedFlashes = (bool)cfg.GetValue(Section, "reduced_flashes", false);
            _bestLevel0 = ReadFloat("best_level0", -1f);
            InvertY = (bool)cfg.GetValue(Section, "invert_y", false);
            CampaignJson = cfg.GetValue(Section, "campaign_json", "").ToString() ?? "";
            PlayerName = cfg.GetValue(Section, "player_name", "").ToString() ?? "";
            SurvivalTips.Clear();
            var savedTips = cfg.GetValue(Section, "survival_tips", "").ToString() ?? "";
            foreach (var tip in savedTips.Split(',', StringSplitOptions.RemoveEmptyEntries))
                SurvivalTips.Add(tip.Trim());
            RestoreDefaultKeys();
            var used = new HashSet<Key>();
            var saved = new HashSet<string>();
            foreach (var (action, binding) in Bindings)
            {
                var key = (Key)(int)cfg.GetValue(Section, "key_" + action, (int)Key.None);
                if (!CanBind(key) || !used.Add(key)) continue;
                AssignKey(binding, key);
                saved.Add(action);
            }
            Key[] spare = { Key.G, Key.H, Key.K, Key.L, Key.V, Key.B, Key.N, Key.F, Key.E, Key.C };
            foreach (var (action, binding) in Bindings)
            {
                if (saved.Contains(action)) continue;
                if (used.Add(binding.Current)) continue;
                foreach (var key in spare)
                {
                    if (!CanBind(key) || !used.Add(key)) continue;
                    binding.Current = key;
                    break;
                }
            }
        }
        Loc.Ru = Russian;
        ApplyInputMap();
    }

    /// <summary>Register gameplay actions in Godot's InputMap from saved bindings.</summary>
    public static void ApplyInputMap()
    {
        var assigned = new HashSet<Key>();
        foreach (var binding in Bindings.Values) assigned.Add(binding.Current);
        foreach (var binding in Bindings.Values)
        {
            MapAction(binding.InputAction, binding.Current);
            // An explicit binding always wins over a secondary default.
            if (binding.Current == binding.Default && binding.Alternate != Key.None && !assigned.Contains(binding.Alternate))
                InputMap.ActionAddEvent(binding.InputAction, new InputEventKey { Keycode = binding.Alternate });
        }
        MapAction("journal", Key.J);
        MapAction("pause", Key.Escape);
    }

    private static void MapAction(string action, Key key)
    {
        if (!InputMap.HasAction(action)) InputMap.AddAction(action);
        InputMap.ActionEraseEvents(action);
        InputMap.ActionAddEvent(action, new InputEventKey { Keycode = key });
    }

    public static void Store()
    {
        using var cfg = new ConfigFile();
        cfg.SetValue(Section, "best_survival", BestSurvival);
        cfg.SetValue(Section, "captions", Captions);
        cfg.SetValue(Section, "russian", Russian);
        cfg.SetValue(Section, "unlocked", Unlocked);
        cfg.SetValue(Section, "seen_prologue", SeenPrologue);
        cfg.SetValue(Section, "quality", Quality);
        cfg.SetValue(Section, "sensitivity", Sensitivity);
        cfg.SetValue(Section, "fov", FieldOfView);
        cfg.SetValue(Section, "volume", Volume);
        cfg.SetValue(Section, "reduced_flashes", ReducedFlashes);
        cfg.SetValue(Section, "best_level0", _bestLevel0);
        cfg.SetValue(Section, "invert_y", InvertY);
        cfg.SetValue(Section, "campaign_json", CampaignJson);
        cfg.SetValue(Section, "player_name", PlayerName);
        cfg.SetValue(Section, "survival_tips", string.Join(",", SurvivalTips));
        foreach (var (action, binding) in Bindings)
            cfg.SetValue(Section, "key_" + action, (int)binding.Current);
        var result = cfg.Save(Path);
        if (result != Error.Ok) GD.PushWarning($"Could not save {Path}: {result}");
    }

    public static void ToggleLanguage() { Russian = !Russian; Loc.Ru = Russian; Store(); }
    public static void ToggleCaptions() { Captions = !Captions; Store(); }

    public static void CycleQuality()
    {
        Quality = (Quality + 1) % 3;
        Store();
    }

    private static float NextStep(float current, float tolerance, ReadOnlySpan<float> steps)
    {
        for (int i = 0; i < steps.Length; i++)
            if (Mathf.Abs(current - steps[i]) < tolerance) return steps[(i + 1) % steps.Length];
        return steps[0];
    }

    public static void CycleSensitivity()
    {
        Sensitivity = NextStep(Sensitivity, 0.02f, [0.5f, 0.75f, 1f, 1.25f, 1.5f, 2f]);
        Store();
    }

    public static void CycleFieldOfView()
    {
        FieldOfView = NextStep(FieldOfView, 0.5f, [72f, 80f, 90f, 100f]);
        Store();
    }

    public static void CycleVolume()
    {
        Volume = NextStep(Volume, 0.02f, [1f, 0.75f, 0.5f, 0.25f, 0f]);
        Store();
    }

    public static void ToggleReducedFlashes()
    {
        ReducedFlashes = !ReducedFlashes;
        Store();
    }

    public static void ToggleInvertY()
    {
        InvertY = !InvertY;
        Store();
    }

    public static Key GetKey(string action) => Bindings[action].Current;

    private static bool CanBind(Key key) =>
        key is not (Key.None or Key.Unknown or Key.Escape or Key.J) && Enum.IsDefined(key);

    public static bool SetKey(string action, Key key)
    {
        if (!CanBind(key) || !Bindings.TryGetValue(action, out var binding)) return false;
        if (binding.Current == key) return true;
        AssignKey(binding, key);
        ApplyInputMap();
        Store();
        return true;
    }

    private static void AssignKey(Binding binding, Key key)
    {
        foreach (var other in Bindings.Values)
        {
            if (other.Current != key) continue;
            other.Current = binding.Current;
            break;
        }
        binding.Current = key;
    }

    private static void RestoreDefaultKeys()
    {
        foreach (var binding in Bindings.Values) binding.Current = binding.Default;
    }

    public static void ResetKeys()
    {
        RestoreDefaultKeys();
        ApplyInputMap();
        Store();
    }

    public static string ActionLabel(string action) => KeyLabel(GetKey(action));

    public static string KeyLabel(Key key) => key switch
    {
        Key.Up => "↑",
        Key.Down => "↓",
        Key.Left => "←",
        Key.Right => "→",
        _ => OS.GetKeycodeString(key),
    };

    public static void RecordLevel(string level, float seconds)
    {
        if (!float.IsFinite(seconds) || seconds < 0f) return;
        if (level == "level0" && (_bestLevel0 < 0f || seconds < _bestLevel0)) _bestLevel0 = seconds;
        else return;
        Store();
    }

    public static void RecordSurvival(float seconds)
    {
        if (!float.IsFinite(seconds) || seconds < 0f || seconds <= BestSurvival) return;
        BestSurvival = seconds;
        Store();
    }

    public static void SaveCampaign(string json)
    {
        CampaignJson = json ?? "";
        Store();
    }

    public static void SetPlayerName(string name)
    {
        var clean = (name ?? "").Trim();
        if (clean.Length > 24) clean = clean[..24];
        if (clean == PlayerName) return;
        PlayerName = clean;
        Store();
    }

    public static bool SurvivalTipSeen(string tip) => SurvivalTips.Contains(tip);

    public static void MarkSurvivalTip(string tip)
    {
        if (!SurvivalTips.Add(tip)) return;
        Store();
    }

    public static void ResetSurvivalTips()
    {
        if (SurvivalTips.Count == 0) return;
        SurvivalTips.Clear();
        Store();
    }
}
