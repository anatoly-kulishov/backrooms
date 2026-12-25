using System.Linq;
using Backrooms.Game;
using Godot;

namespace Backrooms.UI;

/// <summary>HUD: crosshair, interaction prompt, signal counter, toast and journal overlay.</summary>
public partial class GameHud : CanvasLayer
{
    public event System.Action OnRetry;

    private Label _crosshair;
    private Label _prompt;
    private Label _signals;
    private Label _toast;
    private Label _help;
    private Label _objective;
    private Label _survivalStatus;
    private Label _journal;
    private Label _caption;
    private Label _waypoint;
    private double _captionLeft;
    private Control _endingPanel;
    private Label _endingTitle;
    private Label _endingBody;
    private Button _retry;
    private InteractionSystem _system;
    private Control _journalPanel;
    private double _toastLeft;
    private bool _touch;
    private string _usePrefix;

    private string HelpText()
    {
        string forward = SaveData.ActionLabel("forward");
        string back = SaveData.ActionLabel("back");
        string left = SaveData.ActionLabel("left");
        string right = SaveData.ActionLabel("right");
        string sprint = SaveData.ActionLabel("sprint");
        string jump = SaveData.ActionLabel("jump");
        string crouch = SaveData.ActionLabel("crouch");
        string use = SaveData.ActionLabel("use");
        string journal = _system?.Survival != false ? "" : Loc.Ru ? "  J журнал" : "  J journal";
        if (Loc.Ru)
        {
            return $"{forward}{left}{back}{right} идти  {sprint} бег  {jump} прыжок  {crouch} присед  {use} действие{journal}  Esc пауза";
        }
        return $"{forward}{left}{back}{right} move  {sprint} sprint  {jump} jump  {crouch} crouch  {use} use{journal}  Esc pause";
    }

    public void RefreshLocalized()
    {
        _help.Text = HelpText();
        _usePrefix = "[" + SaveData.ActionLabel("use") + "] ";
        Refresh();
    }

    public void SetTouch(bool active)
    {
        _touch = active;
        _help.Visible = !active;
    }

    public override void _Ready()
    {
        _crosshair = MakeLabel("+", 28, new Color(1, 0.97f, 0.86f, 0.85f));
        _crosshair.HorizontalAlignment = HorizontalAlignment.Center;
        _crosshair.VerticalAlignment = VerticalAlignment.Center;
        _crosshair.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        AddChild(_crosshair);

        _prompt = MakeLabel("", 18, new Color(1, 0.95f, 0.8f));
        _prompt.HorizontalAlignment = HorizontalAlignment.Center;
        _prompt.SetAnchorsPreset(Control.LayoutPreset.BottomWide);
        _prompt.OffsetTop = -96;
        _prompt.OffsetBottom = -64;
        AddChild(_prompt);

        _signals = MakeLabel("", 16, new Color(1, 0.95f, 0.8f));
        _signals.Position = new Vector2(16, 12);
        AddChild(_signals);

        _help = MakeLabel("", 14, new Color(1, 0.95f, 0.8f, 0.8f));
        _help.SetAnchorsPreset(Control.LayoutPreset.TopWide);
        _help.OffsetTop = 36;
        _help.OffsetLeft = 16;
        AddChild(_help);

        _objective = MakeLabel("", 16, new Color("#ffe7a8"));
        _objective.Position = new Vector2(16, 62);
        AddChild(_objective);

        _survivalStatus = MakeLabel("", 15, new Color("#ffd77a", 0.9f));
        _survivalStatus.Position = new Vector2(16, 118);
        _survivalStatus.Visible = false;
        AddChild(_survivalStatus);

        var endingRect = new ColorRect
        {
            Color = new Color(0.02f, 0.02f, 0.015f, 0.92f),
            Visible = false,
        };
        endingRect.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        AddChild(endingRect);
        _endingPanel = endingRect;
        _endingTitle = MakeLabel("", 34, new Color("#fff1c4"));
        _endingTitle.HorizontalAlignment = HorizontalAlignment.Center;
        _endingTitle.SetAnchorsPreset(Control.LayoutPreset.TopWide);
        _endingTitle.OffsetTop = 180;
        endingRect.AddChild(_endingTitle);
        _endingBody = MakeLabel("", 20, new Color("#eadfbd"));
        _endingBody.HorizontalAlignment = HorizontalAlignment.Center;
        _endingBody.AutowrapMode = TextServer.AutowrapMode.WordSmart;
        _endingBody.SetAnchorsPreset(Control.LayoutPreset.CenterTop);
        _endingBody.OffsetLeft = -420;
        _endingBody.OffsetRight = 420;
        _endingBody.OffsetTop = 250;
        _endingBody.Size = new Vector2(840, 200);
        endingRect.AddChild(_endingBody);

        var retry = new Button { CustomMinimumSize = new Vector2(280, 44) };
        endingRect.AddChild(retry);
        retry.SetAnchorsAndOffsetsPreset(Control.LayoutPreset.Center);
        retry.Position += new Vector2(0, 68);
        retry.Pressed += () => OnRetry?.Invoke();
        _retry = retry;

        _caption = MakeLabel("", 17, new Color("#e8ddba", 0.9f));
        _caption.HorizontalAlignment = HorizontalAlignment.Center;
        _caption.SetAnchorsPreset(Control.LayoutPreset.BottomWide);
        _caption.OffsetTop = -205;
        _caption.OffsetBottom = -175;
        _caption.Modulate = new Color(1, 1, 1, 0);
        AddChild(_caption);

        _waypoint = MakeLabel("", 17, new Color("#ffe7a8"));
        _waypoint.HorizontalAlignment = HorizontalAlignment.Right;
        _waypoint.SetAnchorsPreset(Control.LayoutPreset.TopRight);
        _waypoint.OffsetLeft = -420;
        _waypoint.OffsetRight = -20;
        _waypoint.OffsetTop = 64;
        _waypoint.OffsetBottom = 96;
        AddChild(_waypoint);

        _toast = MakeLabel("", 20, new Color("#fff4cf"));
        _toast.HorizontalAlignment = HorizontalAlignment.Center;
        _toast.SetAnchorsPreset(Control.LayoutPreset.BottomWide);
        _toast.OffsetTop = -160;
        _toast.OffsetBottom = -120;
        AddChild(_toast);

        _journal = MakeLabel("", 16, new Color("#f1e8cc"));
        _journal.AutowrapMode = TextServer.AutowrapMode.WordSmart;
        _journalPanel = new PanelContainer { Name = "JournalPanel", Visible = false };
        _journalPanel.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        _journalPanel.OffsetLeft = 36;
        _journalPanel.OffsetRight = -36;
        _journalPanel.OffsetTop = 90;
        _journalPanel.OffsetBottom = -36;
        _journalPanel.AddChild(_journal);
        AddChild(_journalPanel);

        _toast.Modulate = new Color(1, 1, 1, 0);
        RefreshLocalized();
    }

    private static Label MakeLabel(string text, int size, Color color)
    {
        var label = new Label { Text = text };
        label.AddThemeFontSizeOverride("font_size", size);
        label.AddThemeColorOverride("font_color", color);
        label.AddThemeConstantOverride("outline_size", 5);
        label.AddThemeColorOverride("font_outline_color", new Color(0, 0, 0, 0.8f));
        return label;
    }

    public void HideSignals() => _signals.Visible = false;

    public void Bind(InteractionSystem system)
    {
        _system = system;
        system.OnMessage += ShowToast;
        _signals.Visible = !system.Survival;
        if (!system.Survival) system.OnChanged += Refresh;
        RefreshLocalized();
    }

    public void ShowCaption(string text, float seconds)
    {
        if (_caption == null) return;
        _caption.Text = text;
        _captionLeft = seconds;
        _caption.Modulate = new Color(1, 1, 1, 1);
    }

    public void SetObjective(string text)
    {
        if (_objective != null) _objective.Text = text;
    }

    public void SetSurvivalStatus(string text)
    {
        if (_survivalStatus == null) return;
        _survivalStatus.Visible = !string.IsNullOrEmpty(text);
        _survivalStatus.Text = text ?? "";
    }

    public void ShowEnding(string title, string body)
    {
        CloseJournal();
        _prompt.Visible = false;
        _waypoint.Visible = false;
        _toast.Visible = false;
        if (_survivalStatus != null) _survivalStatus.Visible = false;
        _endingPanel.Visible = true;
        _endingTitle.Text = title;
        _endingBody.Text = body;
        _retry.Text = Loc.T("Try again", "Ещё раз");
        _retry.GrabFocus();
    }

    public void ShowToast(string text)
    {
        _toast.Text = text;
        _toastLeft = 3.2;
        _toast.Modulate = new Color(1, 1, 1, 1);
    }

    public void SetWaypoint(string text)
    {
        if (_waypoint != null) _waypoint.Text = text ?? "";
    }

    public void SetPrompt(string prompt)
    {
        _prompt.Text = string.IsNullOrEmpty(prompt) ? "" : _touch ? prompt : _usePrefix + prompt;
    }

    public void ToggleJournal()
    {
        if (_system?.Survival != false || _endingPanel.Visible) return;
        _journalPanel.Visible = !_journalPanel.Visible;
        if (_journalPanel.Visible) _journal.Text = _system.BuildJournalText();
    }

    public void CloseJournal() => _journalPanel.Visible = false;

    private void Refresh()
    {
        if (_system == null) return;
        if (_journalPanel.Visible) _journal.Text = _system.BuildJournalText();
        if (!_signals.Visible) return;
        var names = _system.Signals;
        _signals.Text = Loc.T($"Signals recorded: {names.Count}/3", $"Записано сигналов: {names.Count}/3")
            + (names.Count > 0 ? "  (" + string.Join(", ", names.Select(InteractionSystem.SignalDisplayName)) + ")" : "");
    }

    public override void _Process(double delta)
    {
        if (_captionLeft > 0)
        {
            _captionLeft -= delta;
            if (_captionLeft <= 0) _caption.Modulate = new Color(1, 1, 1, 0);
        }
        if (_toastLeft > 0)
        {
            _toastLeft -= delta;
            if (_toastLeft <= 0) _toast.Modulate = new Color(1, 1, 1, 0);
        }
    }
}
