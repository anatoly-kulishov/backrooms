using System.Collections.Generic;
using Godot;

namespace Backrooms.Game;

/// <summary>
/// Survival tuning shared with the web build.
/// Port of src/level0/game/survival.ts.
/// </summary>
public static class SurvivalRules
{
    public const int AlmondCap = 3;
    public const float DecoySeconds = 22f;
    public const float BreathHoldSeconds = 7f;
    public const float BreathRecoverSeconds = 5f;
    public const float BreathGaspSeconds = 4f;
    public const float BreathNearScale = 0.4f;
    public const int BadgeRooms = 15;

    public static readonly float[] DecaySeconds = { 60f, 180f, 360f, 600f };
    public static readonly float[] BadgeSeconds = { 120f, 300f };

    public static int DecayStage(float seconds)
    {
        int stage = 0;
        foreach (float at in DecaySeconds)
        {
            if (seconds >= at) stage++;
        }
        return stage;
    }

    public static float DecayFog(int stage) =>
        Mathf.Clamp(stage, 0, DecaySeconds.Length) * 0.007f;

    public static float DecayDim(int stage) =>
        Mathf.Clamp(stage, 0, DecaySeconds.Length) * 0.055f;

    public static int AddAlmond(int count) => Mathf.Min(AlmondCap, Mathf.Max(0, count) + 1);

    public static int SpendAlmond(int count) => Mathf.Max(0, count - 1);

    /// <summary>Advance a held breath. Returns true while the breath is still held.</summary>
    public static bool StepBreath(ref float charge, ref float recover, float seconds, bool canHold,
        out bool holding, out bool gasp)
    {
        holding = false;
        gasp = false;
        float delta = Mathf.Max(0f, seconds);
        if (recover > 0f)
        {
            charge = Mathf.Min(1f, charge + delta / BreathRecoverSeconds);
            recover = Mathf.Max(0f, recover - delta);
            return false;
        }
        if (canHold && charge > 0f)
        {
            charge -= delta / BreathHoldSeconds;
            if (charge <= 0f)
            {
                charge = 0f;
                recover = BreathGaspSeconds;
                gasp = true;
                return false;
            }
            holding = true;
            return true;
        }
        charge = Mathf.Min(1f, charge + delta / BreathRecoverSeconds);
        return false;
    }

    public static string[] Badges(float elapsed, int rooms, int escapes, int anomalies)
    {
        var list = new List<string>();
        if (elapsed >= BadgeSeconds[0]) list.Add("survivor");
        if (elapsed >= BadgeSeconds[1]) list.Add("veteran");
        if (rooms >= BadgeRooms) list.Add("wanderer");
        if (escapes > 0) list.Add("runner");
        if (anomalies > 0) list.Add("observer");
        return list.ToArray();
    }

    public static string BadgeName(string badge) => badge switch
    {
        "survivor" => Loc.T("Survivor", "Выживший"),
        "veteran" => Loc.T("Veteran", "Ветеран"),
        "wanderer" => Loc.T("Wanderer", "Странник"),
        "runner" => Loc.T("Runner", "Беглец"),
        "observer" => Loc.T("Observer", "Наблюдатель"),
        "unseen" => Loc.T("Unseen", "Незамеченный"),
        "explorer" => Loc.T("Explorer", "Исследователь"),
        "returned" => Loc.T("Returned", "Вернувшийся"),
        _ => badge,
    };

    public static string DecayText(int stage) => stage switch
    {
        1 => Loc.T("The hum drops. The halls feel older.", "Гул проседает. Коридоры будто стареют."),
        2 => Loc.T("Dust thickens in the lights. The walls close in.", "Пыль густеет в свете. Стены сжимаются."),
        3 => Loc.T("The lamps dim. Something moves in every shadow.", "Лампы тускнеют. В каждой тени что-то движется."),
        _ => Loc.T("Only the dark and the hum remain.", "Остались только тьма и гул."),
    };
}
