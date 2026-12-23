using System.Collections.Generic;
using Godot;

namespace Backrooms.World;

/// <summary>
/// Post-import tuning for converted GLB models, matching the web pipeline:
/// clamped roughness and metalness, anisotropic textures, and the procedural
/// surface shader used by the instanced generated furniture in furniture.ts.
/// </summary>
public static class ModelPipeline
{
    private const string FurnitureShaderCode = @"
shader_type spatial;
render_mode cull_disabled;

uniform vec3 base_color : source_color = vec3(0.5);
uniform float base_roughness = 0.7;
uniform float base_metallic = 0.0;
uniform int surface_family = 0;
uniform float screen_glow = 0.0;

varying vec3 furn_pos;

float furn_hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float furn_noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(mix(furn_hash(i), furn_hash(i + vec3(1.0, 0.0, 0.0)), f.x),
            mix(furn_hash(i + vec3(0.0, 1.0, 0.0)), furn_hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
        mix(mix(furn_hash(i + vec3(0.0, 0.0, 1.0)), furn_hash(i + vec3(1.0, 0.0, 1.0)), f.x),
            mix(furn_hash(i + vec3(0.0, 1.0, 1.0)), furn_hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
        f.z);
}

void vertex() {
    furn_pos = VERTEX;
}

void fragment() {
    float rough = clamp(base_roughness, 0.08, 1.0);
    float grain = 0.0;
    if (surface_family == 1) {
        float warp = furn_noise(furn_pos * vec3(3.0, 11.0, 3.0)) - 0.5;
        float lines = sin((furn_pos.x + warp * 0.35 + furn_pos.z * 0.15) * 46.0 + furn_pos.y * 8.0);
        grain = (lines * 0.5 + 0.5) * 0.07 + furn_noise(furn_pos * 24.0) * 0.04;
    } else if (surface_family == 2) {
        float weave = sin(furn_pos.x * 240.0) * sin(furn_pos.y * 240.0 + furn_pos.z * 90.0);
        grain = (weave * 0.5 + 0.5) * 0.05 + furn_noise(furn_pos * 18.0) * 0.045;
    } else if (surface_family == 3) {
        float flute = sin((furn_pos.y + furn_pos.z * 0.35) * 190.0);
        grain = (flute * 0.5 + 0.5) * 0.045 + furn_noise(furn_pos * 20.0) * 0.05;
    } else if (surface_family == 5) {
        float scan = sin(furn_pos.y * 420.0) * 0.5 + 0.5;
        grain = scan * 0.1;
    }
    ALBEDO = base_color * COLOR.rgb * (1.0 - grain * smoothstep(0.2, 0.75, rough));
    ROUGHNESS = clamp(rough * (1.0 + (furn_noise(furn_pos * 9.0 + 7.0) - 0.5) * 0.2), 0.0, 1.0);
    METALLIC = clamp(base_metallic, 0.0, 0.85);
    float scanline = 0.84 + 0.16 * (sin(furn_pos.y * 380.0) * 0.5 + 0.5);
    EMISSION = vec3(0.11, 0.27, 0.18) * screen_glow * scanline;
}
";

    private static Shader _furnitureShader;

    private static Shader FurnitureShader => _furnitureShader ??= new Shader { Code = FurnitureShaderCode };

    /// <summary>Clamp PBR parameters and tune texture filtering like tuneMaterial in materials.ts.</summary>
    public static void Tune(Node root)
    {
        if (root == null) return;
        var tuned = new Dictionary<Material, Material>();
        Traverse(root, mesh =>
        {
            var source = mesh.Mesh;
            if (source == null) return;
            for (int i = 0; i < source.GetSurfaceCount(); i++)
            {
                var material = mesh.GetActiveMaterial(i) ?? source.SurfaceGetMaterial(i);
                if (material == null) continue;
                if (!tuned.TryGetValue(material, out var replacement))
                {
                    replacement = TuneMaterial(material);
                    tuned[material] = replacement;
                }
                if (replacement != null) mesh.SetSurfaceOverrideMaterial(i, replacement);
            }
        });
    }

    private static Material TuneMaterial(Material material)
    {
        if (material is not BaseMaterial3D baseMat) return material;
        var copy = (BaseMaterial3D)baseMat.Duplicate();
        copy.Roughness = Mathf.Clamp(copy.Roughness, 0.08f, 1f);
        copy.Metallic = Mathf.Clamp(copy.Metallic, 0f, 0.85f);
        copy.TextureFilter = BaseMaterial3D.TextureFilterEnum.LinearWithMipmapsAnisotropic;
        return copy;
    }

    /// <summary>Replace furniture GLB materials with the procedural surface shader.</summary>
    public static void ApplyFurnitureShader(Node root)
    {
        if (root == null) return;
        var cache = new Dictionary<string, ShaderMaterial>();
        Traverse(root, mesh =>
        {
            var source = mesh.Mesh;
            if (source == null) return;
            for (int i = 0; i < source.GetSurfaceCount(); i++)
            {
                var material = mesh.GetActiveMaterial(i) ?? source.SurfaceGetMaterial(i);
                string name = material?.ResourceName ?? $"surface_{i}";
                if (!cache.TryGetValue(name, out var shaderMat))
                {
                    shaderMat = BuildFurnitureMaterial(name, material);
                    cache[name] = shaderMat;
                }
                mesh.SetSurfaceOverrideMaterial(i, shaderMat);
            }
        });
    }

    private static ShaderMaterial BuildFurnitureMaterial(string name, Material source)
    {
        int family = SurfaceFamily(name);
        var material = new ShaderMaterial { Shader = FurnitureShader };
        Color color = Colors.White;
        float roughness = 0.75f;
        float metallic = 0.02f;
        if (source is BaseMaterial3D baseMat)
        {
            color = baseMat.AlbedoColor;
            roughness = baseMat.Roughness;
            metallic = baseMat.Metallic;
        }
        material.SetShaderParameter("base_color", color);
        material.SetShaderParameter("base_roughness", roughness);
        material.SetShaderParameter("base_metallic", metallic);
        material.SetShaderParameter("surface_family", family);
        material.SetShaderParameter("screen_glow", family == 5 ? 1f : 0f);
        return material;
    }

    private static int SurfaceFamily(string name)
    {
        string lower = name.ToLowerInvariant();
        if (lower.Contains("wood") || lower.Contains("leather")) return 1;
        if (lower.Contains("fabric") || lower.Contains("velvet")) return 2;
        if (lower.Contains("cardboard") || lower.Contains("tape") || lower.Contains("paper")) return 3;
        if (lower.Contains("metal") || lower.Contains("brass")) return 4;
        if (lower.Contains("screen")) return 5;
        return 0;
    }

    private static void Traverse(Node node, System.Action<MeshInstance3D> visit)
    {
        if (node is MeshInstance3D mesh) visit(mesh);
        foreach (var child in node.GetChildren()) Traverse(child, visit);
    }
}
