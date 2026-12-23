using System.Collections.Generic;

namespace Backrooms.World;

/// <summary>Port of src/level0/core.ts createCorePlan.</summary>
public sealed class CorePlan
{
    public readonly record struct Opening(float Width, float Offset);

    public const float Cell = 5.4f;
    public const float Door = 1.55f;
    public const float WallHeight = 3.05f + 0.45f;
    private static readonly Opening StandardDoor = new(Door, 0f);

    private readonly Dictionary<string, Opening> _doors = new();
    private readonly Dictionary<string, List<Solid>> _interiors = new();

    public Opening GetOpening(int ax, int az, int bx, int bz) =>
        _doors.TryGetValue(EdgeKey(ax, az, bx, bz), out var o) ? o : StandardDoor;

    public IReadOnlyList<Solid> GetObstacles(int ix, int iz) =>
        _interiors.TryGetValue($"{ix},{iz}", out var list) ? list : System.Array.Empty<Solid>();

    public static string EdgeKey(int ax, int az, int bx, int bz) =>
        ax < bx || (ax == bx && az < bz)
            ? $"{ax},{az}-{bx},{bz}"
            : $"{bx},{bz}-{ax},{az}";

    public static CorePlan Create(int seed)
    {
        var plan = new CorePlan();
        var doors = plan._doors;
        var interiors = plan._interiors;
        double Roll(int id) => WorldMath.HashInt(seed ^ WorldMath.Mul32(id, unchecked((int)0x9e3779b1)));
        void Close((int, int, int, int) edge) => doors[EdgeKey(edge.Item1, edge.Item2, edge.Item3, edge.Item4)] = new Opening(0f, 0f);

        if (seed == 42) return plan;

        (int, int, int, int)[] south = { (2, 0, 2, 1), (1, 1, 2, 1), (0, 1, 1, 1) };
        (int, int, int, int)[] north = { (1, 1, 1, 2), (0, 2, 1, 2) };
        int side = (int)(Roll(1) * 4);
        if (side < south.Length) Close(south[side]);
        int upper = (int)(Roll(2) * 3);
        if (side != 2 && upper < north.Length) Close(north[upper]);

        (int, int, int, int)[] wing = { (4, 1, 5, 1), (4, 0, 5, 0), (4, 2, 5, 2) };
        int detour = (int)(Roll(3) * 4);
        if (detour < wing.Length) Close(wing[detour]);

        float entryWidth = 1.65f + (float)Roll(4) * 1.35f;
        doors[EdgeKey(0, 0, 0, 1)] = new Opening(entryWidth, 0.91f - entryWidth / 2);
        doors[EdgeKey(0, 0, 1, 0)] = new Opening(1.7f + (float)Roll(5) * 1.5f, (float)Roll(6) * 0.4f);

        (int, int, int, int)[] variable = new (int, int, int, int)[]
        {
            (2, 0, 2, 1), (1, 1, 2, 1), (0, 1, 1, 1),
            (1, 1, 1, 2), (0, 2, 1, 2),
            (4, 1, 5, 1), (4, 0, 5, 0), (4, 2, 5, 2),
            (0, 1, 0, 2), (2, 1, 3, 1), (3, 1, 4, 1), (5, 0, 5, 1),
        };
        for (int i = 0; i < variable.Length; i++)
        {
            var edge = variable[i];
            string key = EdgeKey(edge.Item1, edge.Item2, edge.Item3, edge.Item4);
            if (doors.ContainsKey(key)) continue;
            double size = Roll(10 + i);
            bool hasSwitch = key == EdgeKey(0, 1, 1, 1);
            float width = size < 0.23 && !hasSwitch ? Cell : size < 0.6 ? 3.4f : 1.8f;
            float offset = width == Cell ? 0f : ((float)Roll(30 + i) - 0.5f) * 0.95f;
            doors[key] = new Opening(width, offset);
        }

        (int, int)[] postCells = { (0, 1), (1, 2), (2, 1), (3, 1), (4, 1), (5, 0), (5, 1), (4, 2) };
        foreach (var (ix, iz) in postCells)
        {
            double style = Roll(60 + ix * 3 + iz);
            if (style < 0.34) continue;
            var blocks = new List<Solid>();
            foreach (int sign in new[] { -1, 1 })
            {
                if (style < 0.65)
                {
                    float x = ix * Cell + sign * 1.48f;
                    foreach (int sideSign in new[] { -1, 1 })
                    {
                        blocks.Add(new Solid(x, WallHeight / 2f, iz * Cell + sideSign * 1.48f,
                            0.42f, WallHeight, 0.42f, "wall"));
                    }
                }
                else
                {
                    bool alongX = style < 0.825;
                    blocks.Add(new Solid(
                        ix * Cell + sign * (alongX ? 1.65f : 1.85f),
                        WallHeight / 2f,
                        iz * Cell + sign * 1.65f,
                        alongX ? 1.4f : 0.16f,
                        WallHeight,
                        alongX ? 0.16f : 1.4f,
                        "wall"));
                }
            }
            interiors[$"{ix},{iz}"] = blocks;
        }
        return plan;
    }
}
