using System;
using System.Collections.Generic;
using System.Linq;
using Godot;

namespace Backrooms.World;

/// <summary>
/// Streamed generated halls around the authored Level 0 core.
/// Port of the edge percolation and cell rules in src/level0/world/procedural.ts and depth.ts.
/// </summary>
public sealed class GeneratedWorld
{
    public const int Radius = 4;
    public const float LowDuctClear = 1.32f;
    private const float Cell = Level0.Cell;
    internal const float CeilingFace = Level0.Ceiling - 0.06f;
    private readonly HashSet<(int, int)> _altered = new();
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

    public static double CellHash(int ix, int iz, int salt) => EdgeHash(ix, iz, ix, iz, salt);

    private static int FloorDiv(int value, int size)
    {
        int q = value / size;
        int r = value % size;
        if (r != 0 && value < 0) q--;
        return q;
    }

    private static int Mod(int value, int size) => ((value % size) + size) % size;

    private static double ZoneHash(int ix, int iz, int salt, int size = 5)
    {
        int dx = FloorDiv(ix, size), dz = FloorDiv(iz, size);
        int h = WorldMath.Mul32(dx, 73856093) ^ WorldMath.Mul32(dz, 19349663) ^ WorldMath.Mul32(salt, 83492791);
        return WorldMath.HashInt(h);
    }

    /// <summary>Seed 42 story cells: greeter (2,-1) through the CRT at (2,-12).</summary>
    public static int StoryIndex(int ix, int iz)
    {
        if (ix != 2 || iz > -1 || iz < -12) return -1;
        return 3 + (-1 - iz);
    }

    public static string CellKind(int ix, int iz)
    {
        if (Level0.CoreCell(ix, iz) || StoryIndex(ix, iz) >= 0) return "room";
        bool nearCore = ix >= -4 && ix <= 8 && iz >= -4 && iz <= 6;
        if (!nearCore)
        {
            double zone = ZoneHash(ix, iz, 301);
            if (zone < 0.16) return "room";
            if (zone < 0.28) return "hall";
            if (CorridorDistrictAxis(ix, iz) != 0) return "corridor";
        }
        double h = CellHash(ix, iz, 17);
        if (h < 0.24) return "corridor";
        if (h < 0.47) return "hall";
        return "room";
    }

    public static string CellStyle(int ix, int iz)
    {
        if (Level0.CoreCell(ix, iz) || StoryIndex(ix, iz) >= 0) return "plain";
        string kind = CellKind(ix, iz);
        if (kind == "corridor") return "plain";
        double h = CellHash(ix, iz, 29);
        if (kind == "hall")
        {
            if (h < 0.38) return "pillars";
            if (h < 0.57) return "frames";
            return "plain";
        }
        if (h < 0.31) return "partition";
        if (h < 0.43) return "frames";
        return "plain";
    }

    private static int CorridorDistrictAxis(int ix, int iz)
    {
        if (Level0.CoreCell(ix, iz)) return 0;
        if (ix >= -4 && ix <= 8 && iz >= -4 && iz <= 6) return 0;
        double zone = ZoneHash(ix, iz, 301);
        if (zone < 0.28 || zone >= 0.46) return 0;
        bool horizontal = ZoneHash(ix, iz, 303) < 0.5;
        int row = Mod(horizontal ? iz : ix, 5);
        if (row != 2) return 0;
        return horizontal ? 1 : 2;
    }

    public static bool CorridorLow(int ix, int iz)
    {
        if (Level0.CoreCell(ix, iz) || CellKind(ix, iz) != "corridor") return false;
        int axis = CorridorAxis(ix, iz);
        bool straight = axis == 1
            ? !EdgeOpen(ix, iz, ix, iz + 1) && !EdgeOpen(ix, iz, ix, iz - 1)
            : axis == 2 && !EdgeOpen(ix, iz, ix + 1, iz) && !EdgeOpen(ix, iz, ix - 1, iz);
        if (!straight) return false;
        foreach (var (dx, dz) in Directions)
        {
            if (Level0.CoreCell(ix + dx, iz + dz)) return false;
        }
        return CellHash(ix, iz, 45) < 0.52;
    }

    private static int CorridorAxis(int ix, int iz)
    {
        if (CellKind(ix, iz) != "corridor") return 0;
        int district = CorridorDistrictAxis(ix, iz);
        if (district != 0) return district;
        double h = CellHash(ix, iz, 33);
        if (h < 0.18) return 3;
        return h < 0.59 ? 1 : 2;
    }

    public static bool ExtrasEligible(int ix, int iz)
    {
        if (Level0.CoreCell(ix, iz) || StoryIndex(ix, iz) >= 0 || CorridorLow(ix, iz)) return false;
        string kind = CellKind(ix, iz);
        return (kind == "room" || kind == "hall") && CellStyle(ix, iz) == "plain";
    }

    public static bool DarkCell(int ix, int iz)
    {
        if (Level0.CoreCell(ix, iz)) return false;
        int region = (int)(ZoneHash(ix, iz, 211, 6) * 4) % 4;
        double chance = region == 2 ? 0.24 : 0.06;
        return CellHash(ix, iz, 231) < chance;
    }

    public static bool FullyOpenEdge(int ax, int az, int bx, int bz)
    {
        if (Level0.CoreCell(ax, az) || Level0.CoreCell(bx, bz)) return false;
        return CellKind(ax, az) == "hall" && CellKind(bx, bz) == "hall";
    }

    /// <summary>Deterministic low maintenance cells: crouch-only and closed to the Being.</summary>
    public static bool LowDuct(int ix, int iz)
    {
        if (IsAuthored(ix, iz)) return false;
        foreach (var (dx, dz) in Directions)
        {
            if (IsAuthored(ix + dx, iz + dz)) return false;
        }
        return CellRandom(ix, iz, 45, 0.09);
    }

    public bool IsAltered(int ix, int iz) => _altered.Contains((ix, iz));

    /// <summary>Darken and empty a room after a changed-room encounter.</summary>
    public void AlterCell(int ix, int iz)
    {
        if (IsAuthored(ix, iz) || LowDuct(ix, iz)) return;
        if (!_altered.Add((ix, iz))) return;
        _furniture?.RemoveCell(ix, iz);
        if (_lights.Remove((ix, iz), out var lamp)) lamp.Light.LightEnergy = 0f;
        _lightFade.Remove((ix, iz));
    }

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
                if (!_altered.Contains((ix, iz)) && !LowDuct(ix, iz))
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

    private static readonly string[] TallyLines =
    {
        "||||  ||||\n  |||",
        "||||  |||\n ||||",
        "||||  ||||\n ||||",
    };

    private void AddTallyIfAny(Node3D root, int ix, int iz)
    {
        if (Level0.CoreCell(ix, iz) || StoryIndex(ix, iz) >= 0) return;
        if (CellKind(ix, iz) == "corridor") return;
        string feature = null;
        foreach (var (dx, dz) in Directions)
        {
            int nx = ix + dx, nz = iz + dz;
            if (Level0.CoreCell(nx, nz)) continue;
            if (CellKind(nx, nz) == "hall") feature ??= "hall";
            if (DarkCell(nx, nz)) feature = "dark";
        }
        double h = CellHash(ix, iz, 271);
        if (h >= (feature != null ? 0.14 : 0.08)) return;
        bool message = feature == "dark" ? h >= 0.03 : h >= 0.064;
        if (!message || CellHash(ix, iz, 279) >= 0.25) return;
        var closed = new List<(int Dx, int Dz)>();
        foreach (var (dx, dz) in new[] { (0, 1), (0, -1), (1, 0), (-1, 0) })
        {
            int nx = ix + dx, nz = iz + dz;
            if (Level0.CoreCell(nx, nz) || FullyOpenEdge(ix, iz, nx, nz)) continue;
            if (!EdgeOpen(ix, iz, nx, nz)) closed.Add((dx, dz));
        }
        if (closed.Count == 0) return;
        var wall = closed[(int)(CellHash(ix, iz, 276) * closed.Count) % closed.Count];
        float along = ((float)CellHash(ix, iz, 277) - 0.5f) * 1.1f;
        float inset = WallFace(ix, iz, wall.Dx, wall.Dz) - 0.014f;
        float px = ix * Cell + (wall.Dx != 0 ? wall.Dx * inset : along);
        float pz = iz * Cell + (wall.Dz != 0 ? wall.Dz * inset : along);
        int variant = (int)(CellHash(ix, iz, 280) * TallyLines.Length) % TallyLines.Length;
        float yaw = Mathf.Atan2(-wall.Dx, -wall.Dz);
        var label = new Label3D
        {
            Text = TallyLines[variant],
            FontSize = 64,
            PixelSize = 0.0022f,
            Position = new Vector3(px, 1.5f, pz),
            Rotation = new Vector3(0, yaw, 0),
            Modulate = new Color("#3b3528"),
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

        bool low = LowDuct(ix, iz);
        bool altered = _altered.Contains((ix, iz));
        var solids = new List<Solid>
        {
            new(ix * Cell, -0.08f, iz * Cell, Cell, 0.16f, Cell, "floor"),
            new(ix * Cell, Level0.Ceiling - 0.02f, iz * Cell, Cell, 0.08f, Cell, "ceiling"),
        };
        if (low)
        {
            solids.Add(new Solid(ix * Cell, (LowDuctClear + Level0.Ceiling) / 2f, iz * Cell,
                Cell, Level0.Ceiling - LowDuctClear, Cell, "low-ceiling"));
        }
        float half = Cell / 2f;
        foreach (var (dx, dz) in OwnedEdges)
        {
            int nx = ix + dx, nz = iz + dz;
            if (IsAuthored(nx, nz)) continue;
            if (EdgeOpen(ix, iz, nx, nz))
            {
                float? clear = low || LowDuct(nx, nz) ? LowDuctClear : null;
                solids.AddRange(Level0.WideOpeningSolids(ix, iz, dx, dz, 2.3f, 0f, clear));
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
        if (!low && !altered) _glitches.Build(root, body, ix, iz);
        var noclip = !low && !altered ? GeneratedNoclip.InCell(ix, iz) : null;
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

        if (!low && !altered) AddWarningIfAny(root, ix, iz);
        if (!low && !altered) AddTallyIfAny(root, ix, iz);

        // One practical lamp per cell unless the cell is a low duct, altered or the dark roll hits.
        if (!low && !altered && !CellRandom(ix, iz, 231, 0.09))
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

    private static readonly Dictionary<(int, int), List<(float X, float Z)>> FurnitureCache = new();
    private static readonly Dictionary<(int, int), List<(float X, float Z)>[]> ChunkCache = new();
    private static readonly (int Sx, int Sz)[] Corners = { (-1, -1), (1, -1), (-1, 1), (1, 1) };
    private static readonly int[] StoryDepthZ = { 2, 3, 5, 7, 8, 10 };

    /// <summary>Web furniture layout occupancy, including the 6x6 chunk item budget.</summary>
    public static List<(float X, float Z)> FurnitureLayout(int ix, int iz)
    {
        if (FurnitureCache.TryGetValue((ix, iz), out var cached)) return cached;
        int cx = FloorDiv(ix, 2), cz = FloorDiv(iz, 2);
        if (!ChunkCache.TryGetValue((cx, cz), out var chunk))
        {
            int x = cx * 2, z = cz * 2;
            chunk = new[] { FurnishLayout(x, z), FurnishLayout(x, z + 1), FurnishLayout(x + 1, z), FurnishLayout(x + 1, z + 1) };
            int remaining = Mod(cx + cz, 3) == 0 ? 1 : 2;
            const int storyCrtX = 2, storyCrtZ = -12;
            bool containsStory = FloorDiv(storyCrtX, 2) == cx && FloorDiv(storyCrtZ, 2) == cz;
            if (cz >= -5 && cz <= -1)
            {
                int offset = Math.Abs(cx - FloorDiv(2, 2));
                if (offset > 0 && offset <= 3) remaining = 1;
                if (offset == 0)
                {
                    for (int i = 0; i < chunk.Length; i++)
                    {
                        if (StoryIndex(x + (i >> 1), z + (i % 2)) < 0) chunk[i] = new List<(float, float)>();
                    }
                    remaining = 4;
                }
            }
            int first = containsStory ? (storyCrtX - x) * 2 + storyCrtZ - z : (int)(CellHash(cx, cz, 462) * 4);
            for (int i = 0; i < 4; i++)
            {
                var items = chunk[Mod(first + i, 4)];
                if (items.Count > remaining) items.RemoveRange(remaining, items.Count - remaining);
                remaining -= items.Count;
            }
            if (ChunkCache.Count >= 256) ChunkCache.Remove(ChunkCache.Keys.First());
            ChunkCache[(cx, cz)] = chunk;
        }
        var layout = chunk[Mod(ix, 2) * 2 + Mod(iz, 2)];
        FurnitureCache[(ix, iz)] = layout;
        return layout;
    }

    private static List<(float X, float Z)> FurnishLayout(int ix, int iz)
    {
        var items = new List<(float X, float Z)>();
        if (Level0.CoreCell(ix, iz)) return items;
        int story = StoryIndex(ix, iz);
        int stage = DepthStage(ix, iz);
        if (story >= 0)
        {
            if (story == 14)
            {
                items.Add((ix * Cell + 1.35f, iz * Cell - 1.45f));
                return items;
            }
            int prevZ = story <= 3 ? 0 : -1 - (story - 4);
            if (iz != -StoryDepthZ[Math.Clamp(stage, 0, StoryDepthZ.Length - 1)] || prevZ == iz) return items;
            items.Add((ix * Cell + 1.94f, iz * Cell - 1.45f));
            items.Add((ix * Cell + 1.18f, iz * Cell - 1.45f));
            return items;
        }
        string kind = CellKind(ix, iz);
        if (kind == "corridor") return items;
        string style = CellStyle(ix, iz);
        if (style == "frames") return items;
        double density = CellHash(ix, iz, 32);
        int rawCount;
        if (kind == "hall") rawCount = density < 0.62 ? 0 : density < 0.86 ? 1 : density < 0.97 ? 2 : 3;
        else if (density < 0.65) rawCount = 0;
        else if (density < 0.88) rawCount = 1;
        else if (density < 0.97) rawCount = 2;
        else rawCount = 1;
        int blockedSx = 0, blockedSz = 0;
        bool blocked = false;
        if (style == "partition")
        {
            var corner = Corners[(int)(CellHash(ix, iz, 201) * 4) % 4];
            blockedSx = corner.Sx;
            blockedSz = corner.Sz;
            blocked = true;
        }
        var free = new List<(int Sx, int Sz)>();
        foreach (var corner in Corners)
        {
            if (blocked && corner.Sx == blockedSx && corner.Sz == blockedSz) continue;
            free.Add(corner);
        }
        int count = Math.Min(rawCount, free.Count);
        int start = free.Count == 0 ? 0 : (int)(CellHash(ix, iz, 40) * free.Count);
        float cx = ix * Cell, cz = iz * Cell;
        for (int i = 0; i < count; i++)
        {
            var (sx, sz) = free[(start + i) % free.Count];
            float x, z;
            if (style == "pillars")
            {
                x = cx + sx * 1.46f;
                z = cz + sz * 1.46f;
            }
            else
            {
                x = cx + sx * (1.46f + (float)CellHash(ix, iz, 41 + i) * 0.08f);
                z = cz + sz * (1.46f + (float)CellHash(ix, iz, 51 + i) * 0.08f);
            }
            items.Add((x, z));
        }
        return items;
    }

    public static bool StandeeInCell(int ix, int iz)
    {
        if (!StandeeCandidate(ix, iz, out _, out _)) return false;
        if (ix == 2 && iz == -1) return true;
        for (int dx = -3; dx < 4; dx++)
        {
            for (int dz = -3; dz < 4; dz++)
            {
                if (dx == 0 && dz == 0) continue;
                if (!StandeeCandidate(ix + dx, iz + dz, out _, out _)) continue;
                if (!StandeeBeats(ix, iz, ix + dx, iz + dz)) return false;
            }
        }
        return true;
    }

    public static bool StandeeCorner(int ix, int iz, out int sx, out int sz) =>
        StandeeCandidate(ix, iz, out sx, out sz) && StandeeInCell(ix, iz);

    private static bool StandeeCandidate(int ix, int iz, out int sx, out int sz)
    {
        sx = sz = 0;
        if (Level0.CoreCell(ix, iz) || CellKind(ix, iz) == "corridor" || CellStyle(ix, iz) != "plain") return false;
        bool fixedGreeter = ix == 2 && iz == -1;
        if (!fixedGreeter && StoryIndex(ix, iz) >= 0) return false;
        if (!fixedGreeter && CellHash(ix, iz, 97) >= 0.085) return false;
        float cx = ix * Cell, cz = iz * Cell;
        var furniture = FurnitureLayout(ix, iz);
        var free = new List<(int Sx, int Sz)>();
        foreach (var corner in Corners)
        {
            bool taken = false;
            foreach (var item in furniture)
            {
                if (Math.Sign(item.X - cx) == corner.Sx && Math.Sign(item.Z - cz) == corner.Sz) taken = true;
            }
            if (!taken) free.Add(corner);
        }
        if (free.Count == 0) return false;
        var pick = fixedGreeter ? Corners[3] : free[(int)(CellHash(ix, iz, 101) * free.Count) % free.Count];
        sx = pick.Sx;
        sz = pick.Sz;
        return true;
    }

    private static bool StandeeBeats(int ax, int az, int bx, int bz)
    {
        bool aFixed = ax == 2 && az == -1, bFixed = bx == 2 && bz == -1;
        if (aFixed != bFixed) return aFixed;
        double ah = CellHash(ax, az, 113), bh = CellHash(bx, bz, 113);
        if (ah != bh) return ah < bh;
        return ax < bx || (ax == bx && az < bz);
    }
}
