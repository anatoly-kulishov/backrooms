using System;
using System.Collections.Generic;
using Godot;

namespace Backrooms.World;

/// <summary>
/// Level 0 authored props: chairs, crates, wall plates, damp stain, blue tape door,
/// mirrored STOP, field case, window and the pole room.
/// Port of src/level0/props.ts, models.ts, pole-room.ts and the stain/tape parts of scene.ts.
/// </summary>
public static class Props
{
    public const float Cell = Level0.Cell;

    public static readonly (float X, float Z, float Yaw) ParlorChair = (5.2f, 5.45f, 0.42f);
    public static readonly (float X, float Z, float Yaw) OfficeChair = (Cell * 0.72f, -Cell * 0.28f, 0.55f);
    public static readonly (float X, float Z, float W, float H, float D) RadioCrate = (-1.9f, -1.75f, 0.72f, 0.48f, 0.52f);
    public static readonly (float X, float Z, float W, float H, float D) CrtCrate = (1.85f, -1.75f, 0.8f, 0.48f, 0.58f);
    public const float TapeCrateX = Cell * 2.35f;

    private const float ArmchairW = 1.464f, ArmchairD = 1.386f, ArmchairH = 1.49f;
    private const float LadderW = 0.561f, LadderD = 0.493f, LadderH = 0.902f;

    public readonly record struct WallPlate(float X, float Y, float Z, int Axis);

    public static readonly WallPlate[] Switches =
    {
        new(Cell * 0.42f, 1.22f, -Cell / 2f + Level0.Wall / 2f + 0.02f, 0),
        new(Cell / 2f - Level0.Wall / 2f - 0.02f, 1.24f, Cell * 0.4f, 1),
        new(-Cell / 2f + Level0.Wall / 2f + 0.02f, 1.20f, Cell * 1.4f, 1),
        new(-Cell / 2f + Level0.Wall / 2f + 0.02f, 1.18f, Cell * 0.32f, 1),
        new((Cell + Level0.GateWidth) / 4f, 1.22f, Cell * 2.5f - Level0.Wall / 2f - 0.02f, 0),
    };

    public static readonly WallPlate[] Outlets =
    {
        new(RadioCrate.X - 0.48f, 0.42f, -Cell / 2f + Level0.Wall / 2f + 0.02f, 0),
        new(CrtCrate.X + 0.48f, 0.42f, -Cell / 2f + Level0.Wall / 2f + 0.02f, 0),
    };

    private static float ReturnWidth => (Cell - Level0.GateWidth) / 2f - Level0.Wall;
    private static float RightReturnX => Cell + Level0.GateWidth / 2f + ReturnWidth / 2f;
    public static readonly (float X, float Y, float Z, float Pitch, float Yaw, float Roll) SunkChair =
        (RightReturnX + 0.04f, -0.12f, -Cell / 2f + 0.42f, 0.38f, 0.2f, 0.04f);

    public static readonly (float X, float Z, float Height, float Radius, float TiltX, float TiltZ, float Roll, bool Crossarm)[] Poles =
    {
        (-1.45f, 3.85f, 2.95f, 0.16f, -0.02f, 0.06f, 0.4f, false),
        (1.45f, 4.35f, 3.05f, 0.15f, 0.03f, -0.10f, -0.6f, false),
        (1.55f, 6.75f, 3.10f, 0.17f, 0.05f, -0.24f, 1.1f, true),
        (-1.55f, 6.65f, 3.00f, 0.15f, -0.04f, 0.12f, -0.2f, false),
    };

    public static List<Solid> PropSolids()
    {
        var solids = new List<Solid>();
        var parlor = YawAabb(ArmchairW, ArmchairD, ParlorChair.Yaw);
        solids.Add(new Solid(ParlorChair.X, ArmchairH / 2f, ParlorChair.Z, parlor.w, ArmchairH, parlor.d, "prop"));
        solids.Add(new Solid(TapeCrateX, 0.22f, Cell * 0.35f, 0.55f, 0.44f, 0.42f, "prop"));
        solids.Add(new Solid(-Cell * 0.28f, 0.18f, Cell * 2.15f, 0.7f, 0.36f, 0.5f, "prop"));
        var office = YawAabb(LadderW, LadderD, OfficeChair.Yaw);
        solids.Add(new Solid(OfficeChair.X, LadderH / 2f, OfficeChair.Z, office.w, LadderH, office.d, "prop"));
        solids.Add(new Solid(RightReturnX, 0.38f, SunkChair.Z + 0.2f, 0.76f, 0.76f, 0.9f, "prop"));
        foreach (var crate in new[] { RadioCrate, CrtCrate })
        {
            solids.Add(new Solid(crate.X, crate.H / 2f, crate.Z, crate.W, crate.H, crate.D, "prop"));
        }
        foreach (var pole in Poles)
        {
            solids.Add(new Solid(pole.X, 1.5f, pole.Z, 0.46f, 3.0f, 0.46f, "prop"));
        }
        return solids;
    }

    private static (float w, float d) YawAabb(float width, float depth, float yaw)
    {
        float c = Mathf.Abs(Mathf.Cos(yaw)), s = Mathf.Abs(Mathf.Sin(yaw));
        return (width * c + depth * s, width * s + depth * c);
    }

    public static Node3D Build(Node parent, CorePlan core)
    {
        var root = new Node3D { Name = "Level0Props" };
        parent.AddChild(root);

        BuildCrates(root);
        BuildChairs(root);
        BuildWallPlates(root, "switch", Switches);
        BuildWallPlates(root, "outlet", Outlets);
        BuildStain(root);
        BuildTapeDoor(root);
        BuildStopAndSuite(root);
        BuildPoleRoom(root);
        return root;
    }

    private static StandardMaterial3D SolidMaterial(string color, float roughness = 0.95f, float metalness = 0f) =>
        new() { AlbedoColor = new Color(color), Roughness = roughness, Metallic = metalness };

    public static MeshInstance3D Box(Node parent, Vector3 size, Vector3 position, Material material, string name = null)
    {
        var mesh = new MeshInstance3D
        {
            Name = name ?? "Box",
            Mesh = new BoxMesh { Size = size },
            MaterialOverride = material,
            Position = position,
        };
        parent.AddChild(mesh);
        return mesh;
    }

    private static void BuildCrates(Node root)
    {
        var cardboard = SolidMaterial("#8a7348");
        var plastic = SolidMaterial("#6a6558", 0.92f, 0.05f);
        Box(root, new Vector3(0.55f, 0.44f, 0.42f), new Vector3(TapeCrateX, 0.22f, Cell * 0.35f), cardboard, "tape-crate");
        Box(root, new Vector3(0.7f, 0.36f, 0.5f), new Vector3(-Cell * 0.28f, 0.18f, Cell * 2.15f), cardboard, "north-crate");
        foreach (var crate in new[] { RadioCrate, CrtCrate })
        {
            Box(root, new Vector3(crate.W, crate.H, crate.D), new Vector3(crate.X, crate.H / 2f, crate.Z), plastic);
        }
        Box(root, new Vector3(0.42f, 0.42f, 0.36f), new Vector3(Cell * 1.27f, 0.21f, Cell * 0.34f), cardboard, "almond-crate");
        PlaceModel(root, "almond", new Vector3(Cell * 1.27f, 0.42f, Cell * 0.34f), new Vector3(0, -2.35f, 0));
        PlaceModel(root, "vhs", new Vector3(TapeCrateX + 0.01f, 0.446f, Cell * 0.35f), new Vector3(0, 0.04f, 0), false, "devices");
        PlaceModel(root, "recorder", new Vector3(Cell - 1.5f, 0f, Cell - 1.5f), new Vector3(0, 0.5f, 0), true, "props");
        var paper = SolidMaterial("#d9d2bb", 0.94f);
        var directivePaper = Box(root, new Vector3(0.24f, 0.012f, 0.32f),
            new Vector3(-Cell * 0.28f + 0.14f, 0.372f, Cell * 2.15f + 0.02f), paper, "meg-directive-paper");
        directivePaper.Rotation = new Vector3(0, 0.22f, 0);
    }

    private static void BuildChairs(Node root)
    {
        PlaceModel(root, "armchair", new Vector3(ParlorChair.X, 0, ParlorChair.Z), new Vector3(0, ParlorChair.Yaw, 0), plantToFloor: true);
        PlaceModel(root, "ladderback_chair", new Vector3(OfficeChair.X, 0, OfficeChair.Z), new Vector3(0, OfficeChair.Yaw, 0), plantToFloor: true);
        PlaceModel(root, "sunk_chair", new Vector3(SunkChair.X, SunkChair.Y, SunkChair.Z),
            new Vector3(SunkChair.Pitch, SunkChair.Yaw, SunkChair.Roll));
    }

    private static void BuildWallPlates(Node root, string kind, WallPlate[] plates)
    {
        bool isSwitch = kind == "switch";
        float width = isSwitch ? 0.09f : 0.12f;
        float height = isSwitch ? 0.15f : 0.17f;
        var fallbackMat = new StandardMaterial3D
        {
            AlbedoTexture = GD.Load<Texture2D>($"res://assets/artwork/level0/decals/{kind}-detail.webp"),
            Transparency = BaseMaterial3D.TransparencyEnum.AlphaScissor,
            Roughness = 0.62f,
        };
        var template = LoadModel($"res://assets/artwork/level0/devices/{kind}.glb");
        foreach (var plate in plates)
        {
            float px = plate.Axis == 1 ? plate.X + (plate.X > 0 ? -0.08f : 0.08f) : plate.X;
            float pz = plate.Axis == 1 ? plate.Z : plate.Z + (plate.Z > 0 ? -0.08f : 0.08f);
            float yaw = plate.Axis == 1
                ? -Mathf.Sign(plate.X) * Mathf.Pi / 2f
                : plate.Z > 0 ? Mathf.Pi : 0f;
            var holder = new Node3D { Position = new Vector3(px, plate.Y, pz), Rotation = new Vector3(0, yaw, 0) };
            root.AddChild(holder);
            if (template != null && Instantiate(template) is Node3D model)
            {
                holder.AddChild(model);
            }
            else
            {
                var quad = new MeshInstance3D
                {
                    Mesh = new QuadMesh { Size = new Vector2(width, height) },
                    MaterialOverride = fallbackMat,
                };
                holder.AddChild(quad);
            }
        }
    }

    private static void BuildStain(Node root)
    {
        float size = Level0.DampSpot.Radius * 2.9f;
        var material = new StandardMaterial3D
        {
            AlbedoTexture = GD.Load<Texture2D>("res://assets/artwork/level0/decals/stain.webp"),
            AlbedoColor = new Color(1, 1, 1, 0.86f),
            Transparency = BaseMaterial3D.TransparencyEnum.Alpha,
            AlphaScissorThreshold = 0.02f,
            Roughness = 1f,
            Metallic = 0f,
        };
        var stain = new MeshInstance3D
        {
            Name = "DampStain",
            Mesh = new PlaneMesh { Size = new Vector2(size, size) },
            MaterialOverride = material,
            Position = new Vector3(Level0.DampSpot.X, 0.011f, Level0.DampSpot.Z),
            Rotation = new Vector3(0, 0.45f, 0),
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
        };
        root.AddChild(stain);
    }

    private static void BuildTapeDoor(Node root)
    {
        var tapeMat = new StandardMaterial3D
        {
            AlbedoColor = new Color("#2f62c4"),
            EmissionEnabled = true,
            Emission = new Color("#1a3f8a"),
            EmissionEnergyMultiplier = 0.06f,
            Roughness = 0.9f,
            Metallic = 0.02f,
        };
        float faceZ = -Cell / 2f + Level0.Wall / 2f + Level0.Wall / 2f + 0.014f;
        const float doorW = 1.02f, doorH = 2.12f, doorY = 0.06f + doorH / 2f, strip = 0.048f, over = 0.085f, depth = 0.01f;
        Box(root, new Vector3(doorW + 2 * over, strip, depth), new Vector3(0, doorY + doorH / 2f, faceZ), tapeMat, "tape-top");
        Box(root, new Vector3(doorW + 2 * over, strip, depth), new Vector3(0, doorY - doorH / 2f, faceZ), tapeMat, "tape-bottom");
        Box(root, new Vector3(strip, doorH + 2 * over, depth), new Vector3(-doorW / 2f, doorY, faceZ), tapeMat, "tape-left");
        Box(root, new Vector3(strip, doorH + 2 * over, depth), new Vector3(doorW / 2f, doorY, faceZ), tapeMat, "tape-right");
    }

    private static void BuildStopAndSuite(Node root)
    {
        // Mirrored STOP in the dim north room, facing the south doorway.
        PlaceModel(root, "mirrored_stop", new Vector3(0.25f, 0, Cell * 2f - 0.18f), new Vector3(0, Mathf.Pi, 0));
        // Field case at the blue tape door frame.
        PlaceModel(root, "field_case", new Vector3(0.72f, 0, -Cell / 2f + Level0.Wall + 0.3f), new Vector3(0, -0.42f, 0));
        // Window on the west wall of the start room.
        PlaceModel(root, "window", new Vector3(-Cell / 2f + Level0.Wall, 0, -0.45f), new Vector3(0, Mathf.Pi / 2f, 0));
    }

    private static void BuildPoleRoom(Node root)
    {
        var wood = new StandardMaterial3D
        {
            AlbedoColor = new Color("#6b4c2d"),
            EmissionEnabled = true,
            Emission = new Color("#4a321d"),
            EmissionEnergyMultiplier = 0.32f,
            Roughness = 0.94f,
            Metallic = 0.02f,
        };
        var posterMat = new StandardMaterial3D
        {
            AlbedoTexture = GD.Load<Texture2D>("res://assets/artwork/level0/decals/missing-poster.webp"),
            EmissionEnabled = true,
            EmissionTexture = GD.Load<Texture2D>("res://assets/artwork/level0/decals/missing-poster.webp"),
            EmissionEnergyMultiplier = 0.24f,
            Roughness = 0.92f,
            Metallic = 0f,
            CullMode = BaseMaterial3D.CullModeEnum.Disabled,
        };
        var metal = SolidMaterial("#4c4737", 0.55f, 0.42f);
        var room = new Node3D { Name = "PoleRoom" };
        root.AddChild(room);

        foreach (var pole in Poles)
        {
            var pivot = new Node3D
            {
                Position = new Vector3(pole.X, 0, pole.Z),
                Rotation = new Vector3(pole.TiltX, pole.Roll, pole.TiltZ),
            };
            room.AddChild(pivot);

            var shaft = new MeshInstance3D
            {
                Mesh = new CylinderMesh
                {
                    TopRadius = pole.Radius * 0.78f,
                    BottomRadius = pole.Radius,
                    Height = pole.Height,
                    RadialSegments = 10,
                },
                MaterialOverride = wood,
                Position = new Vector3(0, pole.Height / 2f, 0),
            };
            pivot.AddChild(shaft);

            foreach (float bandY in new[] { 0.95f, 2.15f })
            {
                var band = new MeshInstance3D
                {
                    Mesh = new CylinderMesh
                    {
                        TopRadius = pole.Radius + 0.012f,
                        BottomRadius = pole.Radius + 0.012f,
                        Height = 0.045f,
                        RadialSegments = 10,
                    },
                    MaterialOverride = metal,
                    Position = new Vector3(0, bandY, 0),
                };
                pivot.AddChild(band);
            }

            var flyer = new MeshInstance3D
            {
                Mesh = new CylinderMesh
                {
                    TopRadius = pole.Radius * 1.03f,
                    BottomRadius = pole.Radius * 1.03f,
                    Height = 0.68f,
                    RadialSegments = 10,
                    CapTop = false,
                    CapBottom = false,
                },
                MaterialOverride = posterMat,
                Position = new Vector3(0, 1.34f, 0),
            };
            pivot.AddChild(flyer);

            if (pole.Crossarm)
            {
                Box(pivot, new Vector3(1.18f, 0.085f, 0.085f), new Vector3(0, pole.Height - 0.28f, 0), wood);
                foreach (float offset in new[] { -0.45f, 0.45f })
                {
                    var insulator = new MeshInstance3D
                    {
                        Mesh = new CylinderMesh { TopRadius = 0.038f, BottomRadius = 0.05f, Height = 0.12f, RadialSegments = 8 },
                        MaterialOverride = metal,
                        Position = new Vector3(offset, pole.Height - 0.22f, 0),
                    };
                    pivot.AddChild(insulator);
                }
                Box(pivot, new Vector3(0.3f, 0.42f, 0.24f), new Vector3(0, 2.05f, 0), wood);
            }
        }
    }

    private static PackedScene LoadModel(string path) =>
        ResourceLoader.Exists(path) ? GD.Load<PackedScene>(path) : null;

    private static Node Instantiate(PackedScene scene)
    {
        var model = scene.Instantiate();
        if (model is Node3D node) ModelPipeline.Tune(node);
        return model;
    }

    public static Node3D PlaceModel(
        Node parent, string file, Vector3 position, Vector3 rotation, bool plantToFloor = false, string folder = "models")
    {
        var scene = LoadModel($"res://assets/artwork/level0/{folder}/{file}.glb");
        if (scene == null)
        {
            GD.PushWarning($"Model missing: {file}");
            return null;
        }
        var model = scene.Instantiate<Node3D>();
        ModelPipeline.Tune(model);
        model.Name = file;
        parent.AddChild(model);
        model.Rotation = rotation;
        model.Position = position;
        if (plantToFloor)
        {
            var box = ComputeAabb(model, Transform3D.Identity) ?? new Aabb();
            model.Position = new Vector3(position.X, position.Y - box.Position.Y, position.Z);
        }
        return model;
    }

    private static Aabb? ComputeAabb(Node node, Transform3D parentTransform)
    {
        var transform = parentTransform;
        if (node is Node3D n3)
        {
            transform = parentTransform * n3.Transform;
        }
        Aabb? result = null;
        if (node is MeshInstance3D { Mesh: not null } mesh)
        {
            result = transform * mesh.Mesh.GetAabb();
        }
        foreach (var child in node.GetChildren())
        {
            var childBox = ComputeAabb(child, transform);
            if (!childBox.HasValue) continue;
            result = !result.HasValue ? childBox : result.Value.Merge(childBox.Value);
        }
        return result ?? new Aabb();
    }
}
