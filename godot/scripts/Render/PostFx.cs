using Godot;

namespace Backrooms.Render;

/// <summary>
/// Fullscreen film pass: subtle chromatic aberration, vignette, grain and short
/// glitch pulses that grow while the Being is near or chasing.
/// Port of the film shader in src/engine/render/post.ts.
/// </summary>
public partial class PostFx : CanvasLayer
{
    private const string ShaderCode = @"
shader_type canvas_item;

uniform sampler2D screen_tex : hint_screen_texture, repeat_disable, filter_linear_mipmap;
uniform float aberration = 0.0016;
uniform float vignette = 0.34;
uniform float grain = 0.045;
uniform float pulse = 0.0;

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void fragment() {
    vec2 centered = SCREEN_UV - 0.5;
    float edge = dot(centered, centered);
    float ab = aberration + pulse * 0.016;
    vec2 shift = centered * ab * (0.4 + edge * 3.0);
    vec4 base = texture(screen_tex, SCREEN_UV);
    float red = texture(screen_tex, SCREEN_UV + shift).r;
    float blue = texture(screen_tex, SCREEN_UV - shift).b;
    vec3 color = vec3(red, base.g, blue);
    float wobble = pulse * sin(SCREEN_UV.y * 240.0 + TIME * 90.0) * 0.0018;
    color = mix(color, texture(screen_tex, SCREEN_UV + vec2(wobble, 0.0)).rgb, pulse);
    color *= 1.0 - vignette * smoothstep(0.12, 0.62, edge);
    vec2 cell = floor(SCREEN_UV * vec2(1280.0, 720.0));
    float n = hash(cell + floor(TIME * 24.0));
    color += (n - 0.5) * grain;
    COLOR = vec4(color, 1.0);
}
";

    private ShaderMaterial _material;
    private float _pulse;
    private float _nextPulse = 8f;
    private uint _rng = 0x9e3779b9u;
    private float _tension;
    public bool ReducedFlashes { get; set; }

    public override void _Ready()
    {
        Layer = 0;
        var rect = new ColorRect
        {
            Color = new Color(1, 1, 1, 1),
            MouseFilter = Control.MouseFilterEnum.Ignore,
        };
        rect.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        _material = new ShaderMaterial { Shader = new Shader { Code = ShaderCode } };
        rect.Material = _material;
        AddChild(rect);
    }

    private float NextFloat()
    {
        _rng = unchecked(_rng * 1664525u + 1013904223u);
        return (_rng & 0xFFFFFF) / 16777216f;
    }

    public void Update(double delta, float tension)
    {
        float dt = (float)delta;
        _tension = Mathf.Clamp(tension, 0f, 1f);
        _pulse = Mathf.Max(0f, _pulse - dt * 3.2f);
        _nextPulse -= dt * (0.45f + _tension * 1.6f);
        if (_nextPulse <= 0f)
        {
            _pulse = Mathf.Min(1f, 0.35f + NextFloat() * 0.55f + _tension * 0.35f);
            _nextPulse = 6f + NextFloat() * 14f;
        }
        if (_material == null) return;
        float pulse = ReducedFlashes ? Mathf.Min(_pulse, 0.18f) : _pulse;
        _material.SetShaderParameter("aberration", 0.0016f + _tension * 0.0012f);
        _material.SetShaderParameter("vignette", 0.34f + _tension * 0.08f);
        _material.SetShaderParameter("grain", 0.045f + _tension * 0.02f);
        _material.SetShaderParameter("pulse", pulse);
    }
}
