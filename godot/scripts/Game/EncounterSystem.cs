using System;
using Backrooms.World;
using Godot;

namespace Backrooms.Game;

/// <summary>
/// Ambient generated-room encounters: distant noise for the Being, local lamp
/// blackouts and shifted rooms. Simplified port of src/level0/game/encounters.ts.
/// </summary>
public sealed class EncounterSystem
{
    private enum Kind { Investigate, Blackout, Changed, Crt }

    private float _nextAt = 14f;
    private uint _rng = 0x6d2b79f5u;
    private Kind? _last;
    private float _blackoutLeft;

    public event Action<string> OnMessage;
    public event Action<Vector3> OnInvestigate;
    public event Action<bool> OnBlackout;
    public event Action<float> OnSteady;
    public event Action OnAnomaly;
    public event Action<int, int> OnChangeCell;
    public event Action<Vector3, float> OnCrt;
    public bool BlackoutActive => _blackoutLeft > 0f;

    private float NextFloat()
    {
        _rng = unchecked(_rng * 1664525u + 1013904223u);
        return (_rng & 0xFFFFFFu) / 16777216f;
    }

    public void Update(double delta, float px, float pz, float pressure)
    {
        float dt = (float)delta;
        if (_blackoutLeft > 0f)
        {
            _blackoutLeft -= dt;
            if (_blackoutLeft <= 0f)
            {
                OnBlackout?.Invoke(false);
            }
        }
        _nextAt -= dt;
        if (_nextAt > 0f || _blackoutLeft > 0f) return;
        int ix = Mathf.RoundToInt(px / Level0.Cell);
        int iz = Mathf.RoundToInt(pz / Level0.Cell);
        if (Level0.CoreCell(ix, iz)) return;

        Kind[] order = pressure >= 0.3f
            ? new[] { Kind.Blackout, Kind.Changed, Kind.Investigate, Kind.Crt }
            : new[] { Kind.Investigate, Kind.Blackout, Kind.Changed, Kind.Crt };
        Kind pick = order[0];
        int start = (int)(NextFloat() * order.Length) % order.Length;
        for (int i = 0; i < order.Length; i++)
        {
            var candidate = order[(start + i) % order.Length];
            if (candidate == _last) continue;
            pick = candidate;
            break;
        }
        _last = pick;

        switch (pick)
        {
            case Kind.Investigate:
            {
                int dx = (int)(NextFloat() * 9f) - 4;
                int dz = (int)(NextFloat() * 9f) - 4;
                if (dx == 0 && dz == 0) dx = 3;
                var point = new Vector3((ix + dx) * Level0.Cell, 0, (iz + dz) * Level0.Cell);
                OnInvestigate?.Invoke(point);
                OnMessage?.Invoke(Loc.T("A crash echoes from a distant hall.", "В дальнем зале что-то падает."));
                break;
            }
            case Kind.Blackout:
                _blackoutLeft = 4.2f;
                OnBlackout?.Invoke(true);
                OnMessage?.Invoke(Loc.T("The lights dip behind the walls.", "Свет мигает за стенами."));
                break;
            case Kind.Changed:
            {
                int dx = 2 + (int)(NextFloat() * 4f);
                int dz = 2 + (int)(NextFloat() * 4f);
                if (NextFloat() < 0.5f) dx = -dx;
                if (NextFloat() < 0.5f) dz = -dz;
                int tx = ix + dx, tz = iz + dz;
                if (GeneratedWorld.IsAuthored(tx, tz) || GeneratedWorld.LowDuct(tx, tz))
                {
                    tx = ix + 2;
                    tz = iz + 2;
                }
                if (!GeneratedWorld.IsAuthored(tx, tz) && !GeneratedWorld.LowDuct(tx, tz))
                {
                    OnChangeCell?.Invoke(tx, tz);
                    OnSteady?.Invoke(20f);
                    OnAnomaly?.Invoke();
                    OnMessage?.Invoke(Loc.T("The room has shifted out of place. Your steps are quieter for a while.",
                        "Комната сдвинулась с места. Некоторое время ваши шаги тише."));
                }
                break;
            }
            case Kind.Crt:
            {
                int dx = (int)(NextFloat() * 5f) - 2;
                int dz = (int)(NextFloat() * 5f) - 2;
                if (dx == 0 && dz == 0) dz = 2;
                int tx = Mathf.Clamp(ix + dx, ix - 2, ix + 2);
                int tz = Mathf.Clamp(iz + dz, iz - 2, iz + 2);
                if (GeneratedWorld.IsAuthored(tx, tz) || GeneratedWorld.LowDuct(tx, tz)) { tx = ix; tz = iz + 2; }
                if (GeneratedWorld.IsAuthored(tx, tz) || GeneratedWorld.LowDuct(tx, tz)) break;
                var point = new Vector3(tx * Level0.Cell, 0, tz * Level0.Cell);
                float yaw = Mathf.Atan2(-(tx * Level0.Cell), -(tz * Level0.Cell));
                OnCrt?.Invoke(point, yaw);
                OnMessage?.Invoke(Loc.T("A television laughs in the dark.", "Телевизор смеётся в темноте."));
                break;
            }
        }
        float gap = 20f + NextFloat() * 22f;
        // Same 0.35 late-run floor as survivalGapScale in the web build.
        _nextAt = Mathf.Max(7f, gap * Mathf.Max(0.35f, 1f / (1f + 1.6f * Mathf.Max(0f, pressure))));
    }
}
