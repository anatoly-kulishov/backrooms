using System;
using System.Collections.Generic;
using Godot;

namespace Backrooms.World;

/// <summary>
/// Deterministic furniture dressing for generated rooms.
/// Port of the placement layer in src/level0/render/furniture.ts with the
/// per-cell hash rules from src/level0/world/procedural.ts.
/// </summary>
public sealed class FurnitureLayer
{
    private static readonly string[] Types =
    {
        "chair", "carton", "boxes", "sofa", "table", "crt", "cabinet", "dresser",
    };

    private static readonly (float dx, float dz, float yaw)[] Anchors =
    {
        (-1.55f, -1.45f, 0.6f),
        (1.5f, -1.5f, -0.6f),
        (-1.55f, 1.45f, 2.4f),
        (1.55f, 1.45f, -2.4f),
    };

    private static (float dx, float dz, float yaw) TakeAnchor(int pick, ref int occupied)
    {
        if (occupied == (1 << Anchors.Length) - 1)
            throw new System.InvalidOperationException("Furniture layout exceeds the available corners.");
        while ((occupied & (1 << pick)) != 0) pick = (pick + 1) % Anchors.Length;
        occupied |= 1 << pick;
        return Anchors[pick];
    }

    private readonly Dictionary<string, PackedScene> _scenes = new();
    private readonly Dictionary<string, PackedScene> _extras = new();
    private readonly Dictionary<(int, int), List<Node>> _cells = new();
    public Node3D Root { get; }
    public int Placed { get; private set; }
    public bool HasCell(int ix, int iz) => _cells.ContainsKey((ix, iz));

    public FurnitureLayer(Node parent)
    {
        Root = new Node3D { Name = "Furniture" };
        parent.AddChild(Root);
        var body = new StaticBody3D { Name = "FurnitureCollision" };
        Root.AddChild(body);
        _collision = body;
        foreach (var type in Types)
        {
            var path = $"res://assets/artwork/level0/furniture/{type}.glb";
            if (ResourceLoader.Exists(path)) _scenes[type] = GD.Load<PackedScene>(path);
        }
        var extraPaths = new Dictionary<string, string>
        {
            ["armchair"] = "res://assets/artwork/level0/models/armchair.glb",
            ["radio"] = "res://assets/artwork/level0/devices/radio.glb",
            ["crt"] = "res://assets/artwork/level0/devices/crt.glb",
        };
        foreach (var pair in extraPaths)
        {
            if (ResourceLoader.Exists(pair.Value)) _extras[pair.Key] = GD.Load<PackedScene>(pair.Value);
        }
    }

    private readonly StaticBody3D _collision;

    /// <summary>Spawn a deterministic office, lounge or storage group in one 5.4 m cell.</summary>
    public void FurnishCell(int ix, int iz, int seed)
    {
        int cellKey = unchecked(ix * 73856093 ^ iz * 19349663 ^ seed);
        double variant = WorldMath.HashInt(cellKey);
        string[] layout = variant < 0.34
            ? new[] { "table", "chair", "crt" }
            : variant < 0.67
                ? new[] { "sofa", "table", "crt", "carton" }
                : new[] { "cabinet", "dresser", "boxes", "carton" };

        // Corners and wall edges keep the centre lines and doorways clear.
        float cx = ix * Level0.Cell, cz = iz * Level0.Cell;
        int occupied = 0;
        for (int i = 0; i < layout.Length; i++)
        {
            int pick = (i + (int)(WorldMath.HashInt(cellKey ^ (i * 7919)) * 4)) & 3;
            var anchor = TakeAnchor(pick, ref occupied);
            float jitterX = ((float)WorldMath.HashInt(cellKey ^ (i * 104729)) - 0.5f) * 0.35f;
            float jitterZ = ((float)WorldMath.HashInt(cellKey ^ (i * 1299709)) - 0.5f) * 0.35f;
            float x = cx + anchor.dx + jitterX;
            float z = cz + anchor.dz + jitterZ;
            float yaw = anchor.yaw + ((float)WorldMath.HashInt(cellKey ^ (i * 15485863)) - 0.5f) * 0.5f;
            Place(layout[i], new Vector3(x, 0, z), yaw);
        }
        // Second pass gives dense rooms a couple of stacked boxes near the walls.
        if (variant < 0.5)
        {
            Place(variant < 0.25 ? "carton" : "boxes",
                new Vector3(cx - 1.7f, 0, cz + 0.2f), 0.3f);
        }
    }

    /// <summary>Deterministic sparse furnishing for a streamed generated cell.</summary>
    public void FurnishGeneratedCell(int ix, int iz)
    {
        if (_cells.ContainsKey((ix, iz))) return;
        double roll = GeneratedWorld.EdgeHash(ix, iz, ix, iz, 462);
        if (roll <= 0.42)
        {
            var cell = (ix, iz);
            _cells[cell] = new List<Node>();
            float cx = ix * Level0.Cell, cz = iz * Level0.Cell;
            string[] layouts = roll < 0.14
                ? new[] { "table", "chair" }
                : roll < 0.28
                    ? new[] { "sofa", "crt" }
                    : new[] { "cabinet", "boxes", "carton" };
            int occupied = 0;
            for (int i = 0; i < layouts.Length; i++)
            {
                int pick = (int)(GeneratedWorld.EdgeHash(ix, iz, ix, iz, 470 + i) * 4) & 3;
                var anchor = TakeAnchor(pick, ref occupied);
                float x = cx + anchor.dx + ((float)GeneratedWorld.EdgeHash(ix, iz, ix, iz, 480 + i) - 0.5f) * 0.25f;
                float z = cz + anchor.dz + ((float)GeneratedWorld.EdgeHash(ix, iz, ix, iz, 490 + i) - 0.5f) * 0.25f;
                Place(layouts[i], new Vector3(x, 0, z), anchor.yaw, cell);
            }
        }
        if (GeneratedWorld.ExtrasEligible(ix, iz)) FurnishGeneratedExtras(ix, iz);
    }

    private static HashSet<(int, int)> ExtraOccupied(int ix, int iz)
    {
        var occupied = new HashSet<(int, int)>();
        float cx = ix * Level0.Cell, cz = iz * Level0.Cell;
        if (GeneratedWorld.StandeeCorner(ix, iz, out int standeeSx, out int standeeSz))
            occupied.Add((standeeSx, standeeSz));
        foreach (var item in GeneratedWorld.FurnitureLayout(ix, iz))
            occupied.Add((Math.Sign(item.X - cx), Math.Sign(item.Z - cz)));
        return occupied;
    }

    /// <summary>Armchair, radio and CRT extras in plain generated rooms (generated-extras.ts).</summary>
    private void FurnishGeneratedExtras(int ix, int iz)
    {
        (int sx, int sz)[] corners = { (-1, -1), (1, -1), (-1, 1), (1, 1) };
        var wanted = new List<(string Kind, int Salt)>();
        if (GeneratedWorld.EdgeHash(ix, iz, ix, iz, 611) < 0.16) wanted.Add(("armchair", 621));
        if (GeneratedWorld.EdgeHash(ix, iz, ix, iz, 613) < 0.11) wanted.Add(("radio", 623));
        if (GeneratedWorld.EdgeHash(ix, iz, ix, iz, 615) < 0.11) wanted.Add(("crt", 625));
        if (GeneratedWorld.EdgeHash(ix, iz, ix, iz, 617) < 0.09) wanted.Add(("almond", 627));
        if (wanted.Count == 0) return;
        var occupied = ExtraOccupied(ix, iz);
        var decal = GeneratedNoclip.InCell(ix, iz);
        float cx = ix * Level0.Cell, cz = iz * Level0.Cell;
        var cell = (ix, iz);
        if (!_cells.ContainsKey(cell)) _cells[cell] = new List<Node>();
        foreach (var (kind, salt) in wanted)
        {
            int start = (int)(GeneratedWorld.EdgeHash(ix, iz, ix, iz, salt) * 4) & 3;
            for (int step = 0; step < 4; step++)
            {
                var (sx, sz) = corners[(start + step) % 4];
                if (occupied.Contains((sx, sz))) continue;
                if (decal != null && (sx == decal.Dx || sz == decal.Dz)) continue;
                occupied.Add((sx, sz));
                if (kind == "almond") break;
                float radius = kind == "armchair" ? 1.45f : 1.72f;
                float jitter = kind == "armchair"
                    ? ((float)GeneratedWorld.EdgeHash(ix, iz, ix, iz, salt + 7) - 0.5f) * 0.44f
                    : 0f;
                float yaw = Mathf.Atan2(-sx, -sz) + jitter;
                PlaceExtra(kind, new Vector3(cx + sx * radius, 0, cz + sz * radius), yaw, cell);
                break;
            }
        }
    }

    private void PlaceExtra(string kind, Vector3 position, float yaw, (int, int) cell)
    {
        if (!_extras.TryGetValue(kind, out var scene)) return;
        if (!_cells.TryGetValue(cell, out var list))
        {
            list = new List<Node>();
            _cells[cell] = list;
        }
        Vector3 size = kind switch
        {
            "armchair" => new Vector3(1.38f, 1.49f, 1.32f),
            "radio" => new Vector3(0.48f, 0.42f, 0.32f),
            _ => new Vector3(0.72f, 0.82f, 0.56f),
        };
        Spawn(scene, $"extra_{kind}_{Placed}", position, yaw, size, list);
    }

    /// <summary>Corner of a takeaway almond bottle in a plain generated cell, matching generated-extras.ts.</summary>
    public static bool AlmondAt(int ix, int iz, out Vector3 position, out float yaw)
    {
        position = default;
        yaw = 0f;
        if (!GeneratedWorld.ExtrasEligible(ix, iz) || GeneratedWorld.LowDuct(ix, iz)) return false;
        (int sx, int sz)[] corners = { (-1, -1), (1, -1), (-1, 1), (1, 1) };
        var wanted = new List<(string Kind, int Salt)>();
        if (GeneratedWorld.EdgeHash(ix, iz, ix, iz, 611) < 0.16) wanted.Add(("armchair", 621));
        if (GeneratedWorld.EdgeHash(ix, iz, ix, iz, 613) < 0.11) wanted.Add(("radio", 623));
        if (GeneratedWorld.EdgeHash(ix, iz, ix, iz, 615) < 0.11) wanted.Add(("crt", 625));
        if (GeneratedWorld.EdgeHash(ix, iz, ix, iz, 617) < 0.09) wanted.Add(("almond", 627));
        if (!wanted.Exists(item => item.Kind == "almond")) return false;
        var occupied = ExtraOccupied(ix, iz);
        var decal = GeneratedNoclip.InCell(ix, iz);
        foreach (var (kind, salt) in wanted)
        {
            int start = (int)(GeneratedWorld.EdgeHash(ix, iz, ix, iz, salt) * 4) & 3;
            for (int step = 0; step < 4; step++)
            {
                var (sx, sz) = corners[(start + step) % 4];
                if (occupied.Contains((sx, sz))) continue;
                if (decal != null && (sx == decal.Dx || sz == decal.Dz)) continue;
                occupied.Add((sx, sz));
                if (kind == "almond")
                {
                    position = new Vector3(ix * Level0.Cell + sx * 1.72f, 0, iz * Level0.Cell + sz * 1.72f);
                    yaw = Mathf.Atan2(-sx, -sz);
                    return true;
                }
                break;
            }
        }
        return false;
    }

    public void RemoveCell(int ix, int iz)
    {
        if (!_cells.Remove((ix, iz), out var items)) return;
        foreach (var item in items)
        {
            if (GodotObject.IsInstanceValid(item)) item.QueueFree();
        }
    }

    private void Place(string type, Vector3 position, float yaw, (int, int)? cell = null)
    {
        if (!_scenes.TryGetValue(type, out var scene)) return;
        var size = type switch
        {
            "sofa" => new Vector3(1.72f, 0.95f, 0.82f),
            "table" => new Vector3(1.24f, 0.82f, 0.74f),
            "cabinet" => new Vector3(0.78f, 1.36f, 0.54f),
            "dresser" => new Vector3(1.12f, 1.18f, 0.56f),
            "crt" => new Vector3(0.84f, 0.96f, 0.56f),
            "chair" => new Vector3(0.56f, 1.0f, 0.56f),
            _ => new Vector3(0.68f, 0.6f, 0.54f),
        };
        Spawn(scene, $"furn_{type}_{Placed}", position, yaw, size, cell.HasValue ? _cells[cell.Value] : null, furnitureShader: true);
    }

    private void Spawn(PackedScene scene, string name, Vector3 position, float yaw, Vector3 size, List<Node> items, bool furnitureShader = false)
    {
        var node = scene.Instantiate<Node3D>();
        if (furnitureShader) ModelPipeline.ApplyFurnitureShader(node);
        else ModelPipeline.Tune(node);
        node.Name = name;
        node.Position = position;
        node.Rotation = new Vector3(0, yaw, 0);
        Root.AddChild(node);
        Placed++;
        items?.Add(node);
        var shape = new CollisionShape3D
        {
            Shape = new BoxShape3D { Size = size },
            Position = position + new Vector3(0, size.Y / 2f, 0),
            Rotation = new Vector3(0, yaw, 0),
        };
        _collision.AddChild(shape);
        items?.Add(shape);
    }
}
