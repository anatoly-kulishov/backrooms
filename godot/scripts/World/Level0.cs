using System;
using System.Collections.Generic;
using System.Linq;

namespace Backrooms.World;

/// <summary>Port of the Level 0 shell from src/level0/plan.ts and src/level0/wing.ts.</summary>
public static class Level0
{
    public const float Cell = 5.4f;
    public const float Wall = 0.16f;
    public const float Ceiling = 3.05f;
    public const float WallH = Ceiling + 0.45f;
    public const float Door = 1.55f;
    public const float GateWidth = 3.2f;
    public const float NoclipWidth = 1.45f;

    public static readonly (int, int)[] Cells =
    {
        (0, 0), (1, 0), (2, 0),
        (0, 1), (1, 1), (2, 1),
        (0, 2), (1, 2),
    };

    public static readonly (int, int, int, int)[] Links =
    {
        (0, 0, 1, 0), (1, 0, 2, 0),
        (0, 0, 0, 1), (1, 0, 1, 1), (2, 0, 2, 1),
        (0, 1, 1, 1), (1, 1, 2, 1),
        (0, 1, 0, 2), (1, 1, 1, 2),
        (0, 2, 1, 2),
    };

    public static readonly (int, int)[] WingCells =
    {
        (3, 1), (4, 1), (5, 1), (4, 0), (5, 0), (4, 2), (5, 2),
    };

    /// <summary>Bare generated rooms north of the core for the greeter and furniture slice.</summary>
    public static readonly (int, int)[] ExtraCells =
    {
        (1, -1), (2, -1),
    };

    public static readonly (float X, float Z) LadderTunnel =
        (4 * Cell - (Cell + Door) / 4f, 2 * Cell - Cell / 2f);

    public static readonly (int, int, int, int) WingEntrance = (2, 1, 3, 1);

    public static readonly (int, int, int, int)[] WingLinkPairs =
    {
        WingEntrance,
        (3, 1, 4, 1), (4, 1, 5, 1), (4, 1, 4, 0), (4, 0, 5, 0),
        (5, 0, 5, 1), (4, 1, 4, 2), (4, 2, 5, 2), (5, 2, 5, 1),
    };

    public static readonly (int, int, int, int)[] Gateways =
    {
        (1, 0, 1, -1), (2, 0, 2, -1), (0, 1, -1, 1), (0, 2, -1, 2),
        (0, 2, 0, 3), (1, 2, 1, 3), (4, 0, 4, -1), (5, 0, 5, -1),
        (4, 2, 4, 3), (5, 2, 5, 3), (5, 0, 6, 0), (5, 1, 6, 1), (5, 2, 6, 2),
        (2, 0, 3, 0), (4, 0, 3, 0), (3, 1, 3, 0), (3, 1, 3, 2),
        (4, 2, 3, 2), (1, 2, 2, 2), (2, 1, 2, 2),
    };

    public static readonly (float X, float Y, float Z, float Yaw) Spawn = (0f, 0f, -1.55f, MathF.PI);
    public static readonly (float X, float Z, float Radius) DampSpot = (-1.75f, 1.2f, 0.55f);

    private const int CoreBias = 131072;
    private const long CoreSpan = 262144;
    private static readonly HashSet<long> CoreKeys = new(
        Cells.Concat(WingCells).Select(c => ((long)c.Item1 + CoreBias) * CoreSpan + (c.Item2 + CoreBias)));

    public static bool CoreCell(int ix, int iz) =>
        CoreKeys.Contains(((long)ix + CoreBias) * CoreSpan + (iz + CoreBias));

    public static bool IsGateway(int ax, int az, int bx, int bz) =>
        Gateways.Any(g =>
            (g.Item1 == ax && g.Item2 == az && g.Item3 == bx && g.Item4 == bz) ||
            (g.Item1 == bx && g.Item2 == bz && g.Item3 == ax && g.Item4 == az));

    public static List<Solid> WideOpeningSolids(
        int ix, int iz, int dx, int dz,
        float width = GateWidth, float offset = 0f, float? clearHeight = null)
    {
        float cx = ix * Cell, cz = iz * Cell, half = Cell / 2f;
        float y = WallH / 2f;
        float lintelY = Ceiling - 0.28f;
        (float y, float h) header = clearHeight == null
            ? (lintelY, 0.56f)
            : ((WallH + clearHeight.Value) / 2f, WallH - clearHeight.Value);
        var result = new List<Solid>();
        if (dx != 0)
        {
            float x = cx + dx * (half - Wall / 2f);
            float center = cz + offset;
            float near = half + offset - width / 2f;
            float far = half - offset - width / 2f;
            result.Add(new Solid(x, y, cz - half + near / 2f, Wall, WallH, near, "wall"));
            result.Add(new Solid(x, y, cz + half - far / 2f, Wall, WallH, far, "wall"));
            result.Add(new Solid(x, header.y, center, Wall, header.h, width, "wall"));
            return result;
        }
        {
            float z = cz + dz * (half - Wall / 2f);
            float center = cx + offset;
            float near = half + offset - width / 2f;
            float far = half - offset - width / 2f;
            result.Add(new Solid(cx - half + near / 2f, y, z, near, WallH, Wall, "wall"));
            result.Add(new Solid(cx + half - far / 2f, y, z, far, WallH, Wall, "wall"));
            result.Add(new Solid(center, header.y, z, width, header.h, Wall, "wall"));
            return result;
        }
    }

    public static List<Solid> RoomSolids(
        IEnumerable<(int, int)> rooms,
        IEnumerable<(int, int, int, int)> links,
        CorePlan core)
    {
        var solids = new List<Solid>();
        var linkList = links.ToList();
        float half = Cell / 2f;
        foreach (var (ix, iz) in rooms)
        {
            float cx = ix * Cell, cz = iz * Cell;
            solids.Add(new Solid(cx, -0.08f, cz, Cell, 0.16f, Cell, "floor"));
            solids.Add(new Solid(cx, Ceiling - 0.02f, cz, Cell, 0.08f, Cell, "ceiling"));
            solids.AddRange(core.GetObstacles(ix, iz));
            foreach (var (dx, dz) in new[] { (1, 0), (0, 1), (-1, 0), (0, -1) })
            {
                int nx = ix + dx, nz = iz + dz;
                if ((dx < 0 || dz < 0) && CoreCell(nx, nz)) continue;
                if (ix == 0 && iz == 0 && dz == -1)
                {
                    float side = (Cell - NoclipWidth) / 2f;
                    float wz = -half + Wall / 2f;
                    foreach (int sign in new[] { -1, 1 })
                    {
                        solids.Add(new Solid(sign * (NoclipWidth + side) / 2f, WallH / 2f, wz, side, WallH, Wall, "wall"));
                    }
                    solids.Add(new Solid(0f, WallH / 2f, wz, NoclipWidth, WallH, Wall, "noclip"));
                    continue;
                }
                if (IsGateway(ix, iz, nx, nz))
                {
                    solids.AddRange(WideOpeningSolids(ix, iz, dx, dz));
                    continue;
                }
                bool linked = linkList.Any(l =>
                    (l.Item1 == ix && l.Item2 == iz && l.Item3 == nx && l.Item4 == nz) ||
                    (l.Item1 == nx && l.Item2 == nz && l.Item3 == ix && l.Item4 == iz));
                CorePlan.Opening door = linked ? core.GetOpening(ix, iz, nx, nz) : new CorePlan.Opening(0f, 0f);
                if (!linked || door.Width <= 0f)
                {
                    solids.Add(new Solid(
                        cx + dx * (half - Wall / 2f), WallH / 2f, cz + dz * (half - Wall / 2f),
                        dx != 0 ? Wall : Cell, WallH, dz != 0 ? Wall : Cell, "wall"));
                }
                else if (door.Width < Cell)
                {
                    solids.AddRange(WideOpeningSolids(ix, iz, dx, dz, door.Width, door.Offset));
                }
            }
        }
        return solids;
    }

    public static List<Solid> BuildSolids(CorePlan core)
    {
        var solids = new List<Solid>();
        solids.AddRange(RoomSolids(Cells, Links.Append(WingEntrance), core));
        var wingLinks = WingLinkPairs.Where(e => core.GetOpening(e.Item1, e.Item2, e.Item3, e.Item4).Width > 0f);
        solids.AddRange(RoomSolids(WingCells, wingLinks, core));
        solids.AddRange(RoomSolids(ExtraCells, Enumerable.Empty<(int, int, int, int)>(), core));
        return solids;
    }
}
