using System;
using System.Collections.Generic;
using Backrooms.Game;
using Godot;

namespace Backrooms.World;

/// <summary>
/// Level 1 freight depot: concrete shell, racks, pallets, lamps, fans, Eli and
/// the freight lift. Port of src/level0/render/stages.ts and stage-plan.ts.
/// </summary>
public sealed class StageBuilder
{
    private const float Cell = Level0.Cell;
    private const string ModelRoot = "res://assets/artwork/level1/models/";

    public Node3D Root { get; }
    public StagePlan Plan { get; }
    public Vector3 NpcPosition => new(-1.55f, 0, 1.55f);
    public bool LiftReady { get; private set; }

    private readonly List<Node3D> _fans = new();
    private readonly List<OmniLight3D> _lights = new();
    private MeshInstance3D _beacon;
    private StandardMaterial3D _emissionMat;
    private float _time;
    private float _flickerStart = -100f;
    private bool _flickering;

    private Material _wall, _floor, _ceil, _metal, _edge, _dark, _wood, _enamel, _safety,
        _walkway, _exitGlow, _exitGreen, _white, _dirt, _danger;

    private static Texture2D _finishMap, _finishNormal, _finishRough;

    public StageBuilder(Node parent)
    {
        Plan = new StagePlan();
        Root = new Node3D { Name = "Level1Depot" };
        parent.AddChild(Root);
        BuildMaterials();
        BuildWorld();
        BuildProps();
        BuildFixtures();
        BuildExit();
        BuildVisitor();
    }

    private static float Hash(int x, int y, int seed)
    {
        int h = WorldMath.Mul32(x, 374761393) ^ WorldMath.Mul32(y, 668265263) ^ WorldMath.Mul32(seed, 1274126177);
        h = WorldMath.Mul32(h ^ (int)((uint)h >> 13), 1274126177);
        return ((uint)(h ^ (int)((uint)h >> 16)) & 0xFFFFFFu) / 16777215f;
    }

    private static float Noise(float x, float y, int period, int seed)
    {
        float fx = x / 256f * period;
        float fy = y / 256f * period;
        int x0 = Mathf.FloorToInt(fx), y0 = Mathf.FloorToInt(fy);
        float tx = fx - x0, ty = fy - y0;
        float sx = tx * tx * (3f - 2f * tx), sy = ty * ty * (3f - 2f * ty);
        int Wrap(int v) => ((v % period) + period) % period;
        float a = Hash(Wrap(x0), Wrap(y0), seed);
        float b = Hash(Wrap(x0 + 1), Wrap(y0), seed);
        float c = Hash(Wrap(x0), Wrap(y0 + 1), seed);
        float d = Hash(Wrap(x0 + 1), Wrap(y0 + 1), seed);
        return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    }

    private static void FinishTextures()
    {
        if (_finishMap != null) return;
        const int size = 256;
        const int panel = 128;
        var map = Image.CreateEmpty(size, size, false, Image.Format.Rgb8);
        var normal = Image.CreateEmpty(size, size, false, Image.Format.Rgb8);
        var rough = Image.CreateEmpty(size, size, false, Image.Format.Rgb8);
        var height = new float[size * size];
        for (int y = 0; y < size; y++)
        {
            for (int x = 0; x < size; x++)
            {
                int u = x % panel, v = y % panel;
                int edge = Math.Min(Math.Min(u, panel - 1 - u), Math.Min(v, panel - 1 - v));
                bool joint = edge <= 1;
                float chamfer = edge <= 3 ? 1f - edge / 3f : 0f;
                float grain = Noise(x, y, 8, 81) * 0.5f + Noise(x, y, 32, 83) * 0.3f + Noise(x, y, 64, 87) * 0.2f;
                float streak = Noise(x * 0.12f, y * 0.45f, 12, 89);
                bool pore = Hash(x >> 1, y >> 1, 97) > 0.992f;
                float corner = Mathf.Sqrt(Mathf.Pow(Math.Min(u, panel - 1 - u) - 6f, 2f) +
                    Mathf.Pow(Math.Min(v, panel - 1 - v) - 6f, 2f));
                float tie = corner < 2.8f ? Mathf.Cos(corner / 2.8f * Mathf.Pi / 2f) : 0f;
                float tone = (Hash(x / panel, y / panel, 101) - 0.5f) * 18f;
                height[y * size + x] = joint ? 0.12f : 0.55f + chamfer * 0.06f + (grain - 0.5f) * 0.055f - tie * 0.22f - (pore ? 0.08f : 0f);
                float l = joint ? 112f : 204f + tone + (grain - 0.5f) * 48f + (streak - 0.5f) * 26f;
                l -= tie * 34f + (pore ? 26f : 0f);
                float stain = Mathf.Max(0f, Noise(x, y, 4, 107) - 0.55f) * 65f;
                float r = Mathf.Clamp(l + stain * 0.42f, 0, 255);
                float g = Mathf.Clamp(l + stain * 0.16f, 0, 255);
                float b = Mathf.Clamp(l - stain * 0.35f, 0, 255);
                map.SetPixel(x, y, new Color(r / 255f, g / 255f, b / 255f));
                float ro = Mathf.Clamp(joint ? 0.92f : 0.78f + (grain - 0.5f) * 0.18f + (streak - 0.5f) * 0.1f + stain * 0.004f, 0.2f, 0.98f);
                rough.SetPixel(x, y, new Color(ro, ro, ro));
            }
        }
        const float strength = 3.6f;
        float At(int x, int y) => height[((y % size + size) % size) * size + ((x % size + size) % size)];
        for (int y = 0; y < size; y++)
        {
            for (int x = 0; x < size; x++)
            {
                float dx = (At(x + 1, y) - At(x - 1, y)) * strength;
                float dy = (At(x, y + 1) - At(x, y - 1)) * strength;
                float len = Mathf.Sqrt(dx * dx + dy * dy + 1f);
                normal.SetPixel(x, y, new Color(-dx / len * 0.5f + 0.5f, -dy / len * 0.5f + 0.5f, 1f / len * 0.5f + 0.5f));
            }
        }
        _finishMap = ImageTexture.CreateFromImage(map);
        _finishNormal = ImageTexture.CreateFromImage(normal);
        _finishRough = ImageTexture.CreateFromImage(rough);
    }

    private static StandardMaterial3D Flat(string color, float roughness, float metallic = 0f) => new()
    {
        AlbedoColor = new Color(color),
        Roughness = roughness,
        Metallic = metallic,
    };

    private static StandardMaterial3D Unlit(string color) => new()
    {
        AlbedoColor = new Color(color),
        ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded,
    };

    private void BuildMaterials()
    {
        FinishTextures();
        _wall = new StandardMaterial3D
        {
            AlbedoColor = new Color("#9ba7ad"),
            AlbedoTexture = _finishMap,
            NormalEnabled = true,
            NormalTexture = _finishNormal,
            NormalScale = 0.45f,
            RoughnessTexture = _finishRough,
            Roughness = 1f,
            TextureFilter = BaseMaterial3D.TextureFilterEnum.LinearWithMipmapsAnisotropic,
        };
        _floor = new StandardMaterial3D
        {
            AlbedoColor = new Color("#858681"),
            AlbedoTexture = _finishMap,
            NormalEnabled = true,
            NormalTexture = _finishNormal,
            NormalScale = 0.35f,
            RoughnessTexture = _finishRough,
            Roughness = 1f,
            TextureFilter = BaseMaterial3D.TextureFilterEnum.LinearWithMipmapsAnisotropic,
        };
        _ceil = new StandardMaterial3D
        {
            AlbedoColor = new Color("#747d7e"),
            Roughness = 0.92f,
        };
        _metal = Flat("#6f787a", 0.68f, 0.28f);
        _edge = Flat("#f38b31", 0.68f, 0.16f);
        _dark = Flat("#212529", 0.78f);
        _wood = Flat("#b8936e", 0.86f);
        _enamel = Flat("#ffdaad", 0.62f, 0.06f);
        _safety = Unlit("#f6a34d");
        _walkway = Unlit("#ebbf55");
        _emissionMat = new StandardMaterial3D
        {
            AlbedoColor = new Color("#87ffcc"),
            ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded,
            EmissionEnabled = true,
            Emission = new Color("#87ffcc"),
            EmissionEnergyMultiplier = 0.8f,
        };
        _exitGlow = new StandardMaterial3D
        {
            AlbedoColor = new Color("#2dffb1"),
            ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded,
            EmissionEnabled = true,
            Emission = new Color("#2dffb1"),
            EmissionEnergyMultiplier = 1.4f,
        };
        _exitGreen = Unlit("#39e08b");
        _white = Flat("#e9ece4", 0.42f, 0.04f);
        _dirt = Flat("#0b0a07", 0.96f);
        _danger = Flat("#a33a2c", 0.36f, 0.2f);
    }

    private MeshInstance3D Box(string name, Vector3 pos, Vector3 size, Material material, Vector3 rot = default, Node parent = null)
    {
        var mesh = new MeshInstance3D
        {
            Name = name,
            Mesh = new BoxMesh { Size = size },
            MaterialOverride = material,
            Position = pos,
            Rotation = rot,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
        };
        (parent ?? Root).AddChild(mesh);
        return mesh;
    }

    private void BuildWorld()
    {
        var body = new StaticBody3D { Name = "DepotSolids" };
        Root.AddChild(body);
        var wallSurface = new LevelBuilder.Surface();
        var floorSurface = new LevelBuilder.Surface();
        var ceilSurface = new LevelBuilder.Surface();

        foreach (var solid in Plan.Solids)
        {
            if (solid.Finish == "prop") continue;
            var surface = solid.Finish == "floor" ? floorSurface
                : solid.Finish == "ceiling" ? ceilSurface : wallSurface;
            LevelBuilder.AppendBox(surface, solid, 2.4f, 2.4f);
            if (solid.Finish == "wall" && solid.Y - solid.H / 2f < 0.01f)
            {
                Box("Edge", new Vector3(solid.X, 1.03f, solid.Z),
                    new Vector3(solid.W + 0.01f, 0.074f, solid.D + 0.01f), _edge);
                Box("Base", new Vector3(solid.X, 0.06f, solid.Z),
                    new Vector3(solid.W + 0.018f, 0.12f, solid.D + 0.018f), _dark);
            }
        }
        foreach (var solid in Plan.Solids)
        {
            body.AddChild(new CollisionShape3D
            {
                Shape = new BoxShape3D { Size = new Vector3(solid.W, solid.H, solid.D) },
                Position = new Vector3(solid.X, solid.Y, solid.Z),
            });
        }
        LevelBuilder.AddMesh(Root, "DepotWalls", wallSurface, _wall);
        LevelBuilder.AddMesh(Root, "DepotFloors", floorSurface, _floor);
        LevelBuilder.AddMesh(Root, "DepotCeilings", ceilSurface, _ceil);

        // Door frames around every enclosed link; open bays stay clear.
        foreach (var l in Plan.Links)
        {
            if (Plan.IsOpenBay(l.Ax, l.Az, l.Bx, l.Bz)) continue;
            bool side = l.Ax != l.Bx;
            float x = (l.Ax + l.Bx) * Cell / 2f - (side ? Level0.Wall / 2f : 0f);
            float z = (l.Az + l.Bz) * Cell / 2f - (side ? 0f : Level0.Wall / 2f);
            const float lintel = Level0.Ceiling - 0.56f;
            const float span = StagePlan.DoorWidth;
            void Jamb(Material mat, float shift, float y, float width, float height, float depth)
            {
                var pos = side ? new Vector3(x, y, z + shift) : new Vector3(x + shift, y, z);
                var size = side ? new Vector3(depth, height, width) : new Vector3(width, height, depth);
                Box("Jamb", pos, size, mat);
            }
            Jamb(_metal, 0, lintel + 0.045f, span + 0.24f, 0.09f, Level0.Wall + 0.08f);
            foreach (int dir in new[] { -1, 1 })
            {
                float plane = (span / 2f + 0.057f) * dir;
                Jamb(_metal, plane, lintel / 2f, 0.115f, lintel, Level0.Wall + 0.1f);
                Jamb(_dark, plane, 0.55f, 0.128f, 1.1f, Level0.Wall + 0.12f);
                for (int i = 0; i < 5; i++) Jamb(_safety, plane, 0.18f + i * 0.19f, 0.13f, 0.08f, Level0.Wall + 0.128f);
                foreach (float y in new[] { 1.32f, 2.3f }) Jamb(_dark, plane, y, 0.122f, 0.06f, Level0.Wall + 0.11f);
            }
        }

        // Walkway markings along the yellow line.
        for (int i = 1; i < Plan.Walkway.Length; i++)
        {
            var a = Plan.Walkway[i - 1];
            var b = Plan.Walkway[i];
            float ax = a.X, az = a.Z, bx = b.X, bz = b.Z;
            float length = Mathf.Sqrt(Mathf.Pow(bx - ax, 2f) + Mathf.Pow(bz - az, 2f));
            float yaw = Mathf.Atan2(bx - ax, bz - az);
            foreach (int side in new[] { -1, 1 })
            {
                float offset = side * 0.64f;
                Box("WalkLine",
                    new Vector3((ax + bx) / 2f + Mathf.Cos(yaw) * offset, 0.025f + i * 0.0002f,
                        (az + bz) / 2f - Mathf.Sin(yaw) * offset),
                    new Vector3(0.08f, 0.008f, length + 0.7f), _walkway, new Vector3(0, yaw, 0));
            }
            for (float d = 1.65f; d < length - 0.3f; d += 2.4f)
            {
                var arrow = new Node3D
                {
                    Position = new Vector3(ax + Mathf.Sin(yaw) * d, 0.027f, az + Mathf.Cos(yaw) * d),
                    Rotation = new Vector3(0, yaw, 0),
                };
                Root.AddChild(arrow);
                Box("ArrowA", new Vector3(-0.11f, 0, 0.02f), new Vector3(0.06f, 0.008f, 0.42f), _walkway,
                    new Vector3(0, 0.55f, 0), arrow);
                Box("ArrowB", new Vector3(0.11f, 0, 0.02f), new Vector3(0.06f, 0.008f, 0.42f), _walkway,
                    new Vector3(0, -0.55f, 0), arrow);
            }
        }
    }

    private Node3D TryModel(string kind, Vector3 pos, float yaw = 0f, Vector3? scale = null)
    {
        string path = ModelRoot + kind + ".glb";
        if (!ResourceLoader.Exists(path)) return null;
        var scene = GD.Load<PackedScene>(path);
        if (scene == null) return null;
        var node = scene.Instantiate<Node3D>();
        ModelPipeline.Tune(node);
        node.Name = "Model_" + kind;
        node.Position = pos;
        node.Rotation = new Vector3(0, yaw, 0);
        if (scale.HasValue) node.Scale = scale.Value;
        Root.AddChild(node);
        return node;
    }

    private void BuildProps()
    {
        foreach (var prop in Plan.Props)
        {
            var s = prop.Solid;
            var center = new Vector3(s.X, 0, s.Z);
            Box("PropShadow", new Vector3(s.X, 0.016f, s.Z), new Vector3(s.W + 0.24f, 0.008f, s.D + 0.24f), _dirt);
            if (prop.Type == "boxes")
            {
                Box("PalletBase", new Vector3(s.X, 0.1f, s.Z), new Vector3(s.W, 0.2f, s.D), _wood);
                Box("PalletLoad", new Vector3(s.X, 0.48f, s.Z), new Vector3(s.W * 0.93f, 0.54f, s.D * 0.9f), _wood);
                Box("PalletCarton", new Vector3(s.X + 0.04f, 0.965f, s.Z - 0.01f), new Vector3(0.7f, 0.45f, s.D * 0.86f), _enamel);
                TryModel("pallet_stack", center);
                continue;
            }
            if (prop.Type == "pillar")
            {
                Box("Pillar", new Vector3(s.X, s.Y, s.Z), new Vector3(s.W, s.H, s.D), _wall);
                Box("PillarStripe", new Vector3(s.X, 0.34f, s.Z), new Vector3(s.W + 0.012f, 0.15f, s.D + 0.012f), _edge);
                Box("PillarCap", new Vector3(s.X, 2.84f, s.Z), new Vector3(s.W + 0.36f, 0.28f, s.D + 0.36f), _wall);
                Box("PillarCapTrim", new Vector3(s.X, 2.66f, s.Z), new Vector3(s.W + 0.16f, 0.09f, s.D + 0.16f), _wall);
                Box("PillarBand", new Vector3(s.X, 1.04f, s.Z), new Vector3(s.W + 0.022f, 0.11f, s.D + 0.022f), _safety);
                Box("PillarBase", new Vector3(s.X, 0.18f, s.Z), new Vector3(s.W + 0.028f, 0.2f, s.D + 0.028f), _dark);
                int ix = Mathf.RoundToInt(s.X / Cell), iz = Mathf.RoundToInt(s.Z / Cell);
                string bay = ((ix + iz) % 2 == 0) ? "P1" : "P2";
                AddLabel(bay, new Vector3(s.X, 1.58f, s.Z + s.D / 2f + 0.014f), 0f, 0.0022f);
                continue;
            }
            var scale = new Vector3(s.W / 1.6f, s.H / 2.45f, s.D / 0.82f);
            if (TryModel("storage_rack", center, 0f, scale) != null)
            {
                continue;
            }
            // Fallback racks when the model import is unavailable.
            foreach (int sx in new[] { -1, 1 })
            {
                foreach (int sz in new[] { -1, 1 })
                {
                    Box("RackPost", new Vector3(s.X + sx * (s.W / 2f - 0.05f), s.Y, s.Z + sz * (s.D / 2f - 0.05f)),
                        new Vector3(0.07f, s.H, 0.07f), _metal);
                }
            }
            foreach (float shelf in new[] { 0.18f, 0.83f, 1.48f, 2.14f })
            {
                Box("RackShelf", new Vector3(s.X, shelf, s.Z), new Vector3(s.W, 0.068f, s.D), _edge);
            }
            Box("RackLoadA", new Vector3(s.X - s.W * 0.2f, 0.436f, s.Z + 0.02f), new Vector3(s.W * 0.306f, 0.414f, 0.54f), _wood);
            Box("RackLoadB", new Vector3(s.X + s.W * 0.183f, 0.398f, s.Z - 0.06f), new Vector3(s.W * 0.281f, 0.336f, 0.52f), _enamel);
        }

        foreach (var d in Plan.DecorItems)
        {
            if (TryModel(d.Kind, new Vector3(d.X, 0, d.Z), d.Yaw) == null)
            {
                var s = d.Solid;
                Box("Decor", new Vector3(s.X, s.H / 2f, s.Z), new Vector3(s.W, s.H, s.D), d.Kind == "barrel" ? _danger : _metal);
            }
        }

        var drains = new (float X, float Z, float Yaw)[]
        {
            (Cell + 1.15f, -0.9f, 0.35f),
            (1.1f, Cell - 0.8f, -0.25f),
            (2 * Cell + 0.95f, Cell + 0.15f, 0.15f),
        };
        foreach (var (x, z, yaw) in drains)
        {
            TryModel("drain", new Vector3(x, 0, z), yaw);
            TryModel("leak_pipe", new Vector3(x, 0, z), yaw);
        }
    }

    private Label3D AddLabel(string text, Vector3 pos, float yaw, float pixelSize, Color? color = null, Node parent = null)
    {
        var label = new Label3D
        {
            Text = text,
            FontSize = 72,
            PixelSize = pixelSize,
            Position = pos,
            Rotation = new Vector3(0, yaw, 0),
            Modulate = color ?? new Color("#ffc76a"),
            OutlineSize = 8,
            OutlineModulate = new Color(0, 0, 0, 0.65f),
            DoubleSided = false,
        };
        (parent ?? Root).AddChild(label);
        return label;
    }

    private void BuildFixtures()
    {
        foreach (var (ix, iz) in Plan.Cells)
        {
            float x = ix * Cell, z = iz * Cell;
            Box("LampHousing", new Vector3(x, Level0.Ceiling - 0.11f, z), new Vector3(1.92f, 0.09f, 0.39f), _metal);
            Box("LampStrip", new Vector3(x, Level0.Ceiling - 0.165f, z), new Vector3(1.82f, 0.03f, 0.28f), _emissionMat);
            if ((ix + iz) % 2 == 0)
            {
                var light = new OmniLight3D
                {
                    Position = new Vector3(x, Level0.Ceiling - 0.32f, z),
                    LightColor = new Color("#bfffea"),
                    LightEnergy = 2.1f,
                    OmniRange = 9.5f,
                    OmniAttenuation = 1.54f,
                    ShadowEnabled = false,
                };
                Root.AddChild(light);
                _lights.Add(light);
            }
            foreach (int side in new[] { -1, 1 })
            {
                Box("CeilRib", new Vector3(x, 2.87f, z + side * 1.75f), new Vector3(Cell, 0.24f, 0.12f), _metal);
                Box("CeilRibShade", new Vector3(x, 2.75f, z + side * 1.75f), new Vector3(Cell, 0.045f, 0.21f), _dark);
            }
            for (int i = -4; i <= 4; i++)
            {
                Box("CeilSlat", new Vector3(x + i * 0.2f, Level0.Ceiling - 0.19f, z), new Vector3(0.018f, 0.02f, 0.3f), _metal);
            }
            if ((ix + iz) % 2 == 1)
            {
                var fan = new Node3D { Position = new Vector3(x - 1.08f, Level0.Ceiling - 0.52f, z + 0.62f) };
                Root.AddChild(fan);
                var hub = new MeshInstance3D
                {
                    Mesh = new CylinderMesh { TopRadius = 0.07f, BottomRadius = 0.07f, Height = 0.1f, RadialSegments = 10 },
                    MaterialOverride = _dark,
                };
                fan.AddChild(hub);
                for (int i = 0; i < 4; i++)
                {
                    float angle = i * Mathf.Pi * 2f / 4f;
                    Box("FanBlade", new Vector3(Mathf.Cos(angle) * 0.3f, 0, Mathf.Sin(angle) * 0.3f),
                        new Vector3(0.6f, 0.022f, 0.15f), _metal, new Vector3(0, -angle, 0), fan);
                }
                _fans.Add(fan);
            }
        }
    }

    private void BuildExit()
    {
        var exit = Plan.Exit;
        float z = exit.Z + 0.79f;
        float x = exit.X;
        if (TryModel("freight_lift", new Vector3(x, 0, z)) == null)
        {
            Box("LiftFrame", new Vector3(x, 1.25f, z), new Vector3(2.24f, 2.5f, 0.13f), _metal);
            foreach (int side in new[] { -1, 1 })
            {
                Box("LiftDoor", new Vector3(x + side * 0.53f, 1.2f, z - 0.08f), new Vector3(1.03f, 2.4f, 0.05f), _dark);
            }
        }
        foreach (int dx in new[] { -1, 1 })
        {
            Box("ExitGlow", new Vector3(x + dx * 1.056f, 1.18f, exit.Z + 0.55f), new Vector3(0.032f, 2.32f, 0.024f), _exitGlow);
        }
        Box("ExitGlowTop", new Vector3(x, 2.35f, exit.Z + 0.55f), new Vector3(2.14f, 0.031f, 0.024f), _exitGlow);
        Box("LiftPlatform", new Vector3(x, 0.012f, exit.Z - 0.15f), new Vector3(2.5f, 0.024f, 1.6f), _metal);
        Box("LiftPlatformDark", new Vector3(x, 0.026f, exit.Z - 0.15f), new Vector3(2.28f, 0.012f, 1.38f), _dark);
        foreach (int side in new[] { -1, 1 })
        {
            Box("LiftEdge", new Vector3(x + side * 1.3f, 0.03f, exit.Z - 0.15f), new Vector3(0.075f, 0.02f, 1.6f), _safety);
            Box("LiftBeam", new Vector3(x + side * 1.7f, Level0.Ceiling - 0.22f, exit.Z + 0.26f), new Vector3(0.16f, 0.16f, 2.2f), _metal);
            Box("LiftCable", new Vector3(x + side * 0.86f, Level0.Ceiling - 0.68f, exit.Z + 0.38f), new Vector3(0.048f, 0.85f, 0.048f), _dark);
            Box("LiftBlock", new Vector3(x + side * 0.86f, Level0.Ceiling - 1.12f, exit.Z + 0.38f), new Vector3(0.16f, 0.07f, 0.16f), _metal);
        }
        Box("LiftCrossBeam", new Vector3(x, Level0.Ceiling - 0.2f, exit.Z + 0.26f), new Vector3(3.6f, 0.15f, 0.22f), _metal);
        for (int i = -3; i <= 3; i++)
        {
            Box("LiftHazard", new Vector3(x + i * 0.34f, 0.034f, exit.Z - 0.86f), new Vector3(0.17f, 0.012f, 0.32f), _safety);
        }
        AddLabel(Loc.T("FREIGHT LIFT", "ГРУЗОВОЙ ЛИФТ"), new Vector3(x, 2.72f, exit.Z + 0.66f), Mathf.Pi, 0.0032f);
        _beacon = new MeshInstance3D
        {
            Mesh = new SphereMesh { Radius = 0.105f, Height = 0.21f, RadialSegments = 12, Rings = 8 },
            MaterialOverride = _exitGreen,
            Position = new Vector3(x + 1.14f, 2.72f, exit.Z + 0.66f),
        };
        Root.AddChild(_beacon);

        // Hidden white return door on the west wall of room (0, 1).
        var door = new Node3D
        {
            Position = new Vector3(StagePlan.ReturnDoor.X, 0, StagePlan.ReturnDoor.Z),
            Rotation = new Vector3(0, Mathf.Pi / 2f, 0),
        };
        Root.AddChild(door);
        Box("ReturnFrame", new Vector3(0, 1.14f, 0.02f), new Vector3(1.1f, 2.28f, 0.08f), _metal, default, door);
        Box("ReturnLeaf", new Vector3(0, 1.06f, 0.06f), new Vector3(0.96f, 2.12f, 0.09f), _white, default, door);
        Box("ReturnHandle", new Vector3(0.36f, 1.04f, 0.12f), new Vector3(0.05f, 0.18f, 0.05f), _dark, default, door);
        Box("ReturnSign", new Vector3(0, 2.44f, 0.09f), new Vector3(0.64f, 0.13f, 0.04f), _exitGreen, default, door);

        // Additional wall signage, anchored to the same closed wall faces as stages.ts.
        float wallFace = Cell / 2f - Level0.Wall - 0.012f;
        AddLabel(Loc.T("MAINTENANCE", "СЛУЖЕБНОЕ"), new Vector3(-Cell / 2f + Level0.Wall + 0.015f, 2.34f, Cell), Mathf.Pi / 2f, 0.0028f);
        AddLabel(Loc.T("STORAGE ↓", "СКЛАД ↓"), new Vector3(3 * Cell + wallFace, 2.34f, 0f), -Mathf.Pi / 2f, 0.0028f);
        AddLabel("FREIGHT ONLY", new Vector3(wallFace, 2.5f, 0f), -Mathf.Pi / 2f, 0.0026f);
        AddLabel("BAY 02", new Vector3(2 * Cell - wallFace, 2.5f, 0f), Mathf.Pi / 2f, 0.0026f);
        AddLabel("NO SMOKING", new Vector3(-wallFace, 2.5f, 2 * Cell), Mathf.Pi / 2f, 0.0026f);
    }

    private void BuildVisitor()
    {
        var npc = NpcPosition;
        var root = new Node3D
        {
            Name = "Eli",
            Position = npc,
            Rotation = new Vector3(0, Mathf.Atan2(-npc.X, -npc.Z), 0),
        };
        Root.AddChild(root);
        var coat = Flat("#394942", 0.92f);
        var coatDark = Flat("#28342f", 0.94f);
        var pants = Flat("#282b2c", 0.9f);
        var boots = Flat("#161a1a", 0.82f, 0.04f);
        var skin = Flat("#b89f82", 0.86f);
        var hat = Flat("#d7a244", 0.72f, 0.08f);
        var vest = Flat("#d7a244", 0.72f);
        var reflector = Flat("#d8d5c6", 0.55f, 0.08f);
        var hair = Flat("#322d25", 0.92f);
        var ink = Flat("#241f19", 0.9f);
        MeshInstance3D Part(Mesh mesh, Material mat, Vector3 pos, Vector3 rot = default)
        {
            var m = new MeshInstance3D { Mesh = mesh, MaterialOverride = mat, Position = pos, Rotation = rot };
            root.AddChild(m);
            return m;
        }
        foreach (int side in new[] { -1, 1 })
        {
            Part(new SphereMesh { Radius = 0.075f, Height = 0.14f, RadialSegments = 10, Rings = 6 }, boots,
                new Vector3(side * 0.105f, 0.065f, 0.045f));
            Part(new CapsuleMesh { Radius = 0.075f, Height = 0.85f, RadialSegments = 8, Rings = 4 }, pants,
                new Vector3(side * 0.105f, 0.58f, 0f));
            Part(new CapsuleMesh { Radius = 0.062f, Height = 0.7f, RadialSegments = 8, Rings = 4 }, coat,
                new Vector3(side * 0.25f, 1.12f, 0.02f), new Vector3(0, 0, side * -0.08f));
            Part(new SphereMesh { Radius = 0.1f, Height = 0.22f, RadialSegments = 10, Rings = 6 }, coat,
                new Vector3(side * 0.2f, 1.35f, 0f));
            Part(new BoxMesh { Size = new Vector3(0.17f, 0.4f, 0.055f) }, vest,
                new Vector3(side * 0.095f, 1.24f, 0.132f));
            Part(new BoxMesh { Size = new Vector3(0.14f, 0.03f, 0.025f) }, reflector,
                new Vector3(side * 0.095f, 1.17f, 0.16f));
            Part(new BoxMesh { Size = new Vector3(0.14f, 0.03f, 0.025f) }, reflector,
                new Vector3(side * 0.095f, 1.33f, 0.16f));
        }
        Part(new CapsuleMesh { Radius = 0.19f, Height = 0.75f, RadialSegments = 12, Rings = 6 }, coat,
            new Vector3(0, 1.15f, 0f));
        Part(new BoxMesh { Size = new Vector3(0.075f, 0.1f, 0.028f) }, ink, new Vector3(0.12f, 1.27f, 0.162f));
        Part(new CapsuleMesh { Radius = 0.055f, Height = 0.16f, RadialSegments = 10, Rings = 4 }, skin,
            new Vector3(0, 1.48f, 0.01f));
        Part(new SphereMesh { Radius = 0.125f, Height = 0.27f, RadialSegments = 14, Rings = 8 }, skin,
            new Vector3(0, 1.65f, 0.02f));
        Part(new SphereMesh { Radius = 0.18f, Height = 0.16f, RadialSegments = 14, Rings = 6 }, hat,
            new Vector3(0, 1.76f, 0.01f));
        Part(new CylinderMesh { TopRadius = 0.21f, BottomRadius = 0.21f, Height = 0.025f, RadialSegments = 18 }, hat,
            new Vector3(0, 1.69f, 0.02f));
        Part(new SphereMesh { Radius = 0.035f, Height = 0.07f, RadialSegments = 8, Rings = 4 }, ink,
            new Vector3(-0.052f, 1.67f, 0.125f));
        Part(new SphereMesh { Radius = 0.035f, Height = 0.07f, RadialSegments = 8, Rings = 4 }, ink,
            new Vector3(0.052f, 1.67f, 0.125f));
        Part(new BoxMesh { Size = new Vector3(0.09f, 0.11f, 0.09f) }, coatDark, new Vector3(0.32f, 0.54f, 0.18f));
        var lampMat = new StandardMaterial3D
        {
            AlbedoColor = new Color("#ffc777"),
            EmissionEnabled = true,
            Emission = new Color("#ffc777"),
            EmissionEnergyMultiplier = 1.2f,
            Roughness = 0.5f,
        };
        Part(new BoxMesh { Size = new Vector3(0.105f, 0.135f, 0.105f) }, lampMat, new Vector3(0.32f, 0.54f, 0.18f));
        var light = new OmniLight3D
        {
            Position = new Vector3(0.32f, 0.55f, 0.22f),
            LightColor = new Color("#ffc777"),
            LightEnergy = 0.75f,
            OmniRange = 4.2f,
            OmniAttenuation = 1.8f,
            ShadowEnabled = false,
        };
        root.AddChild(light);
    }

    public void TriggerFlicker()
    {
        _flickerStart = _time;
        _flickering = true;
    }

    public void Update(double delta)
    {
        _time += (float)delta;
        float flicker = 0f;
        float since = _time - _flickerStart;
        if (_flickering && since < 0.52f)
        {
            if (since < 0.06f) flicker = 0.85f;
            else if (since < 0.13f) flicker = 0.08f;
            else if (since < 0.21f) flicker = 0.8f;
            else if (since < 0.29f) flicker = 0.05f;
            else if (since < 0.4f) flicker = 0.5f;
        }
        else if (_flickering)
        {
            _flickering = false;
        }
        foreach (var light in _lights) light.LightEnergy = (1f - flicker) * 2.1f;
        if (_emissionMat != null)
        {
            _emissionMat.AlbedoColor = new Color("#87ffcc") * (1f - flicker * 0.5f);
        }
        foreach (var fan in _fans)
        {
            fan.RotateY((float)delta * 1.5f);
        }
        if (_beacon != null)
        {
            float pulse = 0.75f + Mathf.Sin(_time * 3.2f) * 0.25f;
            _beacon.Scale = new Vector3(pulse, pulse, pulse);
        }
    }
}
