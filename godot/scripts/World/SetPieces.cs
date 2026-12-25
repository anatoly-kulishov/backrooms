using System.Collections.Generic;
using Godot;

namespace Backrooms.World;

/// <summary>
/// Authored Level 0 set pieces and film sets.
/// Port of src/level0/render/set-pieces.ts, set-piece-solids.ts, film-sets.ts.
/// </summary>
public static class SetPieces
{
    public const float PileX = 0f, PileZ = 0.55f, PileScale = 1.1f;
    private const float LadderLean = 0.175f, LadderScale = 0.834f, LadderBottomZ = 0.55f;
    public static readonly (float X, float Z) HazmatA = (4 * Level0.Cell - 1.05f, Level0.Cell - 1.05f);
    public static readonly (float X, float Z) HazmatB = (4 * Level0.Cell + 1.05f, Level0.Cell + 1.05f);
    private static readonly (float X, float Z) ChuteCell = (4 * Level0.Cell, 0f);
    private static readonly (float X, float Z) DinnerCell = (5 * Level0.Cell, 2 * Level0.Cell);

    public static List<Solid> Solids()
    {
        var solids = new List<Solid>
        {
            new(Level0.LadderTunnel.X, 0.95f, Level0.LadderTunnel.Z + 0.4f, 0.7f, 1.9f, 0.75f, "prop"),
            new(PileX + 0.067f, 1.07f, PileZ - 0.148f, 2.4f, 2.16f, 1.85f, "prop"),
            new(ChuteCell.X + 2.15f, 0.3f, ChuteCell.Z - 1.75f, 0.95f, 0.6f, 1.05f, "prop"),
            new(DinnerCell.X + 1.1f, 0.55f, DinnerCell.Z + 1.1f, 1.32f, 1.1f, 1.0f, "prop"),
            new(DinnerCell.X + 1.95f, 0.82f, DinnerCell.Z + 1.95f, 0.72f, 1.64f, 0.72f, "prop"),
        };
        return solids;
    }

    public static Node3D Build(Node parent)
    {
        var root = new Node3D { Name = "SetPieces" };
        parent.AddChild(root);
        BuildPile(root);
        BuildLadderTunnel(root);
        BuildHazmat(root);
        BuildFootprints(root);
        BuildFilmSets(root);
        return root;
    }

    private static void BuildPile(Node root)
    {
        var pile = Props.PlaceModel(root, "furniture_pile",
            new Vector3(PileX, 0, PileZ), new Vector3(0, 0, 0), false, "setpieces");
        if (pile == null) return;
        pile.Scale = new Vector3(PileScale, PileScale, PileScale);
        // Flickering TV glass in front of the pile's television.
        var screenMat = new StandardMaterial3D
        {
            AlbedoColor = new Color("#12120f"),
            EmissionEnabled = true,
            Emission = new Color("#73877a"),
            EmissionEnergyMultiplier = 0.42f,
            Roughness = 0.32f,
            Metallic = 0.1f,
        };
        var screen = new MeshInstance3D
        {
            Mesh = new QuadMesh { Size = new Vector2(0.4f, 0.29f) },
            MaterialOverride = screenMat,
            Position = new Vector3(-0.0788f, 1.6961f, -0.1918f),
            Rotation = new Vector3(0, Mathf.Pi, 0),
        };
        pile.AddChild(screen);
    }

    private static void BuildLadderTunnel(Node root)
    {
        var mount = new Node3D
        {
            Name = "LadderMount",
            Position = new Vector3(Level0.LadderTunnel.X, 0, Level0.LadderTunnel.Z),
        };
        root.AddChild(mount);
        var ladder = Props.PlaceModel(mount, "ladder", new Vector3(0, 0, 0), Vector3.Zero, false, "setpieces");
        if (ladder == null) return;
        ladder.Rotation = new Vector3(-LadderLean, 0, 0);
        ladder.Scale = new Vector3(LadderScale, LadderScale, LadderScale);
        ladder.Position = new Vector3(-0.03f * LadderScale, 0.02f, LadderBottomZ);
    }

    private static void BuildHazmat(Node root)
    {
        var group = new Node3D { Name = "HazmatPair" };
        root.AddChild(group);
        foreach (var (spot, carrying, yaw) in new[] { (HazmatA, true, 0.5f), (HazmatB, false, -2.2f) })
        {
            var figure = Props.PlaceModel(group, "hazmat", new Vector3(spot.X, 0, spot.Z), new Vector3(0, yaw, 0), false, "setpieces");
            if (figure != null)
            {
                figure.Scale = new Vector3(0.55f, 0.55f, 0.55f);
                if (carrying)
                {
                    var flightCase = Props.PlaceModel(figure, "hazmat_case", new Vector3(0, 0, 0), Vector3.Zero, false, "setpieces");
                    if (flightCase != null)
                    {
                        // Counter the figure scale so the case keeps authored proportions.
                        flightCase.Scale = new Vector3(1f / 0.55f, 1f / 0.55f, 1f / 0.55f);
                        flightCase.Position = new Vector3(-0.3f, 0.68f, 0.14f);
                    }
                }
            }
        }
    }

    private static void BuildFootprints(Node root)
    {
        var mat = new StandardMaterial3D
        {
            Transparency = BaseMaterial3D.TransparencyEnum.Alpha,
            AlbedoColor = new Color(0.29f, 0.25f, 0.17f, 0.42f),
            Roughness = 1f,
        };
        var holder = new Node3D { Name = "Footprints" };
        root.AddChild(holder);
        float startX = Level0.Cell + 0.42f;
        float startZ = Level0.Cell - 2.1f;
        for (int i = 0; i < 12; i++)
        {
            float t = i / 11f;
            float side = i % 2 == 0 ? -1f : 1f;
            float x = startX + Mathf.Sin(t * 2.4f) * 0.55f + side * 0.11f;
            float z = startZ + t * 1.9f;
            var print = new MeshInstance3D
            {
                Mesh = new PlaneMesh { Size = new Vector2(0.15f, 0.26f) },
                MaterialOverride = mat,
                Position = new Vector3(x, 0.013f, z),
                Rotation = new Vector3(0, side * 0.16f + Mathf.Sin(t * 2.4f) * 0.2f, 0),
                CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
            };
            holder.AddChild(print);
        }
    }

    private static StandardMaterial3D Mat(string color, float roughness = 0.88f, float metalness = 0.02f) =>
        new() { AlbedoColor = new Color(color), Roughness = roughness, Metallic = metalness };

    private static void BuildFilmSets(Node root)
    {
        var group = new Node3D { Name = "FilmSets" };
        root.AddChild(group);
        var wood = Mat("#6c5434", 0.8f);
        var woodDark = Mat("#3c2e1d", 0.75f);
        var pale = Mat("#d8d1bd", 0.96f);
        var paleShade = Mat("#c2baa4", 0.96f);
        var steel = Mat("#6e746f", 0.5f, 0.42f);
        var dark = Mat("#0d0c0a", 1f);
        var voidMat = Mat("#15130f", 1f);
        var wallYellow = Mat("#d2bf7d", 0.94f);
        var cabinet = Mat("#b9b6a2", 0.72f, 0.08f);
        var dim = Mat("#97937f", 0.84f);

        void AddBox(Vector3 size, Material material, Vector3 pos, Node parent = null, Vector3? rot = null)
        {
            var mesh = Props.Box(parent ?? group, size, pos, material);
            if (rot.HasValue) mesh.Rotation = rot.Value;
        }

        MeshInstance3D AddCylinder(float radiusTop, float radiusBottom, float height, Material material, Vector3 pos, Node parent = null, Vector3? rot = null)
        {
            var mesh = new MeshInstance3D
            {
                Mesh = new CylinderMesh
                {
                    TopRadius = radiusTop,
                    BottomRadius = radiusBottom,
                    Height = height,
                    RadialSegments = 12,
                },
                MaterialOverride = material,
                Position = pos,
            };
            (parent ?? group).AddChild(mesh);
            if (rot.HasValue) mesh.Rotation = rot.Value;
            return mesh;
        }

        // Laundry chute hatch in (4,0).
        var chute = new Node3D { Position = new Vector3(ChuteCell.X + 2.15f, 0, ChuteCell.Z - 1.75f) };
        group.AddChild(chute);
        AddBox(new Vector3(0.9f, 0.04f, 0.94f), steel, new Vector3(0, 0.02f, 0), chute);
        AddBox(new Vector3(0.72f, 0.01f, 0.74f), dark, new Vector3(0.02f, 0.045f, 0), chute, new Vector3(0, 0, 0.02f));
        AddBox(new Vector3(0.68f, 0.03f, 0.86f), dim, new Vector3(0.02f, 0.1f, 0), chute, new Vector3(0.2f, 0, -0.05f));
        AddBox(new Vector3(0.08f, 0.12f, 0.98f), steel, new Vector3(-0.46f, 0.07f, 0), chute);
        AddBox(new Vector3(0.08f, 0.12f, 0.98f), steel, new Vector3(0.46f, 0.07f, 0), chute);
        AddBox(new Vector3(0.98f, 0.14f, 0.08f), steel, new Vector3(0, 0.08f, -0.46f), chute);
        AddBox(new Vector3(0.98f, 0.18f, 0.08f), steel, new Vector3(0, 0.1f, 0.46f), chute);

        // Skewed corridor portal on the north wall of (4,0).
        var portal = new Node3D
        {
            Position = new Vector3(ChuteCell.X + 2.15f, 0, -Level0.Cell / 2f + Level0.Wall),
            Rotation = new Vector3(0, Mathf.Pi, 0),
        };
        group.AddChild(portal);
        AddBox(new Vector3(0.86f, 1.86f, 0.03f), voidMat, new Vector3(0, 1.05f, -0.08f), portal);
        AddBox(new Vector3(0.98f, 0.05f, 0.9f), dim, new Vector3(0, 0.3f, -0.32f), portal, new Vector3(-0.42f, 0, 0));
        AddBox(new Vector3(0.16f, 2.12f, 0.24f), wallYellow, new Vector3(-0.56f, 1.06f, -0.02f), portal, new Vector3(0, 0, -0.03f));
        AddBox(new Vector3(0.16f, 2.1f, 0.24f), wallYellow, new Vector3(0.56f, 1.05f, -0.02f), portal, new Vector3(0, 0, 0.16f));
        AddBox(new Vector3(1.34f, 0.2f, 0.24f), wallYellow, new Vector3(0.02f, 2.1f, -0.02f), portal, new Vector3(0, 0, 0.13f));

        // Dinner room in (5,2): table, plates, three pale simulacra and an open fridge.
        var dinner = new Node3D { Position = new Vector3(DinnerCell.X + 1.1f, 0, DinnerCell.Z + 1.1f) };
        group.AddChild(dinner);
        AddBox(new Vector3(1.1f, 0.07f, 0.68f), wood, new Vector3(0, 0.74f, 0), dinner);
        AddBox(new Vector3(1.02f, 0.1f, 0.6f), woodDark, new Vector3(0, 0.64f, 0), dinner);
        AddBox(new Vector3(0.24f, 0.01f, 0.32f), Mat("#d7d8ce", 0.94f), new Vector3(0.26f, 0.786f, -0.15f),
            dinner, new Vector3(0, -0.38f, 0));
        foreach (var (lx, lz) in new[] { (-0.46f, -0.26f), (0.46f, -0.26f), (-0.46f, 0.26f), (0.46f, 0.26f) })
        {
            AddBox(new Vector3(0.07f, 0.62f, 0.07f), wood, new Vector3(lx, 0.31f, lz), dinner);
        }
        var food = Mat("#6b5a45");
        foreach (var (lx, lz) in new[] { (-0.3f, 0f), (0.05f, -0.18f), (0.3f, 0.16f) })
        {
            AddCylinder(0.11f, 0.11f, 0.014f, pale, new Vector3(lx, 0.786f, lz), dinner);
            AddBox(new Vector3(0.11f, 0.035f, 0.08f), food, new Vector3(lx, 0.805f, lz), dinner);
        }
        AddBox(new Vector3(0.24f, 0.01f, 0.32f), Mat("#d7d8ce", 0.94f), new Vector3(0.26f, 0.788f, -0.15f),
            dinner, new Vector3(0, -0.38f, 0));
        void AddSeated(float sx, float sz, float yaw, float tilt)
        {
            var figure = new Node3D { Position = new Vector3(sx, 0, sz), Rotation = new Vector3(0, yaw, 0) };
            dinner.AddChild(figure);
            AddBox(new Vector3(0.4f, 0.06f, 0.4f), woodDark, new Vector3(0, 0.45f, -0.04f), figure);
            AddBox(new Vector3(0.4f, 0.52f, 0.06f), woodDark, new Vector3(0, 0.73f, -0.24f), figure);
            AddBox(new Vector3(0.34f, 0.22f, 0.3f), pale, new Vector3(0, 0.56f, 0.02f), figure);
            AddCylinder(0.16f, 0.19f, 0.52f, paleShade, new Vector3(0, 0.9f, 0.04f), figure, new Vector3(0.08f, 0, 0));
            foreach (int side in new[] { -1, 1 })
            {
                AddCylinder(0.05f, 0.06f, 0.46f, pale, new Vector3(side * 0.23f, 0.88f, 0.12f), figure);
                AddCylinder(0.065f, 0.07f, 0.44f, paleShade, new Vector3(side * 0.1f, 0.28f, 0.2f), figure, new Vector3(1.15f, 0, 0));
            }
            AddCylinder(0.055f, 0.06f, 0.1f, paleShade, new Vector3(0, 1.18f, 0.04f), figure);
            var head = new MeshInstance3D
            {
                Mesh = new SphereMesh { Radius = 0.14f, Height = 0.28f, RadialSegments = 12, Rings = 8 },
                MaterialOverride = pale,
                Position = new Vector3(0, 1.33f, 0.05f),
                Rotation = new Vector3(0, 0, tilt),
                Scale = new Vector3(0.9f, 1.12f, 0.92f),
            };
            figure.AddChild(head);
        }
        AddSeated(-0.68f, 0.02f, Mathf.Pi / 2f, 0.16f);
        AddSeated(0.04f, -0.51f, Mathf.Pi, -0.24f);
        AddSeated(0.42f, 0.36f, -Mathf.Pi * 0.72f, 0.3f);

        var fridge = new Node3D
        {
            Position = new Vector3(DinnerCell.X + 1.95f, 0, DinnerCell.Z + 1.95f),
            Rotation = new Vector3(0, -2.2f, 0),
        };
        group.AddChild(fridge);
        AddBox(new Vector3(0.62f, 1.56f, 0.6f), cabinet, new Vector3(0, 0.78f, 0), fridge);
        AddBox(new Vector3(0.54f, 0.72f, 0.04f), Mat("#e1decd"), new Vector3(0, 1.16f, 0.31f), fridge);
        AddBox(new Vector3(0.54f, 0.68f, 0.04f), Mat("#e1decd"), new Vector3(0, 0.4f, 0.31f), fridge);
        AddBox(new Vector3(0.04f, 0.28f, 0.05f), steel, new Vector3(0.24f, 1.1f, 0.35f), fridge);
        AddBox(new Vector3(0.04f, 0.28f, 0.05f), steel, new Vector3(0.24f, 0.42f, 0.35f), fridge);
        AddBox(new Vector3(0.54f, 0.7f, 0.02f), voidMat, new Vector3(0.02f, 1.16f, 0.305f), fridge);
        var door = new Node3D { Position = new Vector3(0.3f, 0, 0.3f), Rotation = new Vector3(0, 1.05f, 0) };
        fridge.AddChild(door);
        AddBox(new Vector3(0.58f, 0.68f, 0.045f), Mat("#d4d1bf"), new Vector3(0.29f, 1.16f, 0.02f), door);
        var fridgeHead = new MeshInstance3D
        {
            Mesh = new SphereMesh { Radius = 0.13f, Height = 0.26f, RadialSegments = 12, Rings = 8 },
            MaterialOverride = pale,
            Position = new Vector3(0.02f, 1.1f, 0.34f),
            Scale = new Vector3(0.95f, 1.1f, 0.95f),
        };
        fridge.AddChild(fridgeHead);

        // Showroom fragment in (5,0): shelves and cardboard boxes.
        var shelfX = 5 * Level0.Cell - (Level0.Cell / 2f - 0.65f);
        var shelfZ = -Level0.Cell / 2f + Level0.Wall + 0.08f;
        AddBox(new Vector3(0.98f, 2.22f, 0.22f), woodDark, new Vector3(shelfX, 1.11f, shelfZ));
        foreach (float y in new[] { 0.55f, 1.12f, 1.7f, 2.14f })
        {
            AddBox(new Vector3(0.92f, 0.04f, 0.32f), wood, new Vector3(shelfX, y, shelfZ + 0.06f));
        }
        var cardboard = Mat("#9c8557", 0.96f);
        var cardboardDark = Mat("#7c6843", 0.96f);
        for (int i = 0; i < 3; i++)
        {
            AddBox(new Vector3(0.26f, 0.22f, 0.22f), i % 2 == 1 ? cardboard : cardboardDark, new Vector3(shelfX - 0.28f + i * 0.28f, 0.7f, shelfZ + 0.08f));
            AddBox(new Vector3(0.25f, 0.25f, 0.22f), i % 2 == 1 ? cardboardDark : cardboard, new Vector3(shelfX - 0.28f + i * 0.28f, 1.26f, shelfZ + 0.08f));
            AddBox(new Vector3(0.24f, 0.2f, 0.2f), cardboard, new Vector3(shelfX - 0.26f + i * 0.26f, 1.83f, shelfZ + 0.07f));
        }
    }
}
