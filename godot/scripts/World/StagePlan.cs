using System;
using System.Collections.Generic;
using System.Linq;
using Godot;

namespace Backrooms.World;

/// <summary>Port of src/level0/world/stage-plan.ts: the Level 1 freight depot layout.</summary>
public sealed class StagePlan
{
    public const float DoorWidth = 3.34f;
    public (int X, int Z)[] Cells { get; } =
    {
        (0, 0), (0, 1), (1, 1), (2, 1), (3, 1),
        (0, 2), (1, 2), (2, 0), (3, 0), (3, 2),
    };

    public (int Ax, int Az, int Bx, int Bz)[] Links { get; } =
    {
        (0, 0, 0, 1), (0, 1, 1, 1), (1, 1, 2, 1),
        (2, 1, 3, 1), (3, 1, 3, 2), (0, 1, 0, 2), (0, 2, 1, 2), (1, 1, 1, 2),
        (2, 0, 2, 1), (2, 0, 3, 0), (3, 0, 3, 1),
    };

    public (int Ax, int Az, int Bx, int Bz)[] OpenBays { get; } =
    {
        (0, 1, 1, 1), (1, 1, 2, 1), (2, 1, 3, 1),
        (0, 2, 1, 2), (2, 0, 3, 0),
    };

    public (float X, float Z)[] Walkway { get; } =
    {
        (0, -0.85f), (0, Level0.Cell), (3 * Level0.Cell, Level0.Cell),
        (3 * Level0.Cell, 2 * Level0.Cell + 1.6f),
    };

    public Vector3 Start => new(0, 0, 0);
    public float StartYaw => Mathf.Pi;
    public Vector3 Exit => new(3 * Level0.Cell, 0, 2 * Level0.Cell + 1.6f);

    public static readonly Vector3 ReturnDoor = new(
        -(Level0.Cell / 2f - Level0.Wall / 2f - 0.02f), 1.1f, Level0.Cell);
    public static readonly Vector3 ReturnDoorNormal = new(1, 0, 0);

    public sealed class Prop
    {
        public string Type;
        public Solid Solid;
    }

    public sealed class Decor
    {
        public string Kind;
        public float X, Z, Yaw;
        public Solid Solid;
    }

    public List<Solid> Solids { get; } = new();
    public List<Prop> Props { get; } = new();
    public List<Decor> DecorItems { get; } = new();

    public StagePlan()
    {
        Build();
    }

    public bool IsLinked(int x, int z, int nx, int nz) =>
        Links.Any(l =>
            (l.Ax == x && l.Az == z && l.Bx == nx && l.Bz == nz) ||
            (l.Bx == x && l.Bz == z && l.Ax == nx && l.Az == nz));

    public bool IsOpenBay(int x, int z, int nx, int nz) =>
        OpenBays.Any(l =>
            (l.Ax == x && l.Az == z && l.Bx == nx && l.Bz == nz) ||
            (l.Bx == x && l.Bz == z && l.Ax == nx && l.Az == nz));

    public bool HasCell(int x, int z) => Cells.Any(c => c.X == x && c.Z == z);

    private void PropSolid(string type, float x, float z, float w, float h, float d)
    {
        var solid = new Solid(x, h / 2f, z, w, h, d, "prop");
        Props.Add(new Prop { Type = type, Solid = solid });
        Solids.Add(solid);
    }

    private void Build()
    {
        const float cell = Level0.Cell;
        var decor = new[]
        {
            new Decor { Kind = "pallet_jack", X = 3.86f, Z = 11.95f, Yaw = 0, Solid = new Solid(3.86f, 0.36f, 11.95f, 1.55f, 0.72f, 0.6f, "prop") },
            new Decor { Kind = "barrel", X = 12.52f, Z = 1.59f, Yaw = 0, Solid = new Solid(12.52f, 0.45f, 1.59f, 0.6f, 0.9f, 0.6f, "prop") },
        };
        DecorItems.AddRange(decor);

        foreach (var (ix, iz) in Cells)
        {
            float cx = ix * cell, cz = iz * cell;
            Solids.Add(new Solid(cx, -0.08f, cz, cell, 0.16f, cell, "floor"));
            Solids.Add(new Solid(cx, Level0.Ceiling, cz, cell, 0.12f, cell, "ceiling"));
            foreach (var (dx, dz) in new[] { (1, 0), (0, 1), (-1, 0), (0, -1) })
            {
                int nx = ix + dx, nz = iz + dz;
                if ((dx < 0 || dz < 0) && HasCell(nx, nz)) continue;
                if (IsLinked(ix, iz, nx, nz))
                {
                    if (!IsOpenBay(ix, iz, nx, nz))
                    {
                        foreach (var part in Level0.WideOpeningSolids(ix, iz, dx, dz, DoorWidth))
                        {
                            Solids.Add(part);
                        }
                    }
                }
                else
                {
                    float half = cell / 2f - Level0.Wall / 2f;
                    Solids.Add(new Solid(cx + dx * half, Level0.WallH / 2f, cz + dz * half,
                        dx != 0 ? Level0.Wall : cell, Level0.WallH, dz != 0 ? Level0.Wall : cell, "wall"));
                }
            }
        }

        foreach (float x in new[] { 2.7f, 8.1f, 13.5f })
        {
            PropSolid("pillar", x, 3.47f, 0.72f, Level0.Ceiling, 0.72f);
            PropSolid("pillar", x, 7.33f, 0.72f, Level0.Ceiling, 0.72f);
        }
        foreach (float x in new[] { 3.5f, 6.7f, 8.5f, 11.7f, 15.05f }) PropSolid("rack", x, 3.67f, 1.6f, 2.45f, 0.82f);
        foreach (float x in new[] { 3.5f, 7.4f, 9.2f, 12.6f, 14.5f }) PropSolid("boxes", x, 7.26f, 1.32f, 1.3f, 0.86f);
        PropSolid("rack", 12.8f, -1.85f, 2.42f, 2.45f, 0.82f);
        PropSolid("rack", 15.9f, -1.85f, 2.48f, 2.45f, 0.82f);
        PropSolid("rack", 2.65f, 12.53f, 2.18f, 2.45f, 0.82f);
        foreach (var item in decor) Solids.Add(item.Solid);
    }
}
