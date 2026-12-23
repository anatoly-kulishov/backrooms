using System.Collections.Generic;
using Godot;

namespace Backrooms.World;

/// <summary>
/// Builds the Level 0 shell as merged ArrayMesh surfaces with world-space UVs
/// (port of buildLevel0 geometry setup in src/level0/scene.ts).
/// </summary>
public sealed class LevelBuilder
{
    public const string WallDiffuse = "res://assets/artwork/level0/surfaces/backrooms-wall-diffuse.webp";
    public const string WallNormal = "res://assets/artwork/level0/surfaces/backrooms-wall-normal.webp";
    public const string WallRough = "res://assets/artwork/level0/surfaces/backrooms-wall-roughness.webp";
    public const string FloorColor = "res://assets/artwork/level0/surfaces/carpet011-color.webp";
    public const string FloorNormal = "res://assets/artwork/level0/surfaces/carpet011-normal.webp";
    public const string FloorRough = "res://assets/artwork/level0/surfaces/carpet011-roughness.webp";
    public const string CeilDiffuse = "res://assets/artwork/level0/surfaces/backrooms-ceiling-tile-diffuse.webp";
    public const string CeilNormal = "res://assets/artwork/level0/surfaces/backrooms-ceiling-tile-normal.webp";
    public const string CeilRough = "res://assets/artwork/level0/surfaces/backrooms-ceiling-tile-roughness.webp";

    public const float WallTileU = 0.82f;
    public const float WallTileV = 1.15f;
    public const float FloorTile = 0.62f;
    public const float CeilTile = 0.61f;

    public sealed class Surface
    {
        public readonly List<Vector3> Verts = new();
        public readonly List<Vector3> Normals = new();
        public readonly List<Vector2> Uvs = new();
        public readonly List<int> Indices = new();
    }

    private readonly Surface _wall = new();
    private readonly Surface _floor = new();
    private readonly Surface _ceiling = new();

    internal static StandardMaterial3D MakeMaterial(
        string albedo, string normal, string rough, Color? tint = null,
        float normalScale = 0.85f, float roughness = 0.95f)
    {
        var mat = new StandardMaterial3D
        {
            AlbedoTexture = GD.Load<Texture2D>(albedo),
            NormalEnabled = true,
            NormalTexture = GD.Load<Texture2D>(normal),
            NormalScale = normalScale,
            RoughnessTexture = GD.Load<Texture2D>(rough),
            Roughness = roughness,
            Metallic = 0f,
            TextureFilter = BaseMaterial3D.TextureFilterEnum.LinearWithMipmapsAnisotropic,
        };
        if (tint.HasValue) mat.AlbedoColor = tint.Value;
        return mat;
    }

    public Node3D Build(Node parent, CorePlan core)
    {
        var solids = Level0.BuildSolids(core);
        solids.AddRange(Props.PropSolids());
        solids.AddRange(SetPieces.Solids());
        var root = new Node3D { Name = "Level0Shell" };
        parent.AddChild(root);

        var body = new StaticBody3D { Name = "Collision" };
        root.AddChild(body);

        foreach (var solid in solids)
        {
            if (solid.Finish == "prop")
            {
                body.AddChild(new CollisionShape3D
                {
                    Shape = new BoxShape3D { Size = new Vector3(solid.W, solid.H, solid.D) },
                    Position = new Vector3(solid.X, solid.Y, solid.Z),
                });
                continue;
            }
            var surface = solid.Finish switch
            {
                "floor" => _floor,
                "ceiling" => _ceiling,
                _ => _wall,
            };
            var (tileU, tileV) = solid.Finish switch
            {
                "floor" => (FloorTile, FloorTile),
                "ceiling" => (CeilTile, CeilTile),
                _ => (WallTileU, WallTileV),
            };
            AppendBox(surface, solid, tileU, tileV);

            var shape = new CollisionShape3D
            {
                Shape = new BoxShape3D
                {
                    Size = new Vector3(solid.W, solid.H, solid.D),
                },
                Position = new Vector3(solid.X, solid.Y, solid.Z),
            };
            body.AddChild(shape);
        }

        AddMesh(root, "Walls", _wall, MakeMaterial(WallDiffuse, WallNormal, WallRough, normalScale: 0.85f, roughness: 0.95f));
        AddMesh(root, "Floors", _floor, MakeMaterial(FloorColor, FloorNormal, FloorRough, new Color("#e8d9a8"), 0.72f, 1f));
        AddMesh(root, "Ceilings", _ceiling, MakeMaterial(CeilDiffuse, CeilNormal, CeilRough, normalScale: 0.58f, roughness: 1f));
        return root;
    }

    public static MeshInstance3D AddMesh(Node parent, string name, Surface surface, Material material)
    {
        if (surface.Verts.Count == 0) return null;
        var arrays = new Godot.Collections.Array();
        arrays.Resize((int)Mesh.ArrayType.Max);
        arrays[(int)Mesh.ArrayType.Vertex] = surface.Verts.ToArray();
        arrays[(int)Mesh.ArrayType.Normal] = surface.Normals.ToArray();
        arrays[(int)Mesh.ArrayType.TexUV] = surface.Uvs.ToArray();
        arrays[(int)Mesh.ArrayType.Index] = surface.Indices.ToArray();
        var mesh = new ArrayMesh();
        mesh.AddSurfaceFromArrays(Mesh.PrimitiveType.Triangles, arrays);
        mesh.SurfaceSetMaterial(0, material);
        var instance = new MeshInstance3D { Name = name, Mesh = mesh };
        parent.AddChild(instance);
        return instance;
    }

    /// <summary>Clockwise quads as seen from outside, UV projected from world metres.</summary>
    public static void AppendBox(Surface s, Solid box, float tileU, float tileV)
    {
        var center = new Vector3(box.X, box.Y, box.Z);
        var half = new Vector3(box.W / 2f, box.H / 2f, box.D / 2f);

        // normal, right, up
        var faces = new (Vector3 n, Vector3 r, Vector3 u)[]
        {
            (Vector3.Right, Vector3.Back, Vector3.Up),
            (Vector3.Left, Vector3.Forward, Vector3.Up),
            (Vector3.Back, Vector3.Right, Vector3.Up),
            (Vector3.Forward, Vector3.Left, Vector3.Up),
            (Vector3.Up, Vector3.Right, Vector3.Back),
            (Vector3.Down, Vector3.Right, Vector3.Forward),
        };
        foreach (var (n, r, u) in faces)
        {
            float rExt = Mathf.Abs(r.Dot(half));
            float uExt = Mathf.Abs(u.Dot(half));
            float nExt = Mathf.Abs(n.Dot(half));
            var c = center + n * nExt;
            var tl = c - r * rExt + u * uExt;
            var tr = c + r * rExt + u * uExt;
            var br = c + r * rExt - u * uExt;
            var bl = c - r * rExt - u * uExt;
            int baseIndex = s.Verts.Count;
            foreach (var p in new[] { tl, tr, br, bl })
            {
                s.Verts.Add(p);
                s.Normals.Add(n);
                s.Uvs.Add(WorldUv(p, n, tileU, tileV));
            }
            s.Indices.Add(baseIndex);
            s.Indices.Add(baseIndex + 1);
            s.Indices.Add(baseIndex + 2);
            s.Indices.Add(baseIndex);
            s.Indices.Add(baseIndex + 2);
            s.Indices.Add(baseIndex + 3);
        }
    }

    /// <summary>Matches worldUvMeters from src/level0/scene.ts.</summary>
    public static Vector2 WorldUv(Vector3 p, Vector3 n, float tileU, float tileV)
    {
        float nx = Mathf.Abs(n.X), ny = Mathf.Abs(n.Y), nz = Mathf.Abs(n.Z);
        if (ny >= nx && ny >= nz) return new Vector2(p.X / tileU, p.Z / tileV);
        if (nx >= nz) return new Vector2(p.Z / tileU, p.Y / tileV);
        return new Vector2(p.X / tileU, p.Y / tileV);
    }
}
