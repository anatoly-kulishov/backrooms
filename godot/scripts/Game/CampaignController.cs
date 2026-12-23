using System;
using Backrooms.Player;
using Backrooms.World;
using Godot;

namespace Backrooms.Game;

/// <summary>
/// Campaign loop: the shifting doorway seals after two signals, and the blue tape door
/// in the starting room unlocks when the passage is sealed with radio and CRT on.
/// Port of the seal and exit rules in src/level0/main.ts and src/level0/game/run.ts.
/// </summary>
public sealed class CampaignController
{
    private const float SealAway = 0.45f;
    private const float SealVisibleDot = 0.25f;
    private const float SealRange = 14f;

    private readonly InteractionSystem _interact;
    private readonly PlayerController _player;
    public bool Survival { get; }
    private MeshInstance3D _shiftWall;
    private CollisionShape3D _shiftShape;
    private float _away;
    private double _exitCooldown;
    private double _hintCooldown;
    private bool _exitReadyAnnounced;
    private bool _ended;

    public bool Sealed { get; private set; }
    public bool Ended => _ended;

    public event Action<string> OnMessage;
    public event Action<string, string> OnEnding;
    public event Action<string> OnCue;

    public CampaignController(InteractionSystem interact, PlayerController player, bool survival = false)
    {
        _interact = interact;
        _player = player;
        Survival = survival;
        _interact.OnEnding += HandleEnding;
    }

    private void HandleEnding(string title, string body)
    {
        if (Survival)
        {
            OnMessage?.Invoke(Loc.T("The white door does not open here. Keep moving.", "Белая дверь здесь не открывается. Идите дальше."));
            return;
        }
        if (_ended) return;
        _ended = true;
        OnEnding?.Invoke(title, body);
    }

    public void BuildShiftGate(Node parent)
    {
        var wallMat = new StandardMaterial3D
        {
            AlbedoTexture = GD.Load<Texture2D>("res://assets/artwork/level0/surfaces/backrooms-wall-diffuse.webp"),
            Roughness = 0.95f,
            NormalEnabled = true,
            NormalTexture = GD.Load<Texture2D>("res://assets/artwork/level0/surfaces/backrooms-wall-normal.webp"),
        };
        var size = new Vector3(Level0.Door, Level0.WallH, Level0.Wall);
        var position = new Vector3(Level0.Cell, Level0.WallH / 2f, Level0.Cell / 2f - Level0.Wall / 2f);
        _shiftWall = new MeshInstance3D
        {
            Name = "ShiftGate",
            Mesh = new BoxMesh { Size = size },
            MaterialOverride = wallMat,
            Position = position,
            Visible = false,
        };
        parent.AddChild(_shiftWall);
        var body = new StaticBody3D { Name = "ShiftGateBody" };
        parent.AddChild(body);
        _shiftShape = new CollisionShape3D
        {
            Shape = new BoxShape3D { Size = size },
            Position = position,
            Disabled = true,
        };
        body.AddChild(_shiftShape);
    }

    public bool CanExit => Sealed && _interact.RadioOn && _interact.CrtOn;

    private bool GateVisible(Vector3 eye, Vector3 look)
    {
        var gate = new Vector3(Level0.Cell, 1.4f, Level0.Cell / 2f - Level0.Wall / 2f);
        var delta = gate - eye;
        float distance = delta.Length();
        if (distance > SealRange) return false;
        if (distance < 1.2f) return true;
        return delta.Dot(look) / distance > SealVisibleDot;
    }

    private bool GateClear(Vector3 feet)
    {
        float gx = Level0.Cell, gz = Level0.Cell / 2f - Level0.Wall / 2f;
        float halfW = Level0.Door / 2f + PlayerController.PlayerRadius;
        float halfD = Level0.Wall / 2f + PlayerController.PlayerRadius;
        return Mathf.Abs(feet.X - gx) >= halfW || Mathf.Abs(feet.Z - gz) >= halfD;
    }

    private void Seal()
    {
        Sealed = true;
        _away = 0;
        if (_shiftWall != null) _shiftWall.Visible = true;
        if (_shiftShape != null) _shiftShape.Disabled = false;
        OnMessage?.Invoke(Loc.T("The looping passage seals. The hum has changed.", "Петля замыкается. Гул изменился."));
        OnCue?.Invoke("seal");
    }

    public void Update(double delta)
    {
        if (_ended) return;
        _exitCooldown = Math.Max(0, _exitCooldown - delta);
        _hintCooldown = Math.Max(0, _hintCooldown - delta);

        if (!Survival && !Sealed && _interact.Signals.Count >= 2)
        {
            var eye = _player.EyePosition;
            var look = _player.LookDirection;
            bool visible = GateVisible(eye, look);
            if (visible)
            {
                _away = 0;
                if (_hintCooldown <= 0 && _player.GlobalPosition.DistanceTo(
                        new Vector3(Level0.Cell, 0, Level0.Cell / 2f)) < 9f)
                {
                    OnMessage?.Invoke(Loc.T("Turn away from the tape door to close the loop.", "Отвернитесь от двери из скотча, чтобы замкнуть петлю."));
                    _hintCooldown = 4.5;
                }
            }
            else if (GateClear(_player.GlobalPosition))
            {
                _away += (float)delta;
                if (_away > SealAway) Seal();
            }
            else
            {
                _away = 0;
            }
        }

        if (!Survival && Sealed && CanExit && !_exitReadyAnnounced && _interact.Signals.Count >= 2)
        {
            _exitReadyAnnounced = true;
            OnMessage?.Invoke(Loc.T("The tape door answers the hum. Something turns toward it.", "Дверь из скотча отзывается на гул. Что-то поворачивает к ней."));
        }

        CheckTapeDoor();
    }

    private void CheckTapeDoor()
    {
        var feet = _player.GlobalPosition;
        float triggerX = 0f;
        float triggerZ = -Level0.Cell / 2f + Level0.Wall / 2f + 0.38f;
        float dx = feet.X - triggerX, dz = feet.Z - triggerZ;
        if (Mathf.Sqrt(dx * dx + dz * dz) > 0.66f) return;
        if (_player.LookDirection.Z >= -0.35f) return;
        if (!_player.MovingForward || _exitCooldown > 0) return;
        _exitCooldown = 1.4;

        if (Survival)
        {
            _player.Warp(new Vector3(2 * Level0.Cell, 0, Level0.Cell), Mathf.Pi);
            OnMessage?.Invoke(Loc.T("The door opens onto another yellow hall. The exit is not here.", "Дверь открывается в другой жёлтый зал. Выход не здесь."));
            OnCue?.Invoke("fold");
            return;
        }
        if (CanExit)
        {
            _ended = true;
            OnCue?.Invoke("open");
            OnEnding?.Invoke(Loc.T("THE WAY OUT", "ВЫХОД"),
                Loc.T("The blue tape door opens onto a dark freight corridor. The radio static fades behind you. You left the yellow rooms, but the hum does not stop.",
                    "Дверь из синего скотча открывается в тёмный грузовой коридор. Помехи радио стихают позади. Вы покинули жёлтые комнаты, но гул не смолкает."));
            return;
        }

        string refusal;
        if (_interact.Signals.Count < 2) refusal = Loc.T("Find two signals before returning to the blue tape door.", "Найдите два сигнала, прежде чем вернуться к двери из синего скотча.");
        else if (!Sealed) refusal = Loc.T("Turn away from the tape door to close the loop.", "Отвернитесь от двери из скотча, чтобы замкнуть петлю.");
        else if (!_interact.RadioOn && !_interact.CrtOn) refusal = Loc.T("The tape door stays shut. Turn on the radio and the CRT.", "Дверь из скотча закрыта. Включите радио и телевизор.");
        else if (!_interact.RadioOn) refusal = Loc.T("The tape door stays shut. Turn on the radio.", "Дверь из скотча закрыта. Включите радио.");
        else refusal = Loc.T("The tape door stays shut. Turn on the CRT.", "Дверь из скотча закрыта. Включите телевизор.");

        // The doorway loops into the east room of the start cell.
        _player.Warp(new Vector3(2 * Level0.Cell, 0, Level0.Cell), Mathf.Pi);
        OnMessage?.Invoke(refusal);
        OnCue?.Invoke("fold");
    }

    public string Objective()
    {
        if (Survival) return "";
        if (_ended) return "";
        if (_interact.Signals.Count < 2) return Loc.T("Find two signals in the yellow rooms.", "Найдите два сигнала в жёлтых комнатах.");
        if (!Sealed) return Loc.T("Look away from the looping passage until it seals.", "Отвернитесь от зацикленного прохода, пока он не замкнётся.");
        if (!CanExit) return Loc.T("Turn on the radio and the CRT by the blue tape door.", "Включите радио и телевизор у двери из синего скотча.");
        return Loc.T("Step through the blue tape door on the south wall of the starting room.", "Пройдите в дверь из синего скотча на южной стене стартовой комнаты.");
    }
}
