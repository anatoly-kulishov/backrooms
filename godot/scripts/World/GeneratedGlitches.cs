using System.Collections.Generic;
using Godot;

namespace Backrooms.World;

/// <summary>
/// Structural and ceiling glitches inside streamed generated cells.
/// Port of src/level0/render/glitches.ts and glitch-view.ts rules.
/// </summary>
public sealed class GeneratedGlitches
{
    private const float Cell = Level0.Cell;

    private enum Kind { Riser, TiltWall, Arch, FusedPile, StopSign, CeilingHole, HangingTile, BareTube }

    private struct Feature
    {
        public Kind Kind;
        public float X, Z, Yaw, Tilt, W, H, D, Height, Y;
        public int Variant;
        public bool Reversed;
        public float Sx, Sz;
    }

    private readonly Material _wall;
    private readonly Material _floor;
    private readonly Material _ceil;
    private readonly Material _dark;
    private readonly Material _metal;
    private readonly Material _emissive;
    private readonly Material _sign;
    private readonly Material[] _pile;

    public GeneratedGlitches(Material wall, Material floor, Material ceil)
    {
        _wall = wall;
        _floor = floor;
        _ceil = ceil;
        _dark = Flat("#0e0d09", 0.96f);
        _metal = Flat("#5c625f", 0.55f, 0.35f);
        _emissive = new StandardMaterial3D
        {
            AlbedoColor = new Color("#fff6d6"),
            EmissionEnabled = true,
            Emission = new Color("#ffe9b0"),
            EmissionEnergyMultiplier = 2.2f,
            Roughness = 0.4f,
        };
        _sign = new StandardMaterial3D
        {
            AlbedoTexture = GD.Load<Texture2D>("res://assets/artwork/level0/decals/stop-sign.png"),
            AlbedoColor = new Color("#ffffff"),
            Transparency = BaseMaterial3D.TransparencyEnum.AlphaScissor,
            AlphaScissorThreshold = 0.35f,
            CullMode = BaseMaterial3D.CullModeEnum.Disabled,
            Roughness = 0.82f,
            Metallic = 0.04f,
        };
        string[] colors = { "#6f6a55", "#4a2a5a", "#8f7544", "#8a7348", "#2b2a23", "#7d735c" };
        _pile = new Material[colors.Length];
        for (int i = 0; i < colors.Length; i++) _pile[i] = Flat(colors[i], 0.84f);
    }

    private static StandardMaterial3D Flat(string color, float roughness, float metallic = 0f) => new()
    {
        AlbedoColor = new Color(color),
        Roughness = roughness,
        Metallic = metallic,
    };

    private static double Roll(int ix, int iz, int salt) => GeneratedWorld.EdgeHash(ix, iz, ix, iz, salt);

    private static Feature? Structural(int ix, int iz)
    {
        int stage = GeneratedWorld.DepthStage(ix, iz);
        float cx = ix * Cell, cz = iz * Cell;
        float[] sx = { -1, 1, -1, 1 };
        float[] sz = { -1, -1, 1, 1 };
        int corner = (int)(Roll(ix, iz, 601) * 4) % 4;
        float px = sx[corner], pz = sz[corner];
        double pick = Roll(ix, iz, 602);

        if (stage >= 2 && pick < 0.10)
        {
            int variant = (int)(Roll(ix, iz, 603) * 3) % 3;
            float depth = 0.96f + (float)Roll(ix, iz, 604) * 0.34f;
            return new Feature
            {
                Kind = Kind.FusedPile,
                X = cx + px * (Cell / 2f - 0.55f - depth * 0.25f),
                Z = cz + pz * (Cell / 2f - 0.55f - depth * 0.25f),
                Height = Level0.Ceiling * (0.66f + (float)Roll(ix, iz, 605) * 0.3f),
                Variant = variant,
            };
        }
        if (stage >= 2 && pick < 0.18)
        {
            return new Feature
            {
                Kind = Kind.Arch,
                X = cx + px * 1.78f,
                Z = cz + pz * 1.78f,
                Yaw = Mathf.Atan2(-px, -pz) + ((float)Roll(ix, iz, 606) - 0.5f) * 0.5f,
                Tilt = 0.18f + (float)Roll(ix, iz, 607) * 0.24f,
            };
        }
        if (stage >= 1 && pick < 0.30)
        {
            float w = 1.15f + (float)Roll(ix, iz, 608) * 0.45f;
            float h = 2.15f + (float)Roll(ix, iz, 609) * 0.4f;
            return new Feature
            {
                Kind = Kind.TiltWall,
                X = cx + px * (Cell / 2f - 0.78f - w * 0.2f),
                Z = cz + pz * (Cell / 2f - 0.78f - w * 0.2f),
                Yaw = Mathf.Atan2(-px, -pz) + ((float)Roll(ix, iz, 610) - 0.5f) * 0.7f,
                Tilt = 0.2f + (float)Roll(ix, iz, 611) * 0.26f,
                W = w,
                H = h,
            };
        }
        if (stage >= 1 && pick < 0.42)
        {
            return new Feature { Kind = Kind.Riser, X = cx, Z = cz, Sx = px, Sz = pz };
        }
        if (Roll(ix, iz, 612) > 0.93)
        {
            int angle = (int)(Roll(ix, iz, 613) * 4) % 4;
            return new Feature
            {
                Kind = Kind.StopSign,
                X = cx + px * 1.62f,
                Z = cz + pz * 1.62f,
                Yaw = angle * Mathf.Pi / 2f + ((float)Roll(ix, iz, 614) - 0.5f) * 0.5f,
                Reversed = Roll(ix, iz, 615) < 0.45,
            };
        }
        return null;
    }

    private static (float X, float Z) Slot(int ix, int iz, int salt)
    {
        float[] ox = { -1.05f, 1.05f, -1.05f, 1.05f };
        float[] oz = { -0.85f, -0.85f, 0.85f, 0.85f };
        int pick = (int)(Roll(ix, iz, salt) * 4) % 4;
        return (
            ix * Cell + ox[pick] + ((float)Roll(ix, iz, salt + 11) - 0.5f) * 0.5f,
            iz * Cell + oz[pick] + ((float)Roll(ix, iz, salt + 12) - 0.5f) * 0.5f);
    }

    private static List<Feature> Ceiling(int ix, int iz)
    {
        var result = new List<Feature>();
        if (Roll(ix, iz, 701) < 0.15)
        {
            var p = Slot(ix, iz, 710);
            result.Add(new Feature
            {
                Kind = Kind.CeilingHole, X = p.X, Z = p.Z,
                W = 0.46f + (float)Roll(ix, iz, 711) * 0.22f,
                D = 0.46f + (float)Roll(ix, iz, 712) * 0.22f,
                Yaw = (float)Roll(ix, iz, 713) * Mathf.Pi,
            });
        }
        if (Roll(ix, iz, 702) < 0.12)
        {
            var p = Slot(ix, iz, 720);
            result.Add(new Feature
            {
                Kind = Kind.HangingTile, X = p.X, Z = p.Z,
                Yaw = (float)Roll(ix, iz, 721) * Mathf.Pi,
                Tilt = 0.45f + (float)Roll(ix, iz, 722) * 0.65f,
                W = 0.52f + (float)Roll(ix, iz, 723) * 0.14f,
                D = 0.52f + (float)Roll(ix, iz, 724) * 0.14f,
                Y = Level0.Ceiling - 0.14f - (float)Roll(ix, iz, 725) * 0.22f,
            });
        }
        if (Roll(ix, iz, 703) < 0.09)
        {
            var p = Slot(ix, iz, 730);
            result.Add(new Feature
            {
                Kind = Kind.BareTube, X = p.X, Z = p.Z,
                Yaw = (float)Roll(ix, iz, 731) * Mathf.Pi,
                Tilt = 0.25f + (float)Roll(ix, iz, 732) * 0.55f,
                Y = Level0.Ceiling - 0.3f,
            });
        }
        return result;
    }

    public void Build(Node3D root, StaticBody3D body, int ix, int iz)
    {
        var structural = Structural(ix, iz);
        if (structural.HasValue) BuildFeature(root, body, structural.Value);
        foreach (var item in Ceiling(ix, iz)) BuildFeature(root, body, item);
    }

    private static MeshInstance3D Mesh(Node3D parent, Mesh mesh, Material material, Vector3 pos, Vector3 rot = default)
    {
        var node = new MeshInstance3D
        {
            Mesh = mesh,
            MaterialOverride = material,
            Position = pos,
            Rotation = rot,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
        };
        parent.AddChild(node);
        return node;
    }

    private static void Collide(StaticBody3D body, Vector3 pos, Vector3 size, Vector3 rot = default)
    {
        body.AddChild(new CollisionShape3D
        {
            Shape = new BoxShape3D { Size = size },
            Position = pos,
            Rotation = rot,
        });
    }

    private void BuildFeature(Node3D root, StaticBody3D body, Feature f)
    {
        switch (f.Kind)
        {
            case Kind.Riser:
            {
                var aPos = new Vector3(f.X + f.Sx * 1.9f, 0.08f, f.Z + f.Sz * 1.9f);
                var bPos = new Vector3(f.X + f.Sx * 2.25f, 0.24f, f.Z + f.Sz * 2.25f);
                Mesh(root, new BoxMesh { Size = new Vector3(1.44f, 0.16f, 1.44f) }, _floor, aPos);
                Mesh(root, new BoxMesh { Size = new Vector3(0.74f, 0.16f, 0.74f) }, _floor, bPos);
                Collide(body, aPos, new Vector3(1.44f, 0.16f, 1.44f));
                Collide(body, bPos, new Vector3(0.74f, 0.16f, 0.74f));
                break;
            }
            case Kind.TiltWall:
            {
                var node = new Node3D { Position = new Vector3(f.X, 0, f.Z), Rotation = new Vector3(f.Tilt, f.Yaw, 0) };
                root.AddChild(node);
                Mesh(node, new BoxMesh { Size = new Vector3(f.W, f.H, 0.14f) }, _wall, new Vector3(0, f.H / 2f, 0));
                float c = Mathf.Abs(Mathf.Cos(f.Yaw)), s = Mathf.Abs(Mathf.Sin(f.Yaw));
                float w = f.W * 0.85f, d = 0.55f;
                Collide(body, new Vector3(f.X, f.H * 0.45f, f.Z),
                    new Vector3(w * c + d * s, f.H * 0.9f, w * s + d * c));
                break;
            }
            case Kind.Arch:
            {
                const float span = 1.38f, height = 2.3f, thickness = 0.16f;
                var node = new Node3D
                {
                    Position = new Vector3(f.X, 0, f.Z),
                    Rotation = new Vector3(f.Tilt * 0.5f, f.Yaw, f.Tilt),
                };
                root.AddChild(node);
                foreach (float side in new[] { -1f, 1f })
                {
                    Mesh(node, new BoxMesh { Size = new Vector3(thickness, height, thickness) }, _wall,
                        new Vector3(side * span / 2f, height / 2f, 0));
                }
                Mesh(node, new BoxMesh { Size = new Vector3(span + thickness * 2f, thickness * 1.25f, thickness) }, _wall,
                    new Vector3(0, height, 0));
                Mesh(node, new BoxMesh { Size = new Vector3(span * 0.82f, thickness * 0.9f, thickness * 0.9f) }, _wall,
                    new Vector3(0.04f, height - 0.42f, 0.18f));
                float c = Mathf.Abs(Mathf.Cos(f.Yaw)), s = Mathf.Abs(Mathf.Sin(f.Yaw));
                Collide(body, new Vector3(f.X, 1.05f, f.Z),
                    new Vector3(1.55f * c + 0.5f * s, 2.1f, 1.55f * s + 0.5f * c));
                break;
            }
            case Kind.FusedPile:
            {
                var node = new Node3D { Position = new Vector3(f.X, 0, f.Z) };
                root.AddChild(node);
                var rng = new PileRng(f.Variant * 7919 + Mathf.RoundToInt(f.X * 31f + f.Z * 17f));
                int layers = Mathf.Max(4, Mathf.RoundToInt(f.Height * 2.6f));
                for (int i = 0; i < layers; i++)
                {
                    float t = i / (float)layers;
                    float y = 0.22f + t * (f.Height - 0.35f);
                    float size = 0.48f + rng.Next() * 0.42f;
                    int kind = (int)(rng.Next() * 3f);
                    Vector3 pos = new Vector3((rng.Next() - 0.5f) * 0.58f * (1f - t * 0.35f), y,
                        (rng.Next() - 0.5f) * 0.52f * (1f - t * 0.35f));
                    Vector3 rot = new Vector3((rng.Next() - 0.5f) * 0.9f, rng.Next() * Mathf.Pi, (rng.Next() - 0.5f) * 0.9f);
                    Material mat = _pile[(int)(rng.Next() * _pile.Length) % _pile.Length];
                    Mesh mesh;
                    if (kind == 0) mesh = new BoxMesh { Size = new Vector3(size, 0.24f + rng.Next() * 0.22f, size * (0.75f + rng.Next() * 0.4f)) };
                    else if (kind == 1) mesh = new CylinderMesh { TopRadius = size * 0.42f, BottomRadius = size * 0.46f, Height = 0.2f + rng.Next() * 0.26f, RadialSegments = 10 };
                    else mesh = new SphereMesh { Radius = size * 0.46f, Height = size * 0.92f * 0.62f, RadialSegments = 9, Rings = 6 };
                    Mesh(node, mesh, mat, pos, rot);
                }
                for (int i = 0; i < 4; i++)
                {
                    Vector3 pos = new Vector3((rng.Next() - 0.5f) * 0.7f, f.Height * (0.35f + rng.Next() * 0.35f),
                        (rng.Next() - 0.5f) * 0.6f);
                    Vector3 rot = new Vector3((rng.Next() - 0.5f) * 0.7f, rng.Next() * Mathf.Pi, (rng.Next() - 0.5f) * 0.7f);
                    Material mat = _pile[(int)(rng.Next() * _pile.Length) % _pile.Length];
                    Mesh(node, new BoxMesh { Size = new Vector3(0.16f, 0.9f + rng.Next() * 1.1f, 0.09f) }, mat, pos, rot);
                }
                float box = 1.05f + f.Variant * 0.08f;
                Collide(body, new Vector3(f.X, f.Height / 2f, f.Z), new Vector3(box, f.Height, box));
                break;
            }
            case Kind.StopSign:
            {
                var node = new Node3D { Position = new Vector3(f.X, 0, f.Z), Rotation = new Vector3(0, f.Yaw, 0) };
                if (f.Reversed) node.Scale = new Vector3(-1, 1, 1);
                root.AddChild(node);
                Mesh(node, new CylinderMesh { TopRadius = 0.032f, BottomRadius = 0.042f, Height = 1.92f, RadialSegments = 8 },
                    _metal, new Vector3(0, 0.96f, 0));
                Mesh(node, new QuadMesh { Size = new Vector2(0.62f, 0.62f) }, _sign, new Vector3(0, 1.72f, 0.055f));
                Collide(body, new Vector3(f.X, 0.9f, f.Z), new Vector3(0.2f, 1.8f, 0.2f));
                break;
            }
            case Kind.CeilingHole:
                Mesh(root, new BoxMesh { Size = new Vector3(f.W, 0.01f, f.D) }, _dark,
                    new Vector3(f.X, GeneratedWorld.CeilingFace - 0.012f, f.Z), new Vector3(0, f.Yaw, 0));
                break;
            case Kind.HangingTile:
                Mesh(root, new BoxMesh { Size = new Vector3(f.W, 0.026f, f.D) }, _ceil,
                    new Vector3(f.X, f.Y, f.Z), new Vector3(f.Tilt, f.Yaw, 0.08f));
                break;
            case Kind.BareTube:
                Mesh(root, new CylinderMesh { TopRadius = 0.018f, BottomRadius = 0.018f, Height = 1f, RadialSegments = 8 },
                    _emissive, new Vector3(f.X, f.Y, f.Z), new Vector3(f.Tilt, f.Yaw, Mathf.Pi / 2f + 0.1f));
                break;
        }
    }

    private struct PileRng
    {
        private uint _value;

        public PileRng(int seed)
        {
            _value = unchecked((uint)seed);
            if (_value == 0) _value = 1;
        }

        public float Next()
        {
            _value = unchecked(_value * 1664525u + 1013904223u);
            return _value / 4294967296f;
        }
    }
}
