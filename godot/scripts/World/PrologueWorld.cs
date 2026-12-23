using System;
using System.Collections.Generic;
using Godot;

namespace Backrooms.World;

/// <summary>
/// Prologue stockroom before Level 0. Port of the shell, service door and
/// main set dressing from src/level0/render/prologue.ts.
/// </summary>
public sealed class PrologueWorld
{
    public Node3D Root { get; }
    public Vector3 Spawn => new(0, 0, 3.85f);
    public float FallTriggerZ => -9.58f;

    private Node3D _leftDoor;
    private Node3D _rightDoor;
    private readonly List<(OmniLight3D Light, float Base)> _fixtures = new();
    private StandardMaterial3D _lastPanel;
    private StandardMaterial3D _slit;
    private OmniLight3D _slitLight;
    private OmniLight3D _exitLight;
    private StandardMaterial3D _yellowWall;
    private StandardMaterial3D _storeSign;
    private float _time;
    private float _doorOpen;

    private Material _concrete, _wall, _wallDark, _ceiling, _metal, _darkMetal, _rubber,
        _shelf, _shelfEdge, _cardA, _cardB, _cardC, _tape, _label, _wood, _desk, _deskEdge,
        _plastic, _coffee, _whitePaper, _greenLed, _red, _yellowFloor, _windowMat,
        _doorMat, _lampPanel;
    private StandardMaterial3D _slitMat;

    public PrologueWorld(Node parent)
    {
        Root = new Node3D { Name = "PrologueStockroom" };
        parent.AddChild(Root);
        BuildMaterials();
        BuildShell();
        BuildDoor();
        BuildYellowRoom();
        BuildFixtures();
        BuildShelves();
        BuildOffice();
        BuildDetails();
    }

    private static StandardMaterial3D Flat(string color, float roughness, float metallic = 0f) => new()
    {
        AlbedoColor = new Color(color),
        Roughness = roughness,
        Metallic = metallic,
    };

    private static StandardMaterial3D Textured(string path, Color tint, float normalScale, float roughness, string normal = "")
    {
        var mat = new StandardMaterial3D
        {
            AlbedoColor = tint,
            Roughness = roughness,
            TextureFilter = BaseMaterial3D.TextureFilterEnum.LinearWithMipmapsAnisotropic,
        };
        if (ResourceLoader.Exists(path)) mat.AlbedoTexture = GD.Load<Texture2D>(path);
        if (!string.IsNullOrEmpty(normal) && ResourceLoader.Exists(normal))
        {
            mat.NormalEnabled = true;
            mat.NormalTexture = GD.Load<Texture2D>(normal);
            mat.NormalScale = normalScale;
        }
        return mat;
    }

    private void BuildMaterials()
    {
        _concrete = Flat("#6f7472", 0.94f);
        _wall = Flat("#899090", 0.92f);
        _wallDark = Flat("#707675", 0.86f, 0.05f);
        _ceiling = Flat("#a4aaa8", 0.94f);
        _metal = Flat("#7b8386", 0.46f, 0.6f);
        _darkMetal = Flat("#363c3f", 0.5f, 0.55f);
        _rubber = Flat("#131516", 0.9f);
        _shelf = Flat("#3b4244", 0.54f, 0.5f);
        _shelfEdge = Flat("#22282a", 0.5f, 0.45f);
        _cardA = Flat("#b08f63", 0.9f);
        _cardB = Flat("#9c7c52", 0.9f);
        _cardC = Flat("#c2a172", 0.9f);
        _tape = Flat("#c6b086", 0.58f);
        _label = Flat("#e7e2d2", 0.88f);
        _wood = Flat("#8c7354", 0.9f);
        _desk = Flat("#6d6354", 0.82f);
        _deskEdge = Flat("#3a352d", 0.8f);
        _plastic = Flat("#24282a", 0.62f, 0.06f);
        _coffee = Flat("#2a1a12", 0.32f, 0.02f);
        _whitePaper = Flat("#d9d4c1", 0.95f);
        _greenLed = new StandardMaterial3D
        {
            AlbedoColor = new Color("#163d26"),
            EmissionEnabled = true,
            Emission = new Color("#6dff9e"),
            EmissionEnergyMultiplier = 1.4f,
            Roughness = 0.4f,
        };
        _red = Flat("#8f2b22", 0.52f, 0.3f);
        _yellowFloor = Flat("#8f7e45", 0.97f);
        _windowMat = Flat("#0a1018", 0.9f);
        _doorMat = Flat("#4f5a5f", 0.52f, 0.42f);
        _yellowWall = Textured("res://assets/artwork/level0/surfaces/backrooms-wall-diffuse.webp",
            new Color("#f2df9c"), 0.5f, 0.92f);
        _yellowWall.EmissionEnabled = true;
        _yellowWall.Emission = new Color("#a98a26");
        _yellowWall.EmissionEnergyMultiplier = 0.24f;
        _lampPanel = new StandardMaterial3D
        {
            AlbedoColor = new Color("#e4ebf2"),
            EmissionEnabled = true,
            Emission = new Color("#cfdcff"),
            EmissionEnergyMultiplier = 1.85f,
            Roughness = 0.36f,
        };
        _slitMat = new StandardMaterial3D
        {
            AlbedoColor = new Color("#fff3cf"),
            EmissionEnabled = true,
            Emission = new Color("#ffe3a1"),
            EmissionEnergyMultiplier = 2.2f,
            Roughness = 0.35f,
            ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded,
        };
        _slit = _slitMat;
        _storeSign = new StandardMaterial3D
        {
            AlbedoColor = new Color("#223042"),
            EmissionEnabled = true,
            Emission = new Color("#b8a067"),
            EmissionEnergyMultiplier = 0.25f,
            Roughness = 0.74f,
        };
    }

    private MeshInstance3D Box(Vector3 pos, Vector3 size, Material mat, Node parent = null, Vector3 rot = default, bool collide = false, string name = "Box")
    {
        var mesh = new MeshInstance3D
        {
            Name = name,
            Mesh = new BoxMesh { Size = size },
            MaterialOverride = mat,
            Position = pos,
            Rotation = rot,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
        };
        (parent ?? Root).AddChild(mesh);
        if (collide) Collide(pos, size, rot);
        return mesh;
    }

    private StaticBody3D _body;

    private void Collide(Vector3 pos, Vector3 size, Vector3 rot = default)
    {
        _body ??= CreateBody();
        _body.AddChild(new CollisionShape3D
        {
            Shape = new BoxShape3D { Size = size },
            Position = pos,
            Rotation = rot,
        });
    }

    private StaticBody3D CreateBody()
    {
        var body = new StaticBody3D { Name = "PrologueSolids" };
        Root.AddChild(body);
        return body;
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
            Modulate = color ?? new Color("#d7e2e6"),
            OutlineSize = 8,
            OutlineModulate = new Color(0, 0, 0, 0.55f),
            DoubleSided = false,
        };
        (parent ?? Root).AddChild(label);
        return label;
    }

    private Node3D AddModel(string folder, string file, Vector3 position, Vector3 rotation, float scale = 1f)
    {
        string path = $"res://assets/artwork/level0/{folder}/{file}.glb";
        if (!ResourceLoader.Exists(path)) return null;
        var scene = GD.Load<PackedScene>(path);
        if (scene == null) return null;
        var model = scene.Instantiate<Node3D>();
        ModelPipeline.Tune(model);
        model.Name = "Model_" + file;
        model.Position = position;
        model.Rotation = rotation;
        model.Scale = new Vector3(scale, scale, scale);
        Root.AddChild(model);
        return model;
    }

    private void BuildShell()
    {
        Box(new Vector3(0, -0.16f, -2), new Vector3(8.3f, 0.32f, 14.4f), _concrete, collide: true, name: "PrologueFloor");
        Box(new Vector3(0, 3.06f, -2), new Vector3(8.3f, 0.14f, 14.4f), _ceiling, collide: true);
        Box(new Vector3(-4.1f, 1.5f, -2), new Vector3(0.18f, 3.2f, 14.4f), _wall, collide: true);
        Box(new Vector3(4.1f, 1.5f, -2), new Vector3(0.18f, 3.2f, 14.4f), _wall, collide: true);
        Box(new Vector3(0, 1.5f, 5.05f), new Vector3(8.3f, 3.2f, 0.18f), _wall, collide: true);
        // Front service wall with the door hole.
        Box(new Vector3(-2.475f, 1.5f, -8.95f), new Vector3(3.25f, 3.2f, 0.18f), _wallDark, collide: true);
        Box(new Vector3(2.475f, 1.5f, -8.95f), new Vector3(3.25f, 3.2f, 0.18f), _wallDark, collide: true);
        Box(new Vector3(0, 2.675f, -8.95f), new Vector3(1.7f, 1.05f, 0.18f), _wallDark, collide: true);

        // Baseboards.
        Box(new Vector3(-4.0f, 0.08f, -2), new Vector3(0.05f, 0.16f, 14.2f), _rubber);
        Box(new Vector3(4.0f, 0.08f, -2), new Vector3(0.05f, 0.16f, 14.2f), _rubber);
        Box(new Vector3(0, 0.08f, 4.94f), new Vector3(8.0f, 0.16f, 0.05f), _rubber);
        Box(new Vector3(-2.42f, 0.08f, -8.84f), new Vector3(3.1f, 0.16f, 0.05f), _rubber);
        Box(new Vector3(2.42f, 0.08f, -8.84f), new Vector3(3.1f, 0.16f, 0.05f), _rubber);
        Box(new Vector3(0, 0.012f, -8.25f), new Vector3(2.0f, 0.02f, 0.34f), Flat("#c9862a", 0.84f));

        // Window recess and closed blinds on the right wall.
        Box(new Vector3(3.99f, 1.91f, 0.55f), new Vector3(0.03f, 1.48f, 1.68f), _windowMat);
        var frame = Flat("#4d575b", 0.52f, 0.38f);
        Box(new Vector3(3.96f, 1.91f, -0.24f), new Vector3(0.08f, 1.56f, 0.075f), frame);
        Box(new Vector3(3.96f, 1.91f, 1.34f), new Vector3(0.08f, 1.56f, 0.075f), frame);
        Box(new Vector3(3.96f, 2.61f, 0.55f), new Vector3(0.08f, 0.08f, 1.65f), frame);
        Box(new Vector3(3.96f, 1.62f, 0.55f), new Vector3(0.1f, 0.05f, 1.66f), frame);
        var blind = Flat("#b8b4a3", 0.72f, 0.08f);
        for (int i = 0; i < 12; i++)
        {
            Box(new Vector3(3.92f, 1.34f + i * 0.102f, 0.55f), new Vector3(0.04f, 0.013f, 1.46f), blind,
                rot: new Vector3(0, 0, 0.45f));
        }
        Box(new Vector3(3.9f, 2.55f, 0.55f), new Vector3(0.075f, 0.045f, 1.54f), _darkMetal);

        // Low stock cabinet, clock, poster, breaker panel and extinguisher.
        Collide(new Vector3(3.68f, 0.39f, 0.55f), new Vector3(0.6f, 0.78f, 1.56f));
        AddModel("devices", "stockroom_cabinet", new Vector3(3.67f, 0f, 0.55f), new Vector3(0, -Mathf.Pi / 2f, 0));
        Box(new Vector3(-4.0f, 2.28f, 1.95f), new Vector3(0.08f, 0.66f, 0.66f), _darkMetal);
        Box(new Vector3(-3.95f, 2.28f, 1.95f), new Vector3(0.03f, 0.56f, 0.56f), Flat("#dedbcb", 0.72f));
        Box(new Vector3(4.0f, 1.72f, -1.65f), new Vector3(0.06f, 0.86f, 0.66f), _darkMetal);
        if (ResourceLoader.Exists("res://assets/artwork/level0/decals/safety-poster.webp"))
        {
            Box(new Vector3(3.96f, 1.72f, -1.65f), new Vector3(0.02f, 0.76f, 0.56f),
                Textured("res://assets/artwork/level0/decals/safety-poster.webp", Colors.White, 0.5f, 0.86f));
        }
        Box(new Vector3(-4.0f, 1.45f, -0.7f), new Vector3(0.12f, 0.72f, 0.54f), _darkMetal);
        Box(new Vector3(-3.94f, 1.45f, -0.7f), new Vector3(0.04f, 0.64f, 0.46f), Flat("#7f8889", 0.55f, 0.3f));
        Box(new Vector3(-3.92f, 1.72f, -0.7f), new Vector3(0.05f, 0.18f, 0.24f), Flat("#d6b132", 0.8f));
        for (int i = 0; i < 3; i++) Box(new Vector3(-3.9f, 1.82f, -0.83f + i * 0.13f), new Vector3(0.025f, 0.05f, 0.025f), _greenLed);
        Box(new Vector3(3.95f, 1.25f, -8.15f), new Vector3(0.15f, 0.42f, 0.15f), _red);
        Box(new Vector3(-3.99f, 1.62f, 3.05f), new Vector3(0.02f, 0.56f, 0.42f), _darkMetal);
        Box(new Vector3(-3.97f, 1.64f, 3.05f), new Vector3(0.025f, 0.48f, 0.34f), _whitePaper);
        Box(new Vector3(-3.965f, 1.84f, 3.05f), new Vector3(0.03f, 0.08f, 0.34f), _red);

        // Torn panel with the warm slit on the right wall.
        Box(new Vector3(4.0f, 1.42f, -7.7f), new Vector3(0.08f, 1.9f, 0.92f), _darkMetal);
        Box(new Vector3(3.985f, 1.42f, -7.7f), new Vector3(0.07f, 1.78f, 0.82f), _rubber);
        Box(new Vector3(3.955f, 1.42f, -7.7f), new Vector3(0.02f, 1.52f, 0.64f), _yellowWall);
        Box(new Vector3(3.945f, 1.42f, -7.7f), new Vector3(0.02f, 1.5f, 0.085f), _slit);
        Box(new Vector3(3.94f, 1.36f, -7.56f), new Vector3(0.02f, 1.1f, 0.035f), _slit, rot: new Vector3(0, 0, 0.12f));
        var slitLight = new OmniLight3D
        {
            Position = new Vector3(3.35f, 1.5f, -7.65f),
            LightColor = new Color("#ffe2a0"),
            LightEnergy = 0.85f,
            OmniRange = 4.5f,
            OmniAttenuation = 1.7f,
            ShadowEnabled = false,
        };
        Root.AddChild(slitLight);
        _slitLight = slitLight;
        Box(new Vector3(-4.005f, 1.48f, -1.62f), new Vector3(0.02f, 1.05f, 0.045f), _slit);
        var breakerSlitLight = new OmniLight3D
        {
            Position = new Vector3(-3.72f, 1.55f, -1.62f),
            LightColor = new Color("#ffe0a0"),
            LightEnergy = 0.34f,
            OmniRange = 2.6f,
            OmniAttenuation = 1.9f,
            ShadowEnabled = false,
        };
        Root.AddChild(breakerSlitLight);

        // Store sign on the back wall.
        Box(new Vector3(0, 2.42f, 4.95f), new Vector3(2.9f, 0.6f, 0.03f), _storeSign);
        AddLabel("ALL NIGHT STORE", new Vector3(0, 2.42f, 4.92f), Mathf.Pi, 0.0042f, new Color("#e9d7a1"));
    }

    private void BuildDoor()
    {
        Box(new Vector3(-0.89f, 1.1f, -8.88f), new Vector3(0.14f, 2.24f, 0.2f), _darkMetal);
        Box(new Vector3(0.89f, 1.1f, -8.88f), new Vector3(0.14f, 2.24f, 0.2f), _darkMetal);
        Box(new Vector3(0, 2.2f, -8.88f), new Vector3(1.92f, 0.14f, 0.2f), _darkMetal);
        _leftDoor = new Node3D { Name = "ServiceDoorLeft", Position = new Vector3(-0.86f, 0, -9.0f) };
        _rightDoor = new Node3D { Name = "ServiceDoorRight", Position = new Vector3(0.86f, 0, -9.0f) };
        Root.AddChild(_leftDoor);
        Root.AddChild(_rightDoor);
        Box(new Vector3(0.43f, 1.06f, 0), new Vector3(0.82f, 2.12f, 0.08f), _doorMat, _leftDoor);
        Box(new Vector3(-0.43f, 1.06f, 0), new Vector3(0.82f, 2.12f, 0.08f), _doorMat, _rightDoor);
        Box(new Vector3(0.86f, 1.06f, 0.03f), new Vector3(0.04f, 2.12f, 0.11f), _darkMetal, _leftDoor);
        Box(new Vector3(0.43f, 1.05f, 0.09f), new Vector3(0.7f, 0.044f, 0.044f), _metal, _leftDoor);
        Box(new Vector3(-0.43f, 1.05f, 0.09f), new Vector3(0.7f, 0.044f, 0.044f), _metal, _rightDoor);
        Box(new Vector3(0.43f, 0.2f, 0.05f), new Vector3(0.74f, 0.28f, 0.025f), _metal, _leftDoor);
        Box(new Vector3(-0.43f, 0.2f, 0.05f), new Vector3(0.74f, 0.28f, 0.025f), _metal, _rightDoor);

        // Exit sign and service plate.
        Box(new Vector3(0, 2.38f, -8.87f), new Vector3(0.84f, 0.34f, 0.04f), _darkMetal);
        Box(new Vector3(0, 2.38f, -8.835f), new Vector3(0.74f, 0.28f, 0.03f), _greenLed);
        AddLabel("SERVICE", new Vector3(0, 2.38f, -8.815f), 0, 0.0028f, new Color("#d9ffe7"));
        var exitLight = new OmniLight3D
        {
            Position = new Vector3(0, 2.15f, -8.2f),
            LightColor = new Color("#76ffb0"),
            LightEnergy = 0.95f,
            OmniRange = 4.5f,
            OmniAttenuation = 1.8f,
            ShadowEnabled = false,
        };
        Root.AddChild(exitLight);
        _exitLight = exitLight;
    }

    private void BuildYellowRoom()
    {
        Box(new Vector3(0, -0.35f, -12.8f), new Vector3(8.3f, 0.2f, 7.5f), _yellowFloor);
        Box(new Vector3(0, 3.02f, -12.8f), new Vector3(8.3f, 0.14f, 7.5f), _ceiling);
        Box(new Vector3(0, 1.35f, -16.2f), new Vector3(8.3f, 3.4f, 0.18f), _yellowWall);
        Box(new Vector3(-4.1f, 1.35f, -12.8f), new Vector3(0.18f, 3.4f, 7.5f), _yellowWall);
        Box(new Vector3(4.1f, 1.35f, -12.8f), new Vector3(0.18f, 3.4f, 7.5f), _yellowWall);
        var yellowLight = new OmniLight3D
        {
            Position = new Vector3(0, 2.2f, -11.8f),
            LightColor = new Color("#ffe083"),
            LightEnergy = 2.6f,
            OmniRange = 12f,
            OmniAttenuation = 1.5f,
            ShadowEnabled = false,
        };
        Root.AddChild(yellowLight);
    }

    private void BuildFixtures()
    {
        foreach (float z in new[] { 2.4f, -2.2f, -6.6f })
        {
            Box(new Vector3(0, 2.95f, z), new Vector3(2.35f, 0.09f, 0.48f), _darkMetal);
            Box(new Vector3(0, 2.89f, z), new Vector3(2.12f, 0.035f, 0.32f), _lampPanel);
            var mat = (StandardMaterial3D)_lampPanel;
            _lastPanel = mat;
            var light = new OmniLight3D
            {
                Position = new Vector3(0, 2.58f, z),
                LightColor = new Color("#dde7ff"),
                LightEnergy = z == -6.6f ? 1.7f : 2.05f,
                OmniRange = 10.5f,
                OmniAttenuation = 1.55f,
                ShadowEnabled = false,
            };
            Root.AddChild(light);
            _fixtures.Add((light, light.LightEnergy));
        }
        foreach (float x in new[] { -3.76f, 3.76f })
        {
            Box(new Vector3(x, 2.78f, -2), new Vector3(0.07f, 0.07f, 13.8f), _metal);
            for (float z = -8; z <= 4; z += 2.4f) Box(new Vector3(x, 2.86f, z), new Vector3(0.18f, 0.1f, 0.05f), _darkMetal);
        }
        foreach (float z in new[] { 0.2f, -3.8f, -7.7f })
        {
            Box(new Vector3(1.7f, 2.88f, z), new Vector3(0.05f, 0.09f, 0.05f), _metal);
            Box(new Vector3(1.7f, 2.82f, z), new Vector3(0.12f, 0.05f, 0.12f), _red);
        }
        foreach (float x in new[] { -1.8f, 1.8f })
        {
            Box(new Vector3(x, 2.98f, -4.4f), new Vector3(0.84f, 0.008f, 0.28f), _rubber);
            foreach (int side in new[] { -1, 1 })
            {
                Box(new Vector3(x + side * 0.44f, 2.962f, -4.4f), new Vector3(0.04f, 0.052f, 0.38f), _metal);
                Box(new Vector3(x, 2.962f, -4.4f + side * 0.17f), new Vector3(0.92f, 0.052f, 0.04f), _metal);
            }
        }
    }

    private void AddShelf(float x, float z, float depth)
    {
        var group = new Node3D { Position = new Vector3(x, 0, z) };
        Root.AddChild(group);
        foreach (float y in new[] { 0.28f, 0.95f, 1.62f, 2.25f })
        {
            Box(new Vector3(0, y, 0), new Vector3(0.82f, 0.045f, depth), _shelf, group);
            foreach (int side in new[] { -1, 1 })
            {
                Box(new Vector3(side * 0.42f, y - 0.01f, 0), new Vector3(0.04f, 0.07f, depth + 0.02f), _shelfEdge, group);
            }
        }
        foreach (float px in new[] { -0.38f, 0.38f })
        {
            foreach (float pz in new[] { -depth / 2f + 0.05f, depth / 2f - 0.05f })
            {
                Box(new Vector3(px, 1.24f, pz), new Vector3(0.06f, 2.48f, 0.06f), _shelf, group);
                Box(new Vector3(px, 0.02f, pz), new Vector3(0.16f, 0.035f, 0.16f), _shelfEdge, group);
            }
        }
        float braceLen = Mathf.Sqrt(2.2f * 2.2f + (depth - 0.2f) * (depth - 0.2f));
        float angle = Mathf.Atan2(2.2f, depth - 0.2f);
        foreach (float px in new[] { -0.39f, 0.39f })
        {
            Box(new Vector3(px, 1.25f, 0), new Vector3(0.03f, 0.03f, braceLen), _shelfEdge, group,
                new Vector3(-angle, 0, 0));
            Box(new Vector3(px, 1.25f, 0), new Vector3(0.03f, 0.03f, braceLen), _shelfEdge, group,
                new Vector3(angle, 0, 0));
        }
        Collide(new Vector3(x, 1.24f, z), new Vector3(0.9f, 2.48f, depth));
    }

    private uint _seed = 7;

    private float Rand()
    {
        _seed = unchecked(_seed * 1664525u + 1013904223u);
        return (_seed & 0xFFFFFFu) / 16777216f;
    }

    private void Carton(float x, float baseY, float z, float w, float h, float d, Material mat)
    {
        var node = new Node3D
        {
            Position = new Vector3(x, baseY + h / 2f, z),
            Rotation = new Vector3(0, (Rand() - 0.5f) * 0.22f, 0),
        };
        Root.AddChild(node);
        Box(Vector3.Zero, new Vector3(w, h, d), mat, node);
        Box(new Vector3(0, h / 2f + 0.005f, 0), new Vector3(w * 0.17f, 0.008f, d + 0.008f), _tape, node);
        float lw = w * (0.24f + Rand() * 0.1f);
        float ld = d * (0.22f + Rand() * 0.08f);
        Box(new Vector3(w * 0.2f, h / 2f + 0.008f, d * 0.14f), new Vector3(lw, 0.006f, ld), _label, node);
        Box(new Vector3(w * 0.2f, h / 2f + 0.012f, d * 0.1f), new Vector3(lw * 0.5f, 0.008f, ld * 0.2f), _darkMetal, node);
    }

    private void Stack(float x, float baseY, float z, int count, float spread = 0.22f)
    {
        float y = baseY;
        Material[] mats = { _cardA, _cardB, _cardC };
        for (int i = 0; i < count; i++)
        {
            float w = 0.46f + Rand() * 0.22f;
            float h = 0.3f + Rand() * 0.14f;
            float d = 0.4f + Rand() * 0.16f;
            Carton(x + (Rand() - 0.5f) * spread, y, z + (Rand() - 0.5f) * spread * 1.3f,
                w, h, d, mats[(int)(Rand() * 3f) % 3]);
            y += h + 0.012f;
        }
    }

    private void BuildShelves()
    {
        AddShelf(-3.15f, -4.25f, 4.7f);
        AddShelf(3.15f, -5.15f, 3.9f);
        foreach (float z in new[] { -6.2f, -5.1f, -4.0f, -2.9f }) Stack(-3.15f, 1.66f, z, 1, 0.06f);
        foreach (float z in new[] { -6.5f, -5.3f, -4.1f }) Stack(3.15f, 1.66f, z, 1, 0.06f);
        foreach (float z in new[] { -6.2f, -4.9f, -3.6f }) Stack(-3.15f, 0.31f, z, 1, 0.06f);
        foreach (float z in new[] { -6.1f, -4.5f }) Stack(-3.15f, 1.0f, z, 1, 0.06f);
        foreach (float z in new[] { -6.4f, -5.1f, -3.8f }) Stack(3.15f, 0.31f, z, 1, 0.06f);
        foreach (float z in new[] { -6.2f, -4.4f }) Stack(3.15f, 1.0f, z, 1, 0.06f);
        foreach (float z in new[] { -6.2f, -3.3f }) Stack(-3.15f, 2.29f, z, 1, 0.06f);
        foreach (float z in new[] { -6.6f, -4.0f }) Stack(3.15f, 2.29f, z, 1, 0.06f);
        Stack(-2.75f, 0, 2.45f, 2, 0.08f);
        Stack(1.05f, 0, 4.55f, 2, 0.08f);
        Stack(-2.9f, 0, -1.35f, 1, 0.05f);
        Collide(new Vector3(-2.75f, 0.4f, 2.45f), new Vector3(0.8f, 0.8f, 0.8f));
        Collide(new Vector3(1.05f, 0.4f, 4.55f), new Vector3(0.8f, 0.8f, 0.8f));

        foreach (var (x, z, rot) in new[] { (1.45f, -7.45f, 0f), (-1.35f, -7.75f, 0.16f) })
        {
            var pallet = new Node3D { Position = new Vector3(x, 0, z), Rotation = new Vector3(0, rot, 0) };
            Root.AddChild(pallet);
            foreach (float px in new[] { -0.45f, 0f, 0.45f })
            {
                Box(new Vector3(px, 0.055f, 0), new Vector3(0.12f, 0.09f, 0.78f), _wood, pallet);
            }
            foreach (float pz in new[] { -0.32f, 0f, 0.32f })
            {
                Box(new Vector3(0, 0.125f, pz), new Vector3(1.05f, 0.035f, 0.12f), _wood, pallet);
            }
            Collide(new Vector3(x, 0.4f, z), new Vector3(1.1f, 0.8f, 0.9f));
        }
        Carton(1.4f, 0.185f, -7.42f, 0.52f, 0.38f, 0.44f, _cardA);
        Carton(1.48f, 0.57f, -7.48f, 0.48f, 0.32f, 0.4f, _cardB);
        Carton(-1.35f, 0.185f, -7.75f, 0.48f, 0.36f, 0.42f, _cardC);
        Carton(-1.4f, 0.55f, -7.72f, 0.42f, 0.3f, 0.38f, _cardA);
        Carton(2.02f, 0, -8.0f, 0.52f, 0.42f, 0.42f, _cardA);
        Carton(2.0f, 0.43f, -8.02f, 0.5f, 0.38f, 0.4f, _cardB);
        Carton(2.05f, 0, -8.45f, 0.46f, 0.36f, 0.38f, _cardC);
    }

    private void BuildOffice()
    {
        float dx = 2.6f, dz = 3.0f;
        Box(new Vector3(dx, 0.84f, dz), new Vector3(1.72f, 0.07f, 0.9f), _desk);
        Box(new Vector3(dx, 0.8f, dz), new Vector3(1.76f, 0.03f, 0.94f), _deskEdge);
        Box(new Vector3(1.87f, 0.4f, dz), new Vector3(0.07f, 0.77f, 0.82f), _desk);
        Box(new Vector3(3.18f, 0.4f, dz), new Vector3(0.5f, 0.75f, 0.84f), _deskEdge);
        for (int i = 0; i < 3; i++)
        {
            float y = 0.19f + i * 0.24f;
            Box(new Vector3(3.18f, y, 3.44f), new Vector3(0.42f, 0.21f, 0.035f), _desk);
            Box(new Vector3(3.18f, y + 0.045f, 3.462f), new Vector3(0.18f, 0.022f, 0.024f), _metal);
        }
        Collide(new Vector3(dx, 0.45f, dz), new Vector3(1.8f, 0.9f, 0.95f));
        // CRT workstation, keyboard, mouse, tower and desk clutter from the pack.
        AddModel("props", "on_crt_monitor", new Vector3(2.45f, 0.875f, 2.93f), Vector3.Zero, 1.35f);
        AddModel("props", "keyboard", new Vector3(2.42f, 0.875f, 3.28f), Vector3.Zero, 0.7f);
        AddModel("props", "computer_mouse", new Vector3(2.95f, 0.879f, 3.25f), Vector3.Zero, 1.15f);
        AddModel("props", "computer_case", new Vector3(2.72f, 0f, 2.95f), Vector3.Zero, 1.25f);
        AddModel("props", "worm_dossier", new Vector3(3.15f, 0.877f, 2.75f), new Vector3(0, 0.18f, 0), 0.84f);
        AddModel("props", "telephone", new Vector3(3.34f, 0.875f, 3.17f), new Vector3(0, -0.22f, 0), 1.15f);
        Box(new Vector3(2.95f, 0.879f, 3.25f), new Vector3(0.34f, 0.008f, 0.25f), Flat("#2d3236", 0.9f));
        Box(new Vector3(3.2f, 0.925f, 2.94f), new Vector3(0.09f, 0.1f, 0.09f), _plastic);
        Box(new Vector3(3.2f, 0.9f, 2.94f), new Vector3(0.07f, 0.02f, 0.07f), _coffee);
        var screenLight = new OmniLight3D
        {
            Position = new Vector3(2.45f, 1.15f, 3.31f),
            LightColor = new Color("#77e5a0"),
            LightEnergy = 0.65f,
            OmniRange = 2.6f,
            OmniAttenuation = 1.9f,
            ShadowEnabled = false,
        };
        Root.AddChild(screenLight);
        // Desk lamp warm pool.
        Box(new Vector3(1.86f, 0.9f, 3.18f), new Vector3(0.18f, 0.03f, 0.18f), _darkMetal);
        Box(new Vector3(1.93f, 1.35f, 3.2f), new Vector3(0.06f, 0.07f, 0.14f), _darkMetal, rot: new Vector3(0, 0, 0.28f));
        var lampLight = new OmniLight3D
        {
            Position = new Vector3(2.0f, 1.3f, 3.22f),
            LightColor = new Color("#ffd08a"),
            LightEnergy = 0.8f,
            OmniRange = 2.6f,
            OmniAttenuation = 2f,
            ShadowEnabled = false,
        };
        Root.AddChild(lampLight);
        // Office chair and waste bin.
        AddModel("props", "office_chair", new Vector3(2.55f, 0f, 3.82f), new Vector3(0, Mathf.Pi, 0), 0.95f);
        AddModel("props", "trash_can", new Vector3(1.65f, 0f, 3.35f), new Vector3(0, 0.4f, 0), 1.05f);
    }

    private void BuildDetails()
    {
        // Hand truck near the service door.
        var truck = new Node3D { Position = new Vector3(3.0f, 0, -8.15f), Rotation = new Vector3(0, -0.18f, 0) };
        Root.AddChild(truck);
        foreach (float px in new[] { -0.18f, 0.18f })
        {
            Box(new Vector3(px, 0.7f, -0.12f), new Vector3(0.044f, 1.26f, 0.044f), _metal, truck);
            Box(new Vector3(px, 0.09f, 0.02f), new Vector3(0.035f, 0.035f, 0.34f), _metal, truck);
        }
        foreach (float py in new[] { 0.35f, 0.75f, 1.12f })
        {
            Box(new Vector3(0, py, -0.12f), new Vector3(0.38f, 0.03f, 0.03f), _darkMetal, truck);
        }
        Box(new Vector3(0, 1.31f, -0.12f), new Vector3(0.48f, 0.035f, 0.04f), _red, truck);
        Box(new Vector3(-0.26f, 0.14f, -0.16f), new Vector3(0.055f, 0.26f, 0.26f), _rubber, truck);
        Box(new Vector3(0.26f, 0.14f, -0.16f), new Vector3(0.055f, 0.26f, 0.26f), _rubber, truck);

        // Pack set dressing: water cooler, printer, filing cabinet,
        // collapsed cardboard and taped-up warning notes by the service door.
        AddModel("props", "water_cooler", new Vector3(3.38f, 0f, 1.85f), new Vector3(0, -Mathf.Pi / 2f, 0));
        AddModel("props", "printer", new Vector3(3.68f, 0.8225f, 0.45f), new Vector3(0, -Mathf.Pi / 2f, 0));
        AddModel("props", "filing_cabinet", new Vector3(3.33f, 0f, -2.7f), new Vector3(0, -Mathf.Pi / 2f, 0));
        AddModel("props", "damaged_cardboard_pile", new Vector3(-2.65f, 0f, -8.12f), new Vector3(0, 0.32f, 0));
        AddModel("props", "warning_sign_1", new Vector3(-2.25f, 1.66f, -8.842f), new Vector3(Mathf.Pi / 2f, 0, 0), 2f);
        AddModel("props", "warning_sign_2", new Vector3(2.25f, 1.58f, -8.842f), new Vector3(Mathf.Pi / 2f, 0, 0), 2f);

        // Palm of the prologue: stockroom door reaches the back of the store.
        Collide(new Vector3(0, 1.5f, 5.05f), new Vector3(8.3f, 3.2f, 0.18f));
    }

    public void Update(double delta, float playerZ)
    {
        _time += (float)delta;
        bool flicker = Mathf.Sin(_time * 19.3f) * Mathf.Sin(_time * 7.1f) > 0.72f;
        for (int i = 0; i < _fixtures.Count; i++)
        {
            var (light, baseEnergy) = _fixtures[i];
            bool flickering = i == _fixtures.Count - 1 && flicker;
            light.LightEnergy = baseEnergy * (flickering ? 0.35f : 1f);
        }
        if (_lastPanel != null)
        {
            float intensity = flicker ? 0.5f : 1.85f;
            _lastPanel.EmissionEnergyMultiplier = intensity;
        }
        if (_exitLight != null) _exitLight.LightEnergy = 0.9f + Mathf.Sin(_time * 2.4f) * 0.08f;
        if (_slit != null) _slit.EmissionEnergyMultiplier = 2.0f + (0.8f + Mathf.Sin(_time * 3.7f) * 0.12f) * 0.35f;
        if (_slitLight != null) _slitLight.LightEnergy = 0.72f + 0.8f * 0.18f;

        float target = playerZ < -7.4f ? 1f : 0f;
        _doorOpen += (target - _doorOpen) * Mathf.Min(1f, (float)delta * 4.2f);
        float swing = _doorOpen * _doorOpen * (3f - 2f * _doorOpen) * 1.42f;
        if (_leftDoor != null) _leftDoor.Rotation = new Vector3(0, swing, 0);
        if (_rightDoor != null) _rightDoor.Rotation = new Vector3(0, -swing, 0);
    }
}
