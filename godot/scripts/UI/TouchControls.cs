using System;
using System.Collections.Generic;
using Backrooms.Game;
using Godot;

namespace Backrooms.UI;

/// <summary>Each pointer owns one gesture until release, even when dragged across a button.</summary>
public partial class TouchControls : Control
{
    private enum ButtonKind { Jump, Crouch, Use, Drop, Sprint, Pause }

    private readonly record struct TouchButton(ButtonKind Kind, Vector2 Offset, float Radius)
    {
        public Vector2 Center(Vector2 size) => new(size.X + Offset.X, Offset.Y < 0 ? size.Y + Offset.Y : Offset.Y);

        public string Label => Kind switch
        {
            ButtonKind.Use => Loc.T("USE", "ДЕЙСТВИЕ"),
            ButtonKind.Jump => Loc.T("JUMP", "ПРЫЖОК"),
            ButtonKind.Crouch => Loc.T("CROUCH", "ПРИСЕД"),
            ButtonKind.Drop => Loc.T("DECOY", "ПРИМАНКА"),
            ButtonKind.Sprint => Loc.T("RUN", "БЕГ"),
            _ => "II",
        };
    }

    private static readonly TouchButton[] Buttons =
    {
        new(ButtonKind.Use, new Vector2(-96, -250), 44),
        new(ButtonKind.Jump, new Vector2(-96, -126), 46),
        new(ButtonKind.Crouch, new Vector2(-214, -84), 42),
        new(ButtonKind.Drop, new Vector2(-214, -180), 38),
        new(ButtonKind.Sprint, new Vector2(-54, 62), 30),
        new(ButtonKind.Pause, new Vector2(-54, 132), 30),
    };

    private const float JoyRadius = 78f;
    private const int MouseIndex = -2;
    private readonly Dictionary<int, ButtonKind> _held = new();
    private int _moveTouch = -1;
    private int _lookTouch = -1;
    private Vector2 _joyOrigin;
    private Vector2 _knob;
    private bool _runToggle;
    private bool _sprinting;
    private bool _crouched;
    private bool _simulateMouse;
    private bool _dropAvailable;

    private static bool TouchDevice => DisplayServer.IsTouchscreenAvailable() || OS.HasFeature("mobile");
    public static bool IsSupported => TouchDevice || OS.GetEnvironment("BACKROOMS_TOUCH") == "1";

    public Vector2 Move { get; private set; }
    public event Action<Vector2> Look;
    public event Action PauseRequested;
    public event Action DropRequested;

    private Vector2 JoyHome => new(142f, Size.Y - 152f);

    public override void _Ready()
    {
        SetAnchorsAndOffsetsPreset(LayoutPreset.FullRect);
        MouseFilter = MouseFilterEnum.Ignore;
        _simulateMouse = !TouchDevice;
    }

    public void SetGameplayVisible(bool show)
    {
        Visible = show;
        SetProcessInput(show);
        if (show) QueueRedraw();
    }

    public void SetDropAvailable(bool available)
    {
        if (_dropAvailable == available) return;
        _dropAvailable = available;
        QueueRedraw();
    }

    public override void _Notification(int what)
    {
        if (what == NotificationPaused || what == NotificationApplicationPaused
            || what == NotificationApplicationFocusOut || what == NotificationWMWindowFocusOut
            || (what == NotificationVisibilityChanged && !IsVisibleInTree()))
            ReleaseAll();
    }

    public override void _ExitTree() => ReleaseAll();

    private void ReleaseAll()
    {
        if (_held.ContainsValue(ButtonKind.Jump)) Input.ActionRelease("jump");
        if (_held.ContainsValue(ButtonKind.Use)) Input.ActionRelease("use");
        if (_crouched) Input.ActionRelease("crouch");
        if (_sprinting) Input.ActionRelease("sprint");
        _held.Clear();
        _crouched = _sprinting = _runToggle = false;
        _moveTouch = _lookTouch = -1;
        Move = _knob = Vector2.Zero;
        if (IsInsideTree()) QueueRedraw();
    }

    public override void _Input(InputEvent @event)
    {
        if (!IsVisibleInTree() || @event.Device == InputEvent.DeviceIdEmulation) return;
        switch (@event)
        {
            case InputEventScreenTouch touch:
                if (touch.Pressed && !touch.Canceled) Begin(touch.Index, touch.Position);
                else End(touch.Index, touch.Canceled);
                break;
            case InputEventScreenDrag drag:
                Drag(drag.Index, drag.Position, drag.Relative);
                break;
            case InputEventMouseButton { ButtonIndex: MouseButton.Left } mouse when _simulateMouse:
                if (mouse.Pressed) Begin(MouseIndex, mouse.Position);
                else End(MouseIndex);
                break;
            case InputEventMouseMotion motion when _simulateMouse:
                Drag(MouseIndex, motion.Position, motion.Relative);
                break;
            default:
                return;
        }
        GetViewport().SetInputAsHandled();
    }

    private void Begin(int index, Vector2 position)
    {
        if (!new Rect2(Vector2.Zero, Size).HasPoint(position)) return;
        if (index == _moveTouch || index == _lookTouch || _held.ContainsKey(index)) return;
        foreach (var button in Buttons)
        {
            if (button.Kind == ButtonKind.Drop && !_dropAvailable) continue;
            if (position.DistanceSquaredTo(button.Center(Size)) > button.Radius * button.Radius) continue;
            if (_held.ContainsValue(button.Kind)) return;
            _held[index] = button.Kind;
            PressButton(button.Kind);
            QueueRedraw();
            return;
        }

        bool fixedStick = position.DistanceTo(JoyHome) <= JoyRadius;
        if (fixedStick || position.X < Size.X * 0.5f)
        {
            if (_moveTouch != -1) return;
            _moveTouch = index;
            _joyOrigin = fixedStick ? JoyHome : position;
            MoveStick(position);
        }
        else if (_lookTouch == -1) _lookTouch = index;
    }

    private void PressButton(ButtonKind kind)
    {
        switch (kind)
        {
            case ButtonKind.Jump:
                Input.ActionPress("jump");
                break;
            case ButtonKind.Use:
                Input.ActionPress("use");
                break;
            case ButtonKind.Drop:
                DropRequested?.Invoke();
                break;
            case ButtonKind.Crouch:
                _crouched = !_crouched;
                if (_crouched) Input.ActionPress("crouch");
                else Input.ActionRelease("crouch");
                break;
            case ButtonKind.Sprint:
                _runToggle = !_runToggle;
                UpdateSprint();
                break;
            case ButtonKind.Pause:
                PauseRequested?.Invoke();
                break;
        }
    }

    private void Drag(int index, Vector2 position, Vector2 relative)
    {
        if (_moveTouch == index) MoveStick(position);
        else if (_lookTouch == index) Look?.Invoke(relative * (900f / Mathf.Max(320f, Size.Y)));
    }

    private void MoveStick(Vector2 position)
    {
        // src/app/ui/touch.ts reserves the middle for walking and the outer rim for sprint.
        _knob = ((position - _joyOrigin) / JoyRadius).LimitLength();
        float speed = Mathf.Clamp((_knob.Length() - 0.12f) / 0.65f, 0f, 1f);
        Move = _knob.Normalized() * new Vector2(speed, -speed);
        UpdateSprint();
        QueueRedraw();
    }

    private void UpdateSprint()
    {
        bool sprint = _runToggle || _knob.Length() >= 0.96f;
        if (_sprinting == sprint) return;
        _sprinting = sprint;
        if (sprint) Input.ActionPress("sprint");
        else Input.ActionRelease("sprint");
    }

    private void End(int index, bool canceled = false)
    {
        if (_moveTouch == index)
        {
            _moveTouch = -1;
            MoveStick(_joyOrigin);
        }
        if (_lookTouch == index) _lookTouch = -1;
        if (!_held.Remove(index, out var kind)) return;
        switch (kind)
        {
            case ButtonKind.Jump:
                Input.ActionRelease("jump");
                break;
            case ButtonKind.Use:
                Input.ActionRelease("use");
                break;
            case ButtonKind.Crouch when canceled:
                _crouched = false;
                Input.ActionRelease("crouch");
                break;
            case ButtonKind.Sprint when canceled:
                _runToggle = false;
                UpdateSprint();
                break;
        }
        QueueRedraw();
    }

    public override void _Draw()
    {
        var font = ThemeDB.FallbackFont;
        var joyPos = _moveTouch != -1 ? _joyOrigin : JoyHome;
        var knob = joyPos + _knob * JoyRadius;
        DrawCircle(joyPos, JoyRadius, new Color(1f, 0.95f, 0.8f, 0.10f));
        DrawArc(joyPos, JoyRadius, 0f, Mathf.Tau, 40, new Color(1f, 0.95f, 0.8f, 0.35f), 2.5f);
        DrawCircle(knob, 32f, new Color(1f, 0.95f, 0.8f, 0.28f));

        foreach (var button in Buttons)
        {
            if (button.Kind == ButtonKind.Drop && !_dropAvailable) continue;
            bool active = button.Kind switch
            {
                ButtonKind.Sprint => _sprinting,
                ButtonKind.Crouch => _crouched,
                _ => _held.ContainsValue(button.Kind),
            };
            var center = button.Center(Size);
            float alpha = active ? 0.42f : 0.16f;
            DrawCircle(center, button.Radius, new Color(1f, 0.95f, 0.8f, alpha));
            DrawArc(center, button.Radius, 0f, Mathf.Tau, 36, new Color(1f, 0.95f, 0.8f, 0.45f), 2.5f);
            string label = button.Label;
            int fontSize = button.Kind == ButtonKind.Drop ? 10 : button.Radius >= 42f ? 13 : 15;
            var textSize = font.GetStringSize(label, HorizontalAlignment.Left, -1, fontSize);
            var textPos = center - textSize / 2f + new Vector2(0, font.GetAscent(fontSize) * 0.78f);
            DrawString(font, textPos, label, HorizontalAlignment.Left, -1, fontSize, new Color(1f, 0.97f, 0.86f, 0.85f));
        }
    }
}
