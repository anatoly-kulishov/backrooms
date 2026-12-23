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
                OnMessage?.Invoke(Loc.T("A room has shifted out of place.", "Комната сдвинулась с места."));
                break;
            case Kind.Crt:
            {
                int dx = (int)(NextFloat() * 7f) - 3;
                int dz = (int)(NextFloat() * 7f) - 3;
                if (dx == 0 && dz == 0) dz = 2;
                OnInvestigate?.Invoke(new Vector3((ix + dx) * Level0.Cell, 0, (iz + dz) * Level0.Cell));
                OnMessage?.Invoke(Loc.T("A television laughs in the dark.", "Телевизор смеётся в темноте."));
                break;
            }
        }
        float gap = 20f + NextFloat() * 22f;
        _nextAt = Mathf.Max(5f, gap / (1f + 1.6f * Mathf.Max(0f, pressure)));
    }
}
