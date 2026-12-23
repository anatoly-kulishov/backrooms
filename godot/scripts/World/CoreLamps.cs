using System.Collections.Generic;
using Godot;

namespace Backrooms.World;

/// <summary>Core room fluorescent fixtures and practical lights (src/level0/scene.ts coreLampOffsets).</summary>
public static class CoreLamps
{
    public readonly record struct Lamp(float X, float Z, string State);

    public static (float Ox, float Oz, string State)[] Offsets(int ix, int iz)
    {
        bool dimCell = (ix == 0 && iz == 2) || ix >= 4;
        if (dimCell)
        {
            return new[]
            {
                (-1.05f, -0.85f, "dim"),
                (1.05f, -0.85f, "dead"),
                (-1.05f, 0.85f, "dead"),
                (1.05f, 0.85f, "dead"),
            };
        }
        return new[]
        {
            (-1.05f, -0.85f, "lit"),
            (1.05f, -0.85f, "lit"),
            (-1.05f, 0.85f, "lit"),
            (1.05f, 0.85f, (ix + iz) % 2 == 0 ? "lit" : "dim"),
        };
    }

    public sealed class Controller
    {
        public Node3D Root;
        private readonly Dictionary<string, OmniLight3D> _lights = new();
        private readonly Dictionary<string, float> _base = new();

        public void Register(int ix, int iz, OmniLight3D light)
        {
            var key = $"{ix},{iz}";
            _lights[key] = light;
            _base[key] = light.LightEnergy;
        }

        public void SetCircuit(int ix, int iz, bool on)
        {
            var key = $"{ix},{iz}";
            if (!_lights.TryGetValue(key, out var light)) return;
            light.Visible = on;
            light.LightEnergy = on ? _base[key] : 0f;
        }
    }

    public static Node3D Build(Node parent, out Controller controller)
    {
        controller = new Controller();
        var root = new Node3D { Name = "CoreLamps" };
        controller.Root = root;
        parent.AddChild(root);

        var litMat = TubeMaterial(new Color("#fff5dc"), new Color("#fff0c4"), 1.32f);
        var dimMat = TubeMaterial(new Color("#dfd3b4"), new Color("#c5a367"), 0.42f);
        var deadMat = TubeMaterial(new Color("#7b786c"), new Color("#1b1812"), 0.07f);

        var cells = new List<(int, int)>(Level0.Cells);
        cells.AddRange(Level0.WingCells);
        cells.AddRange(Level0.ExtraCells);
        foreach (var (ix, iz) in cells)
        {
            float cx = ix * Level0.Cell, cz = iz * Level0.Cell;
            var offsets = Offsets(ix, iz);
            (float Ox, float Oz, string State)? anchor = null;
            foreach (var o in offsets)
            {
                if (o.State == "lit")
                {
                    anchor ??= o;
                }
                else if (o.State == "dim" && anchor == null)
                {
                    anchor = o;
                }
                AddFixture(root, cx + o.Ox, Level0.Ceiling - 0.05f, cz + o.Oz, o.State,
                    o.State == "lit" ? litMat : o.State == "dim" ? dimMat : deadMat);
            }
            if (anchor == null) continue;
            var a = anchor.Value;
            bool dim = a.State == "dim";
            var light = new OmniLight3D
            {
                Name = $"Light_{ix}_{iz}",
                Position = new Vector3(cx + a.Ox, Level0.Ceiling - 0.35f, cz + a.Oz),
                LightColor = new Color("#fff0c4"),
                LightEnergy = dim ? 0.6f : 1.8f,
                OmniRange = 9.0f,
                OmniAttenuation = 1.6f,
                ShadowEnabled = false,
            };
            root.AddChild(light);
            controller.Register(ix, iz, light);
        }
        return root;
    }

    private static StandardMaterial3D TubeMaterial(Color albedo, Color emission, float energy) =>
        new()
        {
            AlbedoColor = albedo,
            Roughness = 0.35f,
            Metallic = 0f,
            EmissionEnabled = true,
            Emission = emission,
            EmissionEnergyMultiplier = energy,
        };

    private static void AddFixture(Node parent, float x, float y, float z, string state, Material tubeMat)
    {
        // Troffer frame: translucent pan plus two emissive tubes.
        var frameMat = new StandardMaterial3D
        {
            AlbedoColor = new Color("#bdb59b"),
            Roughness = 0.72f,
            Metallic = 0.16f,
        };
        var frame = new MeshInstance3D
        {
            Mesh = new BoxMesh { Size = new Vector3(1.24f, 0.04f, 0.56f) },
            MaterialOverride = frameMat,
            Position = new Vector3(x, y, z),
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
        };
        parent.AddChild(frame);
        foreach (float dz in new[] { -0.115f, 0.115f })
        {
            var tube = new MeshInstance3D
            {
                Mesh = new BoxMesh { Size = new Vector3(1.02f, 0.03f, 0.05f) },
                MaterialOverride = tubeMat,
                Position = new Vector3(x, y - 0.035f, z + dz),
                CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
            };
            parent.AddChild(tube);
        }
    }
}
