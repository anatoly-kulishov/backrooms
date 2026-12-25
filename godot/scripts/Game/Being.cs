using System;
using System.Collections.Generic;
using Backrooms.Player;
using Backrooms.World;
using Godot;

namespace Backrooms.Game;

/// <summary>
/// The Being: hunts by sight and sound, investigates noise and powered devices,
/// listens when it loses sight, then searches nearby rooms.
/// Habits and thresholds ported from src/level0/game/being-habits.ts and wing.ts.
/// </summary>
public sealed class Being
{
    public enum State { Roam, Investigate, Listen, Search, Chase }

    private const float VisionRange = 16f;
    private const float VisionDot = 0.2f;
    private const float NearSense = 4f;
    private const float AlertDelay = 0.22f;
    private const float LoseSight = 1.8f;
    private const float ListenTime = 1.6f;
    private const float SearchTime = 24f;
    private const int SearchCells = 8;
    private const float WalkSpeed = 1.25f;
    private const float SearchSpeed = 2.75f;
    private const float ChaseSpeed = 4.35f;
    private const float CatchRadius = 0.95f;
    private const float Height = 2.46f;

    private readonly BeingNav _nav;
    private readonly Node3D _root;
    private readonly List<Node3D> _limbs = new();
    private IReadOnlyList<Vector3> _path = [];
    private int _pathIndex;
    private Vector3 _target;
    private State _state = State.Roam;
    private float _stateTime;
    private float _alert;
    private float _lose;
    private float _repath;
    private float _lureTimer;
    private float _noiseTimer;
    private bool _sealedPassage;
    private float _time;
    private bool _caught;
    private uint _rng = 0x51f15e;
    private Vector3 _lastKnown;
    private readonly Queue<Vector3> _searchQueue = new();
    private readonly CapsuleShape3D _probeShape = new() { Radius = 0.55f, Height = 2.15f };
    private static readonly float[] ProbeAngles =
    {
        0f, 0.35f, -0.35f, 0.7f, -0.7f, 1.05f, -1.05f, 1.4f, -1.4f, 1.85f, -1.85f, 2.4f, -2.4f,
    };
    private float _stuck;
    private float _yaw;

    public event Action OnCaught;
    public event Action OnChaseStart;
    public State CurrentState => _state;
    public bool Caught => _caught;
    /// <summary>True on the frame a close player broke a post-chase rest window.</summary>
    public bool RestBroken { get; private set; }
    public Vector3 Position => _root.Position;
    public Node3D Root => _root;

    public Being(BeingNav nav, Node parent, Vector3 start)
    {
        _nav = nav;
        _root = new Node3D { Name = "Being", Position = start };
        parent.AddChild(_root);
        BuildModel();
        ComputePath(_nav.NearestCenter(start));
    }

    private float NextFloat()
    {
        _rng = unchecked(_rng * 1664525u + 1013904223u);
        return (_rng & 0xFFFFFF) / 16777216f;
    }

    private bool TryBuildCreatureModel(Material dark)
    {
        const string path = "res://assets/artwork/level0/models/bacteria_lifeform.glb";
        if (!ResourceLoader.Exists(path)) return false;
        var scene = GD.Load<PackedScene>(path);
        if (scene == null) return false;
        var model = scene.Instantiate<Node3D>();
        var box = ComputeAabb(model, Transform3D.Identity);
        if (box == null || box.Value.Size.Y <= 0.001f) { model.QueueFree(); return false; }
        float scaleY = Height / box.Value.Size.Y;
        float scaleXZ = scaleY * 0.55f;
        var holder = new Node3D
        {
            Name = "CreatureModel",
            Scale = new Vector3(scaleXZ, scaleY, scaleXZ),
            Position = new Vector3(0, -box.Value.Position.Y * scaleY, 0),
        };
        _root.AddChild(holder);
        holder.AddChild(model);
        OverrideMaterial(model, dark);
        return true;
    }

    private static Aabb? ComputeAabb(Node node, Transform3D parentTransform)
    {
        var transform = parentTransform;
        if (node is Node3D n3) transform = parentTransform * n3.Transform;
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
        return result;
    }

    private static void OverrideMaterial(Node node, Material material)
    {
        if (node is MeshInstance3D mesh) mesh.MaterialOverride = material;
        foreach (var child in node.GetChildren()) OverrideMaterial(child, material);
    }

    private void BuildModel()
    {
        var dark = new StandardMaterial3D
        {
            AlbedoColor = new Color("#191812"),
            Roughness = 0.91f,
            Metallic = 0f,
        };
        var wet = new StandardMaterial3D
        {
            AlbedoColor = new Color("#11110d"),
            Roughness = 0.53f,
            Metallic = 0f,
        };

        if (TryBuildCreatureModel(dark)) return;

        MeshInstance3D Part(Mesh mesh, Material mat, Vector3 pos, Vector3 rot = default)
        {
            var m = new MeshInstance3D
            {
                Mesh = mesh,
                MaterialOverride = mat,
                Position = pos,
                Rotation = rot,
            };
            _root.AddChild(m);
            return m;
        }

        // Tall narrow silhouette with long hanging arms and growths.
        Part(new CapsuleMesh { Radius = 0.28f, Height = 1.25f, RadialSegments = 10, Rings = 4 }, dark,
            new Vector3(0, 1.25f, 0));
        Part(new SphereMesh { Radius = 0.17f, Height = 0.38f, RadialSegments = 12, Rings = 8 }, dark,
            new Vector3(0, 2.26f, 0.04f), new Vector3(0.14f, 0, 0.1f));
        var armL = Part(new CylinderMesh { TopRadius = 0.07f, BottomRadius = 0.09f, Height = 1.35f, RadialSegments = 8 }, dark,
            new Vector3(-0.34f, 1.22f, 0.02f), new Vector3(0.12f, 0, -0.12f));
        var armR = Part(new CylinderMesh { TopRadius = 0.07f, BottomRadius = 0.09f, Height = 1.35f, RadialSegments = 8 }, dark,
            new Vector3(0.34f, 1.22f, 0.02f), new Vector3(0.12f, 0, 0.12f));
        _limbs.Add(armL);
        _limbs.Add(armR);
        var legL = Part(new CylinderMesh { TopRadius = 0.09f, BottomRadius = 0.08f, Height = 0.9f, RadialSegments = 8 }, dark,
            new Vector3(-0.16f, 0.45f, 0));
        var legR = Part(new CylinderMesh { TopRadius = 0.09f, BottomRadius = 0.08f, Height = 0.9f, RadialSegments = 8 }, dark,
            new Vector3(0.16f, 0.45f, 0));
        _limbs.Add(legL);
        _limbs.Add(legR);
        // Wet growths from the reference creature.
        Part(new SphereMesh { Radius = 0.16f, Height = 0.32f, RadialSegments = 10, Rings = 6 }, wet,
            new Vector3(0.12f, 1.72f, -0.18f));
        Part(new SphereMesh { Radius = 0.13f, Height = 0.26f, RadialSegments = 10, Rings = 6 }, wet,
            new Vector3(0.10f, 2.08f, 0.14f));
        Part(new TorusMesh { InnerRadius = 0.12f, OuterRadius = 0.2f, Rings = 10, RingSegments = 8 }, wet,
            new Vector3(0.02f, 2.0f, 0.02f), new Vector3(1.2f, 0, 0.4f));
        _root.Scale = new Vector3(0.58f, 1f, 0.58f);
    }

    private Vector3 Forward => new(-Mathf.Sin(_yaw), 0, -Mathf.Cos(_yaw));

    private bool SeesPlayer(PlayerController player, Vector3 feet, float planar, float visionRange,
        float nearSense = NearSense)
    {
        if (planar > visionRange) return false;
        // Nearby motion bypasses the view cone, but walls still block sight.
        if (planar > nearSense && (feet - Position).Dot(Forward) < planar * VisionDot) return false;
        var eye = Position + Vector3.Up * 1.9f;
        using var query = PhysicsRayQueryParameters3D.Create(eye, player.EyePosition);
        var exclude = new Godot.Collections.Array<Rid> { player.GetRid() };
        query.Exclude = exclude;
        using var hit = _root.GetWorld3D().DirectSpaceState.IntersectRay(query);
        return hit.Count == 0;
    }

    private void ComputePath(Vector3 target)
    {
        _target = target;
        _path = _nav.FindPath(Position, target, _sealedPassage);
        _pathIndex = 0;
        _repath = 0.35f;
    }

    private bool StepClear(Vector3 feet)
    {
        return MoveProbe.CanOccupy(_root, _probeShape, new Vector3(feet.X, 1.1f, feet.Z));
    }

    private void FollowPath(float dt, float speed)
    {
        if (_pathIndex >= _path.Count) return;
        var next = _path[_pathIndex];
        next.Y = 0;
        var pos = _root.Position;
        pos.Y = 0;
        var delta = next - pos;
        delta.Y = 0;
        float dist = delta.Length();
        if (dist < 0.32f)
        {
            _pathIndex++;
            _stuck = 0;
            return;
        }
        var dir = delta / dist;
        float step = Mathf.Min(dist, speed * dt);
        Vector3 candidate = pos;
        Vector3 moveDir = dir;
        bool moved = false;
        foreach (float angle in ProbeAngles)
        {
            var tryDir = angle == 0f ? dir : dir.Rotated(Vector3.Up, angle);
            var tryPos = pos + tryDir * step;
            tryPos.Y = 0;
            if (!StepClear(tryPos)) continue;
            candidate = tryPos;
            moveDir = tryDir;
            moved = true;
            break;
        }
        if (moved)
        {
            _root.Position = candidate;
            _yaw = Mathf.LerpAngle(_yaw, Mathf.Atan2(-moveDir.X, -moveDir.Z), Mathf.Min(1f, dt * 6f));
            _root.Rotation = new Vector3(0, _yaw, 0);
            _stuck = 0;
        }
        else
        {
            _stuck += dt;
            if (_stuck > 0.5f && _pathIndex < _path.Count - 1)
            {
                // The room centre waypoint sits inside furniture; advance to the next door.
                _pathIndex++;
                _stuck = 0;
            }
        }
    }

    private void SetState(State state)
    {
        _state = state;
        _stateTime = 0;
    }

    private void EnterChase(Vector3 playerFeet, Action<string> emit)
    {
        SetState(State.Chase);
        _lose = 0;
        _lastKnown = playerFeet;
        ComputePath(playerFeet);
        OnChaseStart?.Invoke();
        emit(Loc.T("Something gives chase.", "Что-то бросается в погоню."));
    }

    private void EnterSearch()
    {
        SetState(State.Search);
        _searchQueue.Clear();
        var centers = _nav.Centers;
        var candidates = new List<Vector3>();
        foreach (var c in centers)
        {
            if (c.DistanceTo(_lastKnown) < Level0.Cell * 3.2f) candidates.Add(c);
        }
        while (_searchQueue.Count < SearchCells && candidates.Count > 0)
        {
            int index = (int)(NextFloat() * candidates.Count) % candidates.Count;
            _searchQueue.Enqueue(candidates[index]);
            candidates.RemoveAt(index);
        }
        NextSearchTarget();
    }

    private void NextSearchTarget()
    {
        if (_searchQueue.Count == 0)
        {
            SetState(State.Roam);
            _path = [];
            return;
        }
        ComputePath(_searchQueue.Dequeue());
    }

    /// <summary>Send the Being to inspect a noise or lure point.</summary>
    public void Investigate(Vector3 position)
    {
        if (_caught || _state == State.Chase) return;
        _lastKnown = position;
        SetState(State.Investigate);
        ComputePath(position);
    }

    /// <summary>Pull the Being off a chase toward a powered device the player switched on.</summary>
    public bool CanReach(Vector3 position) => _nav.FindPath(Position, position, _sealedPassage).Count > 0;

    public bool Lure(Vector3 position)
    {
        if (_caught) return false;
        bool interrupted = _state == State.Chase;
        _lastKnown = position;
        _alert = 0f;
        _lose = 0f;
        SetState(State.Investigate);
        ComputePath(position);
        return interrupted;
    }

    public void Update(double delta, PlayerController player, InteractionSystem interact, bool sealedPassage, Action<string> emit,
        float pressure = 0f, bool dark = false, float noiseMask = 1f, bool resting = false,
        bool holdingBreath = false, bool unreachable = false)
    {
        if (_caught) return;
        RestBroken = false;
        if (_sealedPassage != sealedPassage)
        {
            _sealedPassage = sealedPassage;
            if (_pathIndex < _path.Count) ComputePath(_target);
        }
        float rise = pressure / (1f + pressure);
        float visionRange = (VisionRange + 8f * rise) * (dark ? 0.55f : 1f);
        float hearingScale = 1f + 0.6f * rise;
        float chaseSpeed = ChaseSpeed + 1f * rise;
        float dt = (float)delta;
        _time += dt;
        _stateTime += dt;
        _lureTimer -= dt;
        _noiseTimer -= dt;
        _repath -= dt;

        var feet = player.GlobalPosition;
        feet.Y = 0;
        float planar = feet.DistanceTo(Position);
        float nearSense = NearSense * (holdingBreath ? SurvivalRules.BreathNearScale : 1f);
        if (resting && planar < NearSense && SeesPlayer(player, feet, planar, NearSense))
        {
            // Close contact interrupts the post-chase rest window.
            resting = false;
            RestBroken = true;
        }
        bool sees = !unreachable && !resting && SeesPlayer(player, feet, planar, visionRange, nearSense);
        if (sees) _lastKnown = feet;
        _alert = sees ? _alert + dt : 0f;
        if (_state != State.Chase && _alert >= AlertDelay) EnterChase(feet, emit);

        // Hearing follows open doors. Repeated footsteps must not reset visual alert.
        if (!unreachable && !resting && _state != State.Chase && !sees && _noiseTimer <= 0f && player.HorizontalSpeed > 0.4f)
        {
            float noise = player.Crouched ? 1.5f : player.Sprinting ? 16f : 6f;
            float radius = noise * hearingScale * noiseMask * (holdingBreath ? 0.15f : 1f);
            if (planar <= radius)
            {
                _noiseTimer = player.Sprinting ? 0.5f : 0.75f;
                var route = _nav.FindPath(Position, feet, _sealedPassage);
                var previous = Position;
                float length = 0;
                for (int i = 0; i < route.Count; i++)
                {
                    length += previous.DistanceTo(route[i]);
                    previous = route[i];
                }
                if (route.Count > 0 && length <= radius) Investigate(feet);
            }
        }

        // Powered devices draw it across the rooms.
        if (!resting && interact != null && !sees && _state != State.Chase && _lureTimer <= 0f)
        {
            var radioPos = new Vector3(Props.RadioCrate.X, 0, Props.RadioCrate.Z);
            var crtPos = new Vector3(Props.CrtCrate.X, 0, Props.CrtCrate.Z);
            bool radioLure = interact.RadioOn && _root.Position.DistanceTo(radioPos) < 15f;
            bool crtLure = interact.CrtOn && _root.Position.DistanceTo(crtPos) < 14f;
            if (radioLure || crtLure)
            {
                Investigate(radioLure ? radioPos : crtPos);
                _lureTimer = 3.5f;
            }
        }

        switch (_state)
        {
            case State.Chase:
                if (sees) _lose = 0;
                else _lose += dt;
                if (_lose > LoseSight)
                {
                    SetState(State.Listen);
                    emit(Loc.T("The footsteps falter and listen.", "Шаги замирают и прислушиваются."));
                }
                else if (unreachable)
                {
                    _yaw = Mathf.Atan2(feet.X - Position.X, feet.Z - Position.Z);
                    _root.Rotation = new Vector3(0, _yaw, 0);
                }
                else
                {
                    if (_repath <= 0f) ComputePath(_lastKnown);
                    FollowPath(dt, chaseSpeed);
                    if (sees && planar <= CatchRadius)
                    {
                        _caught = true;
                        OnCaught?.Invoke();
                        return;
                    }
                }
                break;
            case State.Investigate:
                FollowPath(dt, SearchSpeed);
                if (_pathIndex >= _path.Count) SetState(State.Listen);
                break;
            case State.Listen:
                if (_stateTime >= ListenTime)
                {
                    EnterSearch();
                }
                break;
            case State.Search:
                FollowPath(dt, SearchSpeed);
                if (_pathIndex >= _path.Count) NextSearchTarget();
                if (_stateTime >= SearchTime)
                {
                    SetState(State.Roam);
                    _path = [];
                }
                break;
            case State.Roam:
                if (_path.Count == 0 || _pathIndex >= _path.Count)
                {
                    var centers = _nav.Centers;
                    var next = centers[(int)(NextFloat() * centers.Count) % centers.Count];
                    ComputePath(next);
                }
                FollowPath(dt, WalkSpeed);
                break;
        }

        // Subtle idle sway so the silhouette reads as alive.
        float sway = Mathf.Sin(_time * 2.1f) * 0.06f;
        if (_limbs.Count >= 4)
        {
            _limbs[0].Rotation = new Vector3(0.12f + sway, 0, -0.12f);
            _limbs[1].Rotation = new Vector3(0.12f - sway, 0, 0.12f);
        }
    }

    public void ResetPosition(Vector3 position)
    {
        _root.Position = position;
        _path = [];
        _pathIndex = 0;
        SetState(State.Roam);
        _alert = _lose = _noiseTimer = 0f;
        _caught = false;
    }
}
