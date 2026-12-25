using Backrooms.Player;
using Backrooms.World;
using Godot;

namespace Backrooms.Game;

/// <summary>
/// Duct hound for Level 0 Survival: flushes the player out of low maintenance
/// passages. Port of src/level0/game/survival-hound.ts.
/// </summary>
public sealed class SurvivalHound
{
    public const float WarnSeconds = 4f;
    public const float SpawnSeconds = 7f;
    public const float SummonSeconds = 1.5f;
    public const float ClearSeconds = 2.5f;
    public const float CatchRadius = 1.5f;
    public const float GraceSeconds = 0.7f;
    public const float Speed = 3.7f;

    private static readonly float[] ProbeAngles =
    {
        0f, 0.35f, -0.35f, 0.7f, -0.7f, 1.05f, -1.05f, 1.4f, -1.4f, 1.85f, -1.85f, 2.4f, -2.4f,
    };

    private Node3D _root;
    private float _grace;
    private readonly CapsuleShape3D _probe = new() { Radius = 0.32f, Height = 1.15f };

    public bool Active => _root != null && GodotObject.IsInstanceValid(_root);
    public Vector3 Position => Active ? _root.Position : default;

    /// <summary>Low maintenance cells are the places the Being cannot enter.</summary>
    public static bool Target(int ix, int iz) => GeneratedWorld.LowDuct(ix, iz);

    /// <summary>Seed-42 vent shaft and ladder, matching survivalVentSafe.</summary>
    public static bool VentSafe(Vector3 feet)
    {
        const float cell = Level0.Cell;
        float cx = 4f * cell, cz = 2f * cell;
        float x0 = cx - 2.54f, x1 = cx - 1.22f, wall = 0.06f;
        float z0 = cz - cell / 2f;
        float landingZ = z0 + 0.9f;
        float roofEnd = landingZ + 1.93f;
        if (feet.X >= x0 - wall && feet.X <= x1 + wall && feet.Z >= z0 - wall && feet.Z <= roofEnd + wall)
            return true;
        if (feet.Y < 0.28f) return false;
        float ladderX = x1 + wall + 0.74f;
        float ladderZ = z0 + 0.45f;
        float half = 0.72f / 2f + 0.1f;
        return feet.X >= x1 && feet.X <= ladderX + half && feet.Z >= ladderZ - half && feet.Z <= ladderZ + half;
    }

    /// <summary>A low passage plus its mouth, so stepping to the edge cannot reset the hound.</summary>
    public static bool Zone(int ix, int iz)
    {
        if (Target(ix, iz)) return true;
        for (int dx = -1; dx <= 1; dx++)
        {
            for (int dz = -1; dz <= 1; dz++)
            {
                if (dx == 0 && dz == 0) continue;
                if (Target(ix + dx, iz + dz)) return true;
            }
        }
        return false;
    }

    public bool Spawn(Node parent, Vector3 playerFeet)
    {
        if (Active) return false;
        int cx = Mathf.RoundToInt(playerFeet.X / Level0.Cell);
        int cz = Mathf.RoundToInt(playerFeet.Z / Level0.Cell);
        (int dx, int dz)[] dirs = { (1, 0), (-1, 0), (0, 1), (0, -1) };
        Vector3? spawn = null;
        foreach (var (dx, dz) in dirs)
        {
            int nx = cx + dx, nz = cz + dz;
            if (GeneratedWorld.IsAuthored(nx, nz)) continue;
            if (!GeneratedWorld.EdgeOpen(cx, cz, nx, nz)) continue;
            spawn = new Vector3(nx * Level0.Cell, 0, nz * Level0.Cell);
            break;
        }
        var root = new Node3D { Name = "SurvivalHound", Position = spawn ?? new Vector3(cx * Level0.Cell, 0, cz * Level0.Cell) };
        parent.AddChild(root);
        Presences.BuildHound(root);
        _root = root;
        _grace = GraceSeconds;
        return true;
    }

    public void Dismiss()
    {
        if (_root != null && GodotObject.IsInstanceValid(_root)) _root.QueueFree();
        _root = null;
    }

    /// <summary>Advance the hound and return "caught" when it reaches the player.</summary>
    public string Update(double delta, PlayerController player)
    {
        if (!Active) return null;
        float dt = (float)delta;
        _grace -= dt;
        var pos = _root.Position;
        pos.Y = 0;
        var target = player.GlobalPosition;
        target.Y = 0;
        var toPlayer = target - pos;
        float dist = toPlayer.Length();
        if (_grace <= 0f && dist <= CatchRadius) return "caught";
        if (dist < 0.05f) return null;
        var dir = toPlayer / dist;
        float step = Mathf.Min(dist, Speed * dt);
        foreach (float angle in ProbeAngles)
        {
            var tryDir = angle == 0f ? dir : dir.Rotated(Vector3.Up, angle);
            var tryPos = pos + tryDir * step;
            tryPos.Y = 0;
            if (!MoveProbe.CanOccupy(_root, _probe, new Vector3(tryPos.X, 0.6f, tryPos.Z))) continue;
            _root.Position = tryPos;
            _root.Rotation = new Vector3(0, Mathf.Atan2(tryDir.X, tryDir.Z), 0);
            break;
        }
        return null;
    }
}
