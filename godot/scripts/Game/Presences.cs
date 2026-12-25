using System;
using System.Collections.Generic;
using Backrooms.Player;
using Backrooms.World;
using Godot;

namespace Backrooms.Game;

/// <summary>
/// Ambient inhabitants of the halls: facelings and smilers vanish when approached
/// or stared at, a hound follows loud steps, and a skin-stealer mimics a voice
/// from the dark then vanishes when approached.
/// Port of src/level0/game/presences.ts, presence-ai.ts, presence-runtime.ts.
/// </summary>
public sealed class Presences
{
    private enum Kind { Faceling, Smiler, Hound, SkinStealer }

    private sealed class Presence
    {
        public Kind Kind;
        public Node3D Root;
        public Vector3 Home;
        public bool Hidden;
        public double Cooldown;
        public double MimicCooldown;
        public double Retreat;
        public double Bob;
        public List<Vector3> Path;
        public int PathIndex;
        public float Repath;
        public Vector3 PathTarget;
    }

    private readonly BeingNav _nav;
    private readonly CapsuleShape3D _houndProbe = new() { Radius = 0.32f, Height = 1.15f };
    private static readonly float[] ProbeAngles =
    {
        0f, 0.35f, -0.35f, 0.7f, -0.7f, 1.05f, -1.05f, 1.4f, -1.4f, 1.85f, -1.85f, 2.4f, -2.4f,
    };
    private readonly List<Presence> _items = new();
    public event Action<Vector3> OnLunge;

    public Presences(BeingNav nav = null)
    {
        _nav = nav;
    }
    private readonly HashSet<(int, int)> _cells = new();
    private readonly Dictionary<(int, int), Presence> _cellItems = new();

    public void Build(Node parent)
    {
        var root = new Node3D { Name = "Presences" };
        parent.AddChild(root);

        Add(root, Kind.Faceling, new Vector3(25.6f, 0, 1.5f));
        Add(root, Kind.Smiler, new Vector3(22.8f, 0, 12.2f));
        Add(root, Kind.Hound, new Vector3(5.0f, 0, -7.0f));
        Add(root, Kind.SkinStealer, new Vector3(20.3f, 0, -1.7f));
    }

    private static StandardMaterial3D Mat(string color, float roughness = 0.9f, bool emissive = false) =>
        new()
        {
            AlbedoColor = new Color(color),
            Roughness = roughness,
            EmissionEnabled = emissive,
            Emission = new Color(color),
            EmissionEnergyMultiplier = emissive ? 1.4f : 0f,
        };

    private Node _parent;

    public void SyncCells(IEnumerable<(int, int)> cells, Node parent = null)
    {
        if (parent != null) _parent = parent;
        if (_parent == null) return;
        var next = new HashSet<(int, int)>(cells);
        var remove = new List<(int, int)>();
        foreach (var cell in _cells)
        {
            if (!next.Contains(cell)) remove.Add(cell);
        }
        foreach (var cell in remove)
        {
            _cells.Remove(cell);
            if (_cellItems.Remove(cell, out var item))
            {
                item.Root.QueueFree();
                _items.Remove(item);
            }
        }
        foreach (var cell in next)
        {
            if (_cells.Contains(cell) || GeneratedWorld.IsAuthored(cell.Item1, cell.Item2)
                || GeneratedWorld.LowDuct(cell.Item1, cell.Item2)) continue;
            _cells.Add(cell);
            double roll = GeneratedWorld.EdgeHash(cell.Item1, cell.Item2, cell.Item1, cell.Item2, 213);
            if (roll > 0.10) continue;
            Kind kind = roll < 0.035 ? Kind.Smiler
                : roll < 0.06 ? Kind.Faceling
                : roll < 0.08 ? Kind.Hound
                : Kind.SkinStealer;
            int corner = (int)(GeneratedWorld.EdgeHash(cell.Item1, cell.Item2, cell.Item1, cell.Item2, 217) * 4) & 3;
            float sx = (corner & 1) == 0 ? -1f : 1f;
            float sz = (corner & 2) == 0 ? -1f : 1f;
            float near = kind == Kind.Faceling || kind == Kind.Hound ? 1.72f : 2.0f;
            var pos = new Vector3(cell.Item1 * Level0.Cell + sx * near, 0,
                cell.Item2 * Level0.Cell + sz * near);
            var item = Add(_parent, kind, pos);
            _cellItems[cell] = item;
        }
    }

    private Presence Add(Node parent, Kind kind, Vector3 position)
    {
        var root = new Node3D { Name = kind.ToString(), Position = position };
        parent.AddChild(root);
        switch (kind)
        {
            case Kind.Faceling:
                BuildHumanoid(root, Mat("#c9c4b4", 0.95f), false);
                break;
            case Kind.Smiler:
                BuildHumanoid(root, Mat("#161512", 0.7f), true);
                break;
            case Kind.SkinStealer:
                BuildHumanoid(root, Mat("#282620", 0.85f), false, paleFace: true);
                break;
            case Kind.Hound:
                BuildHound(root);
                break;
        }
        var item = new Presence { Kind = kind, Root = root, Home = position };
        _items.Add(item);
        return item;
    }

    private static void BuildHumanoid(Node root, Material body, bool glowingFace, bool paleFace = false)
    {
        void Part(Mesh mesh, Material mat, Vector3 pos)
        {
            root.AddChild(new MeshInstance3D { Mesh = mesh, MaterialOverride = mat, Position = pos });
        }
        Part(new CapsuleMesh { Radius = 0.19f, Height = 1.35f, RadialSegments = 10, Rings = 4 }, body,
            new Vector3(0, 0.85f, 0));
        Part(new SphereMesh { Radius = 0.13f, Height = 0.28f, RadialSegments = 10, Rings = 6 }, body,
            new Vector3(0, 1.64f, 0.02f));
        for (int side = -1; side <= 1; side += 2)
        {
            root.AddChild(new MeshInstance3D
            {
                Mesh = new CylinderMesh { TopRadius = 0.045f, BottomRadius = 0.045f, Height = 1.05f, RadialSegments = 6 },
                MaterialOverride = body,
                Position = new Vector3(side * 0.23f, 0.95f, 0),
            });
        }
        if (paleFace)
        {
            Part(new SphereMesh { Radius = 0.105f, Height = 0.22f, RadialSegments = 10, Rings = 6 },
                Mat("#d8d3c3", 0.8f), new Vector3(0, 1.65f, 0.1f));
        }
        if (glowingFace)
        {
            var glow = Mat("#f4f1df", 0.4f, true);
            for (int side = -1; side <= 1; side += 2)
            {
                Part(new SphereMesh { Radius = 0.026f, Height = 0.052f, RadialSegments = 8, Rings = 4 }, glow,
                    new Vector3(side * 0.045f, 1.68f, 0.12f));
            }
            root.AddChild(new MeshInstance3D
            {
                Mesh = new BoxMesh { Size = new Vector3(0.12f, 0.018f, 0.02f) },
                MaterialOverride = glow,
                Position = new Vector3(0, 1.58f, 0.12f),
            });
        }
    }

    public static void BuildHound(Node root)
    {
        var hide = Mat("#1c1814", 0.92f);
        hide.Metallic = 0.02f;
        var hideWarm = Mat("#2b211a", 0.9f);
        var bone = Mat("#4c4435", 0.88f);
        var wound = Mat("#4a1d1b", 0.74f);
        var ember = new StandardMaterial3D
        {
            AlbedoColor = new Color("#ff6a3d"),
            ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded,
        };

        void Add(Mesh mesh, Material mat, Vector3 at, Vector3? rot = null, Vector3? scale = null, Basis? basisOverride = null)
        {
            var instance = new MeshInstance3D
            {
                Mesh = mesh,
                MaterialOverride = mat,
                Position = at,
            };
            if (basisOverride.HasValue)
            {
                instance.Basis = basisOverride.Value;
            }
            else if (rot.HasValue || scale.HasValue)
            {
                var basis = rot.HasValue
                    ? Basis.FromEuler(rot.Value, EulerOrder.Xyz)
                    : Basis.Identity;
                if (scale.HasValue) basis = basis.Scaled(scale.Value);
                instance.Basis = basis;
            }
            root.AddChild(instance);
        }

        void Sphere(Material mat, Vector3 size, Vector3 at, Vector3? rot = null, int segments = 12, int rings = 8)
        {
            Add(new SphereMesh
            {
                Radius = 0.5f,
                Height = 1f,
                RadialSegments = segments,
                Rings = rings,
            }, mat, at, rot, size);
        }

        void Cone(Material mat, float radius, float height, Vector3 at, Vector3? rot = null, int radial = 8)
        {
            Add(new CylinderMesh
            {
                TopRadius = 0f,
                BottomRadius = radius,
                Height = height,
                RadialSegments = radial,
                Rings = 1,
            }, mat, at, rot);
        }

        void Segment(Material mat, Vector3 a, Vector3 b, float radius, int radial = 8)
        {
            var delta = b - a;
            float length = delta.Length();
            var mesh = new CapsuleMesh
            {
                Radius = radius,
                Height = Mathf.Max(length, radius * 2f),
                RadialSegments = radial,
                Rings = 3,
            };
            var mid = (a + b) * 0.5f;
            if (length > 0.00001f)
            {
                var basis = new Basis(new Quaternion(Vector3.Up, delta / length));
                Add(mesh, mat, mid, null, null, basis);
            }
            else
            {
                Add(mesh, mat, mid);
            }
        }

        // Body, chest and haunches from presence-models.ts buildHound.
        Sphere(hide, new Vector3(0.4f, 0.4f, 0.72f), new Vector3(0, 0.8f, 0), null, 14, 10);
        Sphere(hide, new Vector3(0.38f, 0.44f, 0.44f), new Vector3(0, 0.84f, 0.26f), null, 14, 10);
        Sphere(hide, new Vector3(0.35f, 0.36f, 0.42f), new Vector3(0, 0.78f, -0.3f), null, 12, 8);
        Sphere(hideWarm, new Vector3(0.32f, 0.28f, 0.42f), new Vector3(0, 0.71f, 0), null, 10, 6);
        Sphere(wound, new Vector3(0.04f, 0.2f, 0.32f), new Vector3(0.199f, 0.83f, 0.12f), new Vector3(0, 0, 0.04f), 8, 6);
        Sphere(wound, new Vector3(0.04f, 0.17f, 0.26f), new Vector3(-0.195f, 0.8f, 0.08f), new Vector3(0, 0, -0.04f), 8, 6);

        // Ridge of exposed bone and the rib cage.
        for (int i = -3; i <= 3; i++)
        {
            float z = i * 0.12f;
            float y = 1.0f + 0.03f * Mathf.Cos(i * 0.7f);
            Cone(bone, 0.026f, 0.11f + (i % 2 == 0 ? 0.025f : 0f), new Vector3(0, y, z), new Vector3(-0.38f, 0, 0), 6);
            for (int s = -1; s <= 1; s += 2)
            {
                Segment(bone,
                    new Vector3(s * 0.165f, 0.97f - Mathf.Abs(i) * 0.015f, z),
                    new Vector3(s * 0.212f, 0.69f, z + 0.012f), 0.012f, 5);
            }
        }

        for (int side = -1; side <= 1; side += 2)
        {
            var shoulder = new Vector3(side * 0.17f, 0.82f, 0.3f);
            var elbow = new Vector3(side * 0.2f, 0.48f, 0.34f);
            var wrist = new Vector3(side * 0.19f, 0.16f, 0.4f);
            Segment(hide, shoulder, elbow, 0.06f, 8);
            Sphere(hide, new Vector3(0.13f, 0.13f, 0.13f), elbow, null, 10, 6);
            Segment(hide, elbow, wrist, 0.042f, 8);
            Sphere(hide, new Vector3(0.09f, 0.09f, 0.09f), wrist, null, 8, 6);
            Segment(hide, wrist, new Vector3(side * 0.19f, 0.1f, 0.445f), 0.036f, 8);
            Sphere(hide, new Vector3(0.14f, 0.08f, 0.2f), new Vector3(side * 0.19f, 0.05f, 0.48f), null, 10, 6);
            for (int toe = -1; toe <= 1; toe++)
            {
                float tx = side * 0.19f + toe * 0.035f;
                Segment(hide,
                    new Vector3(tx * 0.92f + side * 0.015f, 0.048f, 0.54f),
                    new Vector3(tx, 0.032f, 0.6f), 0.02f, 6);
                Cone(bone, 0.014f, 0.06f, new Vector3(tx, 0.03f, 0.625f), new Vector3(Mathf.Pi / 2f, 0, 0), 6);
            }

            var hip = new Vector3(side * 0.16f, 0.78f, -0.3f);
            var knee = new Vector3(side * 0.19f, 0.5f, -0.2f);
            var hock = new Vector3(side * 0.18f, 0.22f, -0.38f);
            Segment(hide, hip, knee, 0.07f, 8);
            Sphere(hide, new Vector3(0.14f, 0.14f, 0.14f), knee, null, 10, 6);
            Segment(hide, knee, hock, 0.045f, 8);
            Sphere(hide, new Vector3(0.095f, 0.095f, 0.095f), hock, null, 8, 6);
            Segment(hide, hock, new Vector3(side * 0.18f, 0.1f, -0.32f), 0.034f, 8);
            Sphere(hide, new Vector3(0.13f, 0.075f, 0.19f), new Vector3(side * 0.18f, 0.048f, -0.29f), null, 10, 6);
            for (int toe = -1; toe <= 1; toe++)
            {
                float tx = side * 0.18f + toe * 0.033f;
                Segment(hide,
                    new Vector3(tx * 0.95f + side * 0.01f, 0.045f, -0.23f),
                    new Vector3(tx, 0.03f, -0.18f), 0.018f, 6);
                Cone(bone, 0.013f, 0.052f, new Vector3(tx, 0.028f, -0.155f), new Vector3(Mathf.Pi / 2f, 0, 0), 6);
            }
        }

        // Neck, skull, jaw, teeth, ears and burning eyes.
        Segment(hide, new Vector3(0, 0.88f, 0.4f), new Vector3(0, 1.02f, 0.62f), 0.12f, 10);
        Sphere(hide, new Vector3(0.3f, 0.27f, 0.34f), new Vector3(0, 1.04f, 0.66f), null, 14, 10);
        Sphere(hide, new Vector3(0.19f, 0.16f, 0.3f), new Vector3(0, 0.99f, 0.83f), null, 12, 8);
        Sphere(hideWarm, new Vector3(0.15f, 0.075f, 0.24f), new Vector3(0, 0.9f, 0.82f), null, 10, 6);
        Sphere(bone, new Vector3(0.075f, 0.06f, 0.075f), new Vector3(0, 0.975f, 1f), null, 8, 6);
        for (int side = -1; side <= 1; side += 2)
        {
            for (int tooth = 0; tooth < 3; tooth++)
            {
                Cone(bone, 0.014f, 0.07f, new Vector3(side * 0.045f, 0.925f, 0.88f + tooth * 0.045f), new Vector3(Mathf.Pi, 0, 0), 6);
            }
            Cone(hide, 0.06f, 0.18f, new Vector3(side * 0.105f, 1.17f, 0.57f), new Vector3(-0.22f, 0, side * -0.18f), 6);
            Sphere(ember, new Vector3(0.072f, 0.052f, 0.045f), new Vector3(side * 0.086f, 1.055f, 0.765f), null, 10, 6);
        }

        // Tail.
        Segment(hide, new Vector3(0, 0.84f, -0.48f), new Vector3(0, 0.68f, -0.72f), 0.05f, 8);
        Segment(hide, new Vector3(0, 0.68f, -0.72f), new Vector3(0, 0.46f, -0.8f), 0.036f, 8);
        Segment(hide, new Vector3(0, 0.46f, -0.8f), new Vector3(0, 0.27f, -0.76f), 0.024f, 8);
    }

    private static float LookDot(PlayerController player, Vector3 point)
    {
        var eye = player.EyePosition;
        var delta = point - eye;
        float dist = delta.Length();
        if (dist < 0.01f) return 1f;
        return delta.Dot(player.LookDirection) / dist;
    }

    public void Update(double delta, PlayerController player, Action<string> emit)
    {
        float dt = (float)delta;
        var feet = player.GlobalPosition;

        foreach (var item in _items)
        {
            var pos = item.Root.Position;
            float dx = pos.X - feet.X, dz = pos.Z - feet.Z;
            float dist = Mathf.Sqrt(dx * dx + dz * dz);

            switch (item.Kind)
            {
                case Kind.Faceling:
                case Kind.Smiler:
                    if (!item.Hidden)
                    {
                        float dot = LookDot(player, new Vector3(pos.X, 1.5f, pos.Z));
                        if (dist < 3.5f || (dist < 10f && dot > 0.8f))
                        {
                            item.Hidden = true;
                            item.Cooldown = 25;
                            item.Root.Visible = false;
                            emit(item.Kind == Kind.Faceling ? Loc.T("The pale figure is gone.", "Бледная фигура исчезает.") : Loc.T("The grin vanishes.", "Улыбка исчезает."));
                        }
                    }
                    else
                    {
                        item.Cooldown -= delta;
                        if (item.Cooldown <= 0 && dist > 11f)
                        {
                            item.Hidden = false;
                            item.Root.Visible = true;
                        }
                    }
                    break;
                case Kind.Hound:
                    UpdateHound(item, player, feet, dist, dt, emit);
                    break;
                case Kind.SkinStealer:
                    if (!item.Hidden)
                    {
                        item.MimicCooldown -= delta;
                        if (dist < 3.5f)
                        {
                            item.Hidden = true;
                            item.Cooldown = 20;
                            item.Root.Visible = false;
                            OnLunge?.Invoke(new Vector3(pos.X, 0, pos.Z));
                            emit(Loc.T("The voice stops.", "Голос стихает."));
                        }
                        else if (dist < 11f && item.MimicCooldown <= 0)
                        {
                            item.MimicCooldown = 12;
                            emit(Loc.T("It repeats your voice from the dark.", "Оно повторяет ваш голос из темноты."));
                        }
                    }
                    else
                    {
                        item.Cooldown -= delta;
                        if (item.Cooldown <= 0 && dist > 11f)
                        {
                            item.Hidden = false;
                            item.Root.Visible = true;
                        }
                    }
                    break;
            }
        }
    }

    private bool MoveAlong(Presence item, Vector3 target, float speed, float dt)
    {
        item.Repath -= dt;
        if (item.Path == null || item.Repath <= 0f || item.PathTarget.DistanceSquaredTo(target) > 2.25f)
        {
            item.PathTarget = target;
            item.Repath = 0.55f;
            item.Path = _nav != null
                ? new List<Vector3>(_nav.FindPath(item.Root.Position, target, false))
                : new List<Vector3> { target };
            item.PathIndex = 0;
        }
        if (item.Path == null || item.PathIndex >= item.Path.Count)
        {
            item.Path = null;
            return false;
        }
        var next = item.Path[item.PathIndex];
        next.Y = 0;
        var pos = item.Root.Position;
        pos.Y = 0;
        var delta = next - pos;
        delta.Y = 0;
        float dist = delta.Length();
        if (dist < 0.35f)
        {
            item.PathIndex++;
            return true;
        }
        var dir = delta / dist;
        float step = Mathf.Min(dist, speed * dt);
        foreach (float angle in ProbeAngles)
        {
            var tryDir = angle == 0f ? dir : dir.Rotated(Vector3.Up, angle);
            var tryPos = pos + tryDir * step;
            tryPos.Y = 0;
            if (!MoveProbe.CanOccupy(item.Root, _houndProbe, new Vector3(tryPos.X, 0.6f, tryPos.Z))) continue;
            item.Root.Position = tryPos;
            item.Root.Rotation = new Vector3(0, Mathf.Atan2(tryDir.X, tryDir.Z), 0);
            item.Bob += dt * 9;
            return true;
        }
        return false;
    }

    private void UpdateHound(Presence item, PlayerController player, Vector3 feet,
        float dist, float dt, Action<string> emit)
    {
        item.Cooldown -= dt;
        item.Retreat -= dt;
        var pos = item.Root.Position;
        pos.Y = 0;

        if (item.Retreat > 0)
        {
            // Retreat to the home corner after a lunge.
            var back = item.Home - pos;
            back.Y = 0;
            if (back.Length() > 0.2f) MoveAlong(item, item.Home, 2.4f, dt);
            return;
        }

        bool loud = player.HorizontalSpeed > 0.5f && !player.Crouched
            && (player.Sprinting || dist < 8f);
        if (loud && dist < 12f)
        {
            MoveAlong(item, feet, 3.2f, dt);
            if (dist < 1.15f && item.Cooldown <= 0)
            {
                item.Cooldown = 7;
                item.Retreat = 4;
                OnLunge?.Invoke(new Vector3(pos.X, 0, pos.Z));
                emit(Loc.T("The hound lunges. You stumble back.", "Гончая делает выпад. Вы отшатываетесь."));
            }
        }
        else if (dist > 5f)
        {
            var home = item.Home - pos;
            home.Y = 0;
            if (home.Length() > 0.3f) MoveAlong(item, item.Home, 1.1f, dt);
        }
        else
        {
            item.Path = null;
        }
    }
}
