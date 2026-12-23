using System.Collections.Generic;
using Godot;

namespace Backrooms.World;

/// <summary>
/// Streamed generated halls around the authored Level 0 core.
/// Port of the edge percolation and cell rules in src/level0/world/procedural.ts and depth.ts.
/// </summary>
public sealed class GeneratedWorld
{
    public const int Radius = 4;
    private const float Cell = Level0.Cell;
    internal const float CeilingFace = Level0.Ceiling - 0.06f;
    private static readonly (int X, int Z)[] Directions = { (1, 0), (-1, 0), (0, 1), (0, -1) };
    private static readonly (int X, int Z)[] OwnedEdges = { (1, 0), (0, 1) };
    private (int X, int Z)? _center;

    public Node3D Root { get; }
    private readonly Dictionary<(int, int), Node3D> _loaded = new();
    private readonly FurnitureLayer _furniture;
    public IEnumerable<(int, int)> LoadedCells => _loaded.Keys;
    private readonly Material _wall;
    private readonly Material _floor;
    private readonly Material _ceil;
    private readonly Material _lamp;
    private readonly Material _frame;
    private readonly GeneratedGlitches _glitches;
    private readonly Dictionary<(int, int), (OmniLight3D Light, float Energy)> _lights = new();
    private readonly Dictionary<(int, int), float> _lightFade = new();
    private bool _streamReady;
    private bool _dimmed;
    private readonly Material _decal;

    public GeneratedWorld(Node parent, FurnitureLayer furniture = null)
    {
        _furniture = furniture;
        Root = new Node3D { Name = "GeneratedHalls" };
        parent.AddChild(Root);
        _wall = LevelBuilder.MakeMaterial(LevelBuilder.WallDiffuse, LevelBuilder.WallNormal, LevelBuilder.WallRough, null, 0.85f, 0.95f);
        _floor = LevelBuilder.MakeMaterial(LevelBuilder.FloorColor, LevelBuilder.FloorNormal, LevelBuilder.FloorRough, new Color("#e8d9a8"), 0.72f, 1f);
        _ceil = LevelBuilder.MakeMaterial(LevelBuilder.CeilDiffuse, LevelBuilder.CeilNormal, LevelBuilder.CeilRough, null, 0.58f, 1f);
        _lamp = new StandardMaterial3D
        {
            AlbedoColor = new Color("#fff5dc"),
            EmissionEnabled = true,
            Emission = new Color("#fff0c4"),
            EmissionEnergyMultiplier = 1.2f,
            Roughness = 0.35f,
        };
        _frame = new StandardMaterial3D { AlbedoColor = new Color("#bdb59b"), Roughness = 0.72f, Metallic = 0.16f };
        _glitches = new GeneratedGlitches(_wall, _floor, _ceil);
        _decal = new StandardMaterial3D { AlbedoColor = new Color("#12110d"), Roughness = 0.95f };
    }

    public static bool IsAuthored(int ix, int iz)
    {
        if (Level0.CoreCell(ix, iz)) return true;
        foreach (var (x, z) in Level0.ExtraCells)
        {
            if (x == ix && z == iz) return true;
        }
        return false;
    }

    public static double EdgeHash(int ax, int az, int bx, int bz, int salt = 0)
    {
        int mx = ax + bx, mz = az + bz;
        int h = WorldMath.Mul32(mx, 73856093) ^ WorldMath.Mul32(mz, 19349663)
            ^ WorldMath.Mul32(salt + 1, 83492791);
        return WorldMath.HashInt(h);
    }

    public static bool CellRandom(int ix, int iz, int salt, double limit) =>
        EdgeHash(ix, iz, ix, iz, salt) < limit;

    private static bool RawOpen(int ax, int az, int bx, int bz)
    {
        bool corridor = CellRandom(ax, az, 17, 0.24) || CellRandom(bx, bz, 17, 0.24);
        return EdgeHash(ax, az, bx, bz) < (corridor ? 0.6 : 0.72);
    }

    // As in procedural.ts, force a second exit and an inward step if missing.
    // The western gateway is reachable without crossing authored walls.
    private static bool NeedsExitTo(int x, int z, int nx, int nz)
    {
        static int Distance(int x, int z) => Mathf.Abs(x + 1) + Mathf.Abs(z - 1);
        int distance = Distance(x, z);
        int open = 0;
        bool hasInward = false;
        double lowest = double.MaxValue, second = double.MaxValue, inward = double.MaxValue;
        foreach (var (dx, dz) in Directions)
        {
            int tx = x + dx, tz = z + dz;
            bool authored = IsAuthored(tx, tz);
            bool closer = authored || Distance(tx, tz) < distance;
            if (authored ? Level0.IsGateway(x, z, tx, tz) : RawOpen(x, z, tx, tz))
            {
                open++;
                hasInward |= closer;
                if (open >= 2 && hasInward) return false;
                continue;
            }
            if (authored) continue;
            double rank = EdgeHash(x, z, tx, tz);
            if (closer && rank < inward) inward = rank;
            if (rank < lowest)
            {
                second = lowest;
                lowest = rank;
            }
            else if (rank < second) second = rank;
        }
        // An inward exit takes the first free slot. Rank remaining exits by hash.
        double candidate = EdgeHash(x, z, nx, nz);
        if (!hasInward)
        {
            if (candidate == inward) return true;
            return open == 0 && candidate == (lowest == inward ? second : lowest);
        }
        return open < 2 && candidate == lowest;
    }

    public static bool EdgeOpen(int ax, int az, int bx, int bz)
    {
        if (IsAuthored(ax, az) || IsAuthored(bx, bz)) return Level0.IsGateway(ax, az, bx, bz);
        return RawOpen(ax, az, bx, bz) || NeedsExitTo(ax, az, bx, bz) || NeedsExitTo(bx, bz, ax, az);
    }

    // Generated cells own positive-axis walls. A negative face belongs to
    // the neighbour, except at the boundary where authored rooms own both sides.
    internal static float WallFace(int ix, int iz, int dx, int dz) =>
        Cell / 2f - (dx + dz > 0 && !IsAuthored(ix + dx, iz + dz) ? Level0.Wall : 0f);

    public static float Depth(int ix, int iz)
    {
        float best = float.MaxValue;
        foreach (var (cx, cz) in Level0.Cells)
        {
            float d = Mathf.Max(Mathf.Abs(ix - cx), Mathf.Abs(iz - cz));
            if (d < best) best = d;
        }
        foreach (var (cx, cz) in Level0.WingCells)
        {
            float d = Mathf.Max(Mathf.Abs(ix - cx), Mathf.Abs(iz - cz));
            if (d < best) best = d;
        }
        return Mathf.Clamp((best - 2f) / 8f, 0f, 1f);
    }

    public static int DepthStage(int ix, int iz)
    {
        float depth = Depth(ix, iz);
        return depth <= 0f ? 0 : 1 + (int)(depth * 4f);
    }

    /// <summary>Dim all streamed hall lamps for an encounter blackout.</summary>
    public void SetBlackout(bool dimmed)
    {
        _dimmed = dimmed;
        foreach (var pair in _lights)
        {
            float fade = _lightFade.TryGetValue(pair.Key, out float f) ? f : 1f;
            pair.Value.Light.LightEnergy = pair.Value.Energy * fade * (dimmed ? 0.25f : 1f);
        }
    }

    public bool Update(float px, float pz, float delta = 1f / 60f)
    {
        RampLights(delta);
        int cx = Mathf.RoundToInt(px / Cell);
        int cz = Mathf.RoundToInt(pz / Cell);
        if (_center == (cx, cz)) return false;
        _center = (cx, cz);
        foreach (var key in new List<(int, int)>(_loaded.Keys))
        {
            if (Mathf.Abs(key.Item1 - cx) > Radius + 1 || Mathf.Abs(key.Item2 - cz) > Radius + 1)
            {
                _loaded[key].QueueFree();
                _loaded.Remove(key);
                _lights.Remove(key);
                _lightFade.Remove(key);
                _furniture?.RemoveCell(key.Item1, key.Item2);
            }
        }
        for (int ix = cx - Radius; ix <= cx + Radius; ix++)
        {
            for (int iz = cz - Radius; iz <= cz + Radius; iz++)
            {
                if (IsAuthored(ix, iz)) continue;
                if (_loaded.ContainsKey((ix, iz))) continue;
                _loaded[(ix, iz)] = BuildCell(ix, iz);
                _furniture?.FurnishGeneratedCell(ix, iz);
            }
        }
        _streamReady = true;
        return true;
    }

    private void RampLights(float delta)
    {
        if (_lightFade.Count == 0) return;
        float step = delta / 0.45f;
        bool changed = false;
        foreach (var key in new List<(int, int)>(_lightFade.Keys))
        {
            float fade = _lightFade[key];
            if (fade >= 1f) continue;
            fade = Mathf.Min(1f, fade + step);
            _lightFade[key] = fade;
            changed = true;
            if (_lights.TryGetValue(key, out var lamp))
            {
                lamp.Light.LightEnergy = lamp.Energy * fade * (_dimmed ? 0.25f : 1f);
            }
        }
        if (!changed) _lightFade.Clear();
    }

    private static readonly string[] WarningLines =
    {
        "IT HEARS YOU\nWALK SOFT", "STAY LOW\nDON'T MOVE", "DON'T RUN\nSTAY CALM",
        "IT COPIES\nVOICES", "KILL THE LIGHT\nIT SEES YOU", "COUNT THE\nDOORS",
        "NO-CLIP\nWAS A DOOR", "ALMOND WATER\nHELPS", "M.E.G. SAYS\nSTAY CALM",
        "ASYNC 04\nTHEY LIED", "I HEARD IT\nIN THE WALLS", "THIS IS NOT\nA ROOM",
    };

    private void AddWarningIfAny(Node3D root, int ix, int iz)
    {
        if (DepthStage(ix, iz) < 1) return;
        if (EdgeHash(ix, iz, ix, iz, 691) >= 0.20) return;
        int bestDx = 0, bestDz = 0;
        double bestRank = double.MaxValue;
        foreach (var (dx, dz) in Directions)
        {
            if (EdgeOpen(ix, iz, ix + dx, iz + dz)) continue;
            double rank = EdgeHash(ix, iz, ix + dx, iz + dz, 693);
            if (rank < bestRank)
            {
                bestRank = rank;
                bestDx = dx;
                bestDz = dz;
            }
        }
        if (bestRank == double.MaxValue) return;
        int variant = (int)(EdgeHash(ix, iz, ix, iz, 695) * WarningLines.Length) % WarningLines.Length;
        float inset = WallFace(ix, iz, bestDx, bestDz) - 0.02f;
        float px = ix * Cell + bestDx * inset;
        float pz = iz * Cell + bestDz * inset;
        float y = 1.45f + (float)EdgeHash(ix, iz, ix, iz, 697) * 0.35f;
        float yaw = Mathf.Atan2(-bestDx, -bestDz);
        var label = new Label3D
        {
            Text = WarningLines[variant],
            FontSize = 64,
            PixelSize = 0.0021f,
            Position = new Vector3(px, y, pz),
            Rotation = new Vector3(0, yaw, ((float)EdgeHash(ix, iz, ix, iz, 700) - 0.5f) * 0.12f),
            Modulate = variant % 4 == 0 ? new Color("#5d241c") : new Color("#2f2a20"),
            OutlineSize = 0,
            Shaded = true,
            DoubleSided = false,
        };
        root.AddChild(label);
    }

    private Node3D BuildCell(int ix, int iz)
    {
        var root = new Node3D { Name = $"Hall_{ix}_{iz}" };
        Root.AddChild(root);
        var body = new StaticBody3D();
        root.AddChild(body);

        var solids = new List<Solid>
        {
            new(ix * Cell, -0.08f, iz * Cell, Cell, 0.16f, Cell, "floor"),
            new(ix * Cell, Level0.Ceiling - 0.02f, iz * Cell, Cell, 0.08f, Cell, "ceiling"),
        };
        float half = Cell / 2f;
        foreach (var (dx, dz) in OwnedEdges)
        {
            int nx = ix + dx, nz = iz + dz;
            if (IsAuthored(nx, nz)) continue;
            if (EdgeOpen(ix, iz, nx, nz))
            {
                solids.AddRange(Level0.WideOpeningSolids(ix, iz, dx, dz, 2.3f));
            }
            else
            {
                float cx = ix * Cell + dx * (half - Level0.Wall / 2f);
                float cz = iz * Cell + dz * (half - Level0.Wall / 2f);
                solids.Add(new Solid(cx, Level0.WallH / 2f, cz,
                    dx != 0 ? Level0.Wall : Cell, Level0.WallH, dz != 0 ? Level0.Wall : Cell, "wall"));
            }
        }

        var wallSurface = new LevelBuilder.Surface();
        var floorSurface = new LevelBuilder.Surface();
        var ceilSurface = new LevelBuilder.Surface();
        foreach (var solid in solids)
        {
            var surface = solid.Finish == "floor" ? floorSurface : solid.Finish == "ceiling" ? ceilSurface : wallSurface;
            var (tileU, tileV) = solid.Finish switch
            {
                "floor" => (LevelBuilder.FloorTile, LevelBuilder.FloorTile),
                "ceiling" => (LevelBuilder.CeilTile, LevelBuilder.CeilTile),
                _ => (LevelBuilder.WallTileU, LevelBuilder.WallTileV),
            };
            LevelBuilder.AppendBox(surface, solid, tileU, tileV);
            body.AddChild(new CollisionShape3D
            {
                Shape = new BoxShape3D { Size = new Vector3(solid.W, solid.H, solid.D) },
                Position = new Vector3(solid.X, solid.Y, solid.Z),
            });
        }
        var wallMesh = LevelBuilder.AddMesh(root, "Walls", wallSurface, _wall);
        if (wallMesh != null) wallMesh.CastShadow = GeometryInstance3D.ShadowCastingSetting.Off;
        LevelBuilder.AddMesh(root, "Floors", floorSurface, _floor);
        LevelBuilder.AddMesh(root, "Ceilings", ceilSurface, _ceil);
        _glitches.Build(root, body, ix, iz);
        var noclip = GeneratedNoclip.InCell(ix, iz);
        if (noclip != null)
        {
            var decal = new MeshInstance3D
            {
                Mesh = new BoxMesh { Size = new Vector3(0.72f, 1.25f, 0.02f) },
                MaterialOverride = _decal,
                Position = noclip.Decal + new Vector3(0, 1.15f, 0),
                Rotation = new Vector3(0, noclip.DecalYaw, 0),
                CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
            };
            root.AddChild(decal);
        }

        AddWarningIfAny(root, ix, iz);

        // One practical lamp per cell unless the deterministic dark roll hits.
        if (!CellRandom(ix, iz, 231, 0.09))
        {
            double ox = (EdgeHash(ix, iz, ix, iz, 61) - 0.5) * 2.2;
            double oz = (EdgeHash(ix, iz, ix, iz, 67) - 0.5) * 1.6;
            float lx = ix * Cell + (float)ox;
            float lz = iz * Cell + (float)oz;
            float depth = Depth(ix, iz);
            float energy = 1.45f * (1f - depth * 0.55f);
            float fadeStart = _streamReady ? 0f : 1f;
            var light = new OmniLight3D
            {
                Position = new Vector3(lx, Level0.Ceiling - 0.35f, lz),
                LightColor = new Color("#fff0c4"),
                LightEnergy = energy * fadeStart * (_dimmed ? 0.25f : 1f),
                OmniRange = 9.5f,
                OmniAttenuation = 1.55f,
                ShadowEnabled = false,
            };
            root.AddChild(light);
            _lights[(ix, iz)] = (light, energy);
            if (fadeStart < 1f) _lightFade[(ix, iz)] = fadeStart;
            root.AddChild(new MeshInstance3D
            {
                Mesh = new BoxMesh { Size = new Vector3(1.24f, 0.04f, 0.56f) },
                MaterialOverride = _frame,
                Position = new Vector3(lx, Level0.Ceiling - 0.05f, lz),
                CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
            });
            foreach (float dz in new[] { -0.115f, 0.115f })
            {
                root.AddChild(new MeshInstance3D
                {
                    Mesh = new BoxMesh { Size = new Vector3(1.02f, 0.03f, 0.05f) },
                    MaterialOverride = _lamp,
                    Position = new Vector3(lx, Level0.Ceiling - 0.085f, lz + dz),
                    CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
                });
            }
        }
        return root;
    }
}
