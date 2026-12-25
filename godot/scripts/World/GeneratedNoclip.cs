using Godot;

namespace Backrooms.World;

/// <summary>
/// Deterministic soft walls in generated halls far from the core.
/// Port of src/level0/game/noclip.ts.
/// </summary>
public sealed class GeneratedNoclip
{
    public const float TriggerRadius = 0.78f;
    public int Ix, Iz, Nx, Nz, Dx, Dz;
    public Vector3 Trigger;
    public Vector3 Exit;
    public Vector3 Decal;
    public float DecalYaw;

    private static bool NearCore(int ix, int iz) =>
        ix >= -4 && ix <= 8 && iz >= -4 && iz <= 6;

    private static bool WallKind(int ix, int iz)
    {
        if (GeneratedWorld.IsAuthored(ix, iz) || GeneratedWorld.LowDuct(ix, iz)) return false;
        return !GeneratedWorld.CellRandom(ix, iz, 17, 0.24);
    }

    public static GeneratedNoclip InCell(int ix, int iz)
    {
        if (NearCore(ix, iz) || !WallKind(ix, iz)) return null;
        if (GeneratedWorld.EdgeHash(ix, iz, ix, iz, 501) >= 0.08) return null;
        (int dx, int dz)[] dirs = { (1, 0), (-1, 0), (0, 1), (0, -1) };
        (int dx, int dz, int nx, int nz) best = default;
        double bestRank = double.MaxValue;
        foreach (var (dx, dz) in dirs)
        {
            int nx = ix + dx, nz = iz + dz;
            if (!WallKind(nx, nz) || GeneratedWorld.EdgeOpen(ix, iz, nx, nz)) continue;
            double rank = GeneratedWorld.EdgeHash(ix, iz, nx, nz, 503);
            if (rank < bestRank)
            {
                bestRank = rank;
                best = (dx, dz, nx, nz);
            }
        }
        if (bestRank == double.MaxValue) return null;

        const float cell = Level0.Cell;
        float cx = ix * cell, cz = iz * cell;
        float face = cell / 2f - Level0.Wall / 2f;
        float triggerOffset = face - 0.62f;
        float decalOffset = GeneratedWorld.WallFace(ix, iz, best.dx, best.dz) - 0.014f;
        return new GeneratedNoclip
        {
            Ix = ix, Iz = iz, Nx = best.nx, Nz = best.nz, Dx = best.dx, Dz = best.dz,
            Trigger = new Vector3(cx + best.dx * triggerOffset, 0, cz + best.dz * triggerOffset),
            Exit = new Vector3(best.nx * cell - best.dx * (face - 0.9f), 0,
                best.nz * cell - best.dz * (face - 0.9f)),
            Decal = new Vector3(cx + best.dx * decalOffset, 0, cz + best.dz * decalOffset),
            DecalYaw = best.dx != 0
                ? (best.dx > 0 ? -Mathf.Pi / 2f : Mathf.Pi / 2f)
                : best.dz > 0 ? Mathf.Pi : 0f,
        };
    }

    public static GeneratedNoclip Hit(float x, float z, float lookX, float lookZ)
    {
        int cx = Mathf.RoundToInt(x / Level0.Cell);
        int cz = Mathf.RoundToInt(z / Level0.Cell);
        var spot = InCell(cx, cz);
        if (spot == null || lookX * spot.Dx + lookZ * spot.Dz < 0.35f) return null;
        float dx = x - spot.Trigger.X, dz = z - spot.Trigger.Z;
        return dx * dx + dz * dz <= TriggerRadius * TriggerRadius ? spot : null;
    }
}
