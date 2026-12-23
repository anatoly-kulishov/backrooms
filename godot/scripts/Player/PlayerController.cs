using Backrooms.Game;
using Backrooms.UI;
using Godot;

namespace Backrooms.Player;

/// <summary>
/// First-person controller ported from src/engine/physics/character.ts:
/// same speeds, gravity, jump impulse, eye heights and look math.
/// </summary>
public partial class PlayerController : CharacterBody3D
{
    public const float PlayerRadius = 0.32f;
    private const float StandHalfHeight = 0.58f;
    private const float CrouchHalfHeight = 0.23f;
    private const float WalkSpeed = 4.5f;
    private const float SprintSpeed = 7.5f;
    private const float CrouchSpeed = 2.8f;
    private const float Gravity = 20f;
    private static readonly float JumpSpeed = Mathf.Sqrt(40f);
    private const float Fov = 72f;
    private const float Sensitivity = 0.002f;

    private CapsuleShape3D _capsule;
    private CollisionShape3D _shape;
    private Camera3D _camera;
    private TouchControls _touch;
    private PhysicsShapeQueryParameters3D _standProbe;
    private bool _crouched;
    private bool _sprinting;
    private float _yaw;
    private float _pitch = -0.05f;
    private ulong _lookReadyAt;

    private Vector2 Movement => new Vector2(Input.GetAxis("move_left", "move_right"),
        Input.GetAxis("move_back", "move_forward")) + (_touch?.Move ?? Vector2.Zero);

    public bool MovingForward => Movement.Y > 0.15f;
    public bool Crouched => _crouched;
    public bool IsGrounded => IsOnFloor();
    public float VerticalVelocity => Velocity.Y;
    public bool Sprinting => _sprinting;
    public float HorizontalSpeed => new Vector2(Velocity.X, Velocity.Z).Length();
    public Vector3 EyePosition => _camera.GlobalPosition;
    public Vector3 LookDirection => -_camera.GlobalTransform.Basis.Z.Normalized();

    /// <summary>Snap the capsule to feet coordinates and clear momentum.</summary>
    public void Warp(Vector3 feet, float yaw)
    {
        Position = feet;
        Velocity = Vector3.Zero;
        _yaw = yaw;
        _pitch = -0.05f;
        Rotation = new Vector3(0, _yaw, 0);
        _camera.Rotation = new Vector3(_pitch, 0, 0);
    }

    public void BindTouch(TouchControls touch)
    {
        _touch = touch;
        touch.Look += ApplyLook;
    }

    public void ResetLookGuard() => _lookReadyAt = Time.GetTicksMsec() + 300;

    /// <summary>Animate the prologue fall while physics is frozen.</summary>
    public void FallPose(float drop, float pitchShift, float roll)
    {
        _camera.Position = new Vector3(0, 1.65f - drop, 0);
        _camera.Rotation = new Vector3(_pitch + pitchShift, 0, roll);
    }

    public void ApplySettings(float fov)
    {
        _camera.Fov = fov;
    }

    public void Configure(float yaw, float pitch = -0.05f)
    {
        _yaw = yaw;
        _pitch = pitch;
    }

    public override void _Ready()
    {
        _capsule = new CapsuleShape3D { Radius = PlayerRadius, Height = (StandHalfHeight + PlayerRadius) * 2f };
        _shape = new CollisionShape3D { Shape = _capsule, Position = new Vector3(0, 0.9f, 0) };
        AddChild(_shape);

        _standProbe = new PhysicsShapeQueryParameters3D
        {
            Shape = new CapsuleShape3D { Radius = 0.30f, Height = (StandHalfHeight - 0.03f + 0.30f) * 2f },
            Exclude = new Godot.Collections.Array<Rid> { GetRid() },
        };
        _camera = new Camera3D
        {
            Position = new Vector3(0, 1.65f, 0),
            Rotation = new Vector3(_pitch, 0, 0),
            Fov = Fov,
            Near = 0.04f,
            Far = 60f,
            Current = true,
        };
        AddChild(_camera);

        FloorMaxAngle = Mathf.DegToRad(45f);
        FloorSnapLength = 0.24f;
        FloorStopOnSlope = true;
        SafeMargin = 0.012f;

        Rotation = new Vector3(0, _yaw, 0);
    }

    public override void _UnhandledInput(InputEvent @event)
    {
        if (@event is InputEventMouseMotion motion && Input.MouseMode == Input.MouseModeEnum.Captured)
        {
            if (Time.GetTicksMsec() < _lookReadyAt) return;
            // Ignore capture warps and absurd spikes.
            ApplyLook(motion.Relative.LimitLength(120f));
        }
    }

    private void ApplyLook(Vector2 relative)
    {
        float sens = Sensitivity * SaveData.Sensitivity;
        _yaw -= relative.X * sens;
        float pitchDelta = (SaveData.InvertY ? relative.Y : -relative.Y) * sens;
        _pitch = Mathf.Clamp(_pitch + pitchDelta, -1.45f, 1.45f);
    }

    public override void _PhysicsProcess(double delta)
    {
        float dt = (float)delta;

        bool wantsCrouch = Input.IsActionPressed("crouch");
        if (wantsCrouch && !_crouched)
        {
            SetStance(true);
        }
        else if (!wantsCrouch && _crouched && CanStand())
        {
            SetStance(false);
        }

        var axis = Movement;
        float forward = axis.Y;
        float right = axis.X;
        bool sprintRequested = Input.IsActionPressed("sprint") && !_crouched;
        bool jump = Input.IsActionJustPressed("jump");

        float baseSpeed = _crouched ? CrouchSpeed : sprintRequested ? SprintSpeed : WalkSpeed;
        float speed = baseSpeed / Mathf.Max(1f, Mathf.Sqrt(right * right + forward * forward));
        float c = Mathf.Cos(_yaw), s = Mathf.Sin(_yaw);
        float wishX = (right * c - forward * s) * speed;
        float wishZ = (-right * s - forward * c) * speed;

        var velocity = Velocity;
        // Preserve horizontal momentum on release in midair, including across pause.
        if (IsOnFloor() || axis != Vector2.Zero)
        {
            velocity.X = wishX;
            velocity.Z = wishZ;
        }
        if (IsOnFloor())
        {
            if (velocity.Y < 0f) velocity.Y = 0f;
            if (jump && !_crouched) velocity.Y = JumpSpeed + 10f * dt;
        }
        velocity.Y -= Gravity * dt;
        Velocity = velocity;
        MoveAndSlide();
        _sprinting = sprintRequested && GetPositionDelta().Slide(Vector3.Up).Length() > 5f * dt;

        Rotation = new Vector3(0, _yaw, 0);
        _camera.Rotation = new Vector3(_pitch, 0, 0);
    }

    private void SetStance(bool crouch)
    {
        if (crouch == _crouched) return;
        _crouched = crouch;
        if (crouch)
        {
            _capsule.Height = (CrouchHalfHeight + PlayerRadius) * 2f;
            _shape.Position = new Vector3(0, 0.55f, 0);
            _camera.Position = new Vector3(0, 1.02f, 0);
        }
        else
        {
            _capsule.Height = (StandHalfHeight + PlayerRadius) * 2f;
            _shape.Position = new Vector3(0, 0.9f, 0);
            _camera.Position = new Vector3(0, 1.65f, 0);
        }
    }

    private bool CanStand()
    {
        _standProbe.Transform = new Transform3D(Basis.Identity, GlobalPosition + new Vector3(0, 0.915f, 0));
        return GetWorld3D().DirectSpaceState.IntersectShape(_standProbe, 1).Count == 0;
    }
}
