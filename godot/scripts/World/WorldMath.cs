namespace Backrooms.World;

/// <summary>Port of src/level0/core.ts hashInt (JS Math.imul semantics).</summary>
public static class WorldMath
{
    public static int Mul32(int a, int b) => unchecked((int)((uint)a * (uint)b));

    public static double HashInt(int n)
    {
        int x = n;
        x = Mul32(x ^ (int)((uint)x >> 16), 0x45d9f3b);
        x = Mul32(x ^ (int)((uint)x >> 16), 0x45d9f3b);
        x ^= (int)((uint)x >> 16);
        return (uint)x / 4294967296.0;
    }
}

public readonly record struct Solid(float X, float Y, float Z, float W, float H, float D, string Finish);
