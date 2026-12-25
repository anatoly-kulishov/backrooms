using System;
using System.Collections.Generic;
using Backrooms.Game;
using Godot;

namespace Backrooms.UI;

/// <summary>Title and pause menus for a Level 0 survival run.</summary>
public partial class GameMenus : CanvasLayer
{
    public event Action OnPlay;
    public event Action OnResume;
    public event Action OnRestart;
    public event Action OnToggleLanguage;
    public event Action OnToggleCaptions;
    public event Action OnCycleQuality;
    public event Action OnCycleSensitivity;
    public event Action OnCycleFieldOfView;
    public event Action OnToggleReducedFlashes;
    public event Action OnCycleVolume;
    public event Action OnQuit;
    public event Action OnRequestRecords;
    public event Action OnRequestSync;

    public event Action OnBindingsChanged;
    private string _leaderboard = "";

    private readonly List<Action> _refreshText = new();
    private Control _mainMenu;
    private Control _pauseMenu;
    private Control _settingsPanel;
    private Control _recordsPanel;
    private Control _controlsPanel;
    private string _awaitAction;
    private Button _syncButton;

    public bool SettingsVisible => _settingsPanel?.Visible == true;
    public bool RecordsVisible => _recordsPanel?.Visible == true;
    public bool ControlsVisible => _controlsPanel?.Visible == true;

    public override void _Ready()
    {
        _mainMenu = BuildPanel(out var main, () => Loc.T("THE BACKROOMS", "БЭКРУМС"), 340, 34, 0.94f);
        AddButton(main, () => Loc.T("Start run", "Начать забег"), () => OnPlay?.Invoke(), 44);
        AddCommonButtons(main);

        _pauseMenu = BuildPanel(out var pause, () => Loc.T("PAUSED", "ПАУЗА"), 340, 34, 0.94f);
        AddButton(pause, () => Loc.T("Resume", "Продолжить"), () => OnResume?.Invoke(), 44);
        AddButton(pause, () => Loc.T("Restart run", "Начать заново"), () => OnRestart?.Invoke(), 44);
        AddCommonButtons(pause);

        BuildSettingsPanel();
        BuildRecordsPanel();
        BuildControlsPanel();
        ShowMain(true);
    }

    private Control BuildPanel(out VBoxContainer box, Func<string> title, int width, int titleSize = 30,
        float opacity = 0.97f, int separation = 12)
    {
        var panel = new ColorRect { Color = new Color(0.03f, 0.03f, 0.02f, opacity), Visible = false };
        panel.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        AddChild(panel);
        var center = new CenterContainer();
        center.SetAnchorsPreset(Control.LayoutPreset.FullRect);
        panel.AddChild(center);
        box = new VBoxContainer { CustomMinimumSize = new Vector2(width, 0) };
        box.AddThemeConstantOverride("separation", separation);
        center.AddChild(box);
        var label = new Label { HorizontalAlignment = HorizontalAlignment.Center };
        label.AddThemeFontSizeOverride("font_size", titleSize);
        label.AddThemeColorOverride("font_color", new Color("#fff1c4"));
        box.AddChild(label);
        _refreshText.Add(() => label.Text = title());
        return panel;
    }

    private void AddButton(VBoxContainer box, Func<string> text, Action pressed, int height = 42)
    {
        var button = new Button { CustomMinimumSize = new Vector2(box.CustomMinimumSize.X, height) };
        button.Pressed += pressed;
        box.AddChild(button);
        _refreshText.Add(() => button.Text = text());
    }

    private static string OnOff(bool value) => value ? Loc.T("ON", "ВКЛ") : Loc.T("OFF", "ВЫКЛ");

    private void AddCommonButtons(VBoxContainer box)
    {
        AddButton(box, () => Loc.T("Settings", "Настройки"), () => ShowSettings(true), 44);
        AddButton(box, () => Loc.T("Records", "Рекорды"), () => ShowRecords(true), 44);
        AddButton(box, () => Loc.T("Language: EN", "Язык: RU"), () => OnToggleLanguage?.Invoke(), 44);
        AddButton(box, () => Loc.T("Captions: ", "Субтитры: ") + OnOff(SaveData.Captions), () => OnToggleCaptions?.Invoke(), 44);
        AddButton(box, () => Loc.T("Quit", "Выход"), () => OnQuit?.Invoke(), 44);
    }

    private static string QualityLabel() => SaveData.Quality switch
    {
        0 => Loc.T("Low", "Низкая"),
        1 => Loc.T("Medium", "Средняя"),
        _ => Loc.T("High", "Высокая"),
    };

    private static string Percent(float value) => $"{Mathf.RoundToInt(value * 100f)}%";

    private void BuildSettingsPanel()
    {
        _settingsPanel = BuildPanel(out var box, () => Loc.T("SETTINGS", "НАСТРОЙКИ"), 380);
        AddButton(box, () => Loc.T("Graphics: ", "Графика: ") + QualityLabel(), () => OnCycleQuality?.Invoke());
        AddButton(box, () => Loc.T("Mouse sensitivity: ", "Чувствительность мыши: ") + Percent(SaveData.Sensitivity),
            () => OnCycleSensitivity?.Invoke());
        AddButton(box, () => Loc.T("Field of view: ", "Угол обзора: ") + $"{Mathf.RoundToInt(SaveData.FieldOfView)}°",
            () => OnCycleFieldOfView?.Invoke());
        AddButton(box, () => Loc.T("Reduced flashes: ", "Меньше вспышек: ") + OnOff(SaveData.ReducedFlashes),
            () => OnToggleReducedFlashes?.Invoke());
        AddButton(box, () => Loc.T("Volume: ", "Громкость: ")
            + (SaveData.Volume <= 0.001f ? Loc.T("OFF", "ВЫКЛ") : Percent(SaveData.Volume)), () => OnCycleVolume?.Invoke());
        AddButton(box, () => Loc.T("Invert look Y: ", "Инверсия обзора по Y: ") + OnOff(SaveData.InvertY),
            () => { SaveData.ToggleInvertY(); RefreshTexts(); });
        AddButton(box, () => Loc.T("Controls", "Управление"), () => ShowControls(true));
        AddButton(box, () => Loc.T("Back", "Назад"), CloseSettings);
    }

    private void BuildRecordsPanel()
    {
        _recordsPanel = BuildPanel(out var box, () => Loc.T("RECORDS", "РЕКОРДЫ"), 420, separation: 14);
        var body = new Label { HorizontalAlignment = HorizontalAlignment.Center };
        body.AddThemeFontSizeOverride("font_size", 18);
        body.AddThemeColorOverride("font_color", new Color("#eadfbd"));
        box.AddChild(body);
        _refreshText.Add(() => body.Text = RecordsText());
        _syncButton = new Button { CustomMinimumSize = new Vector2(box.CustomMinimumSize.X, 42) };
        _syncButton.Pressed += () => OnRequestSync?.Invoke();
        box.AddChild(_syncButton);
        _refreshText.Add(() => _syncButton.Text = Loc.T("Sync now", "Синхронизировать"));
        AddButton(box, () => Loc.T("Back", "Назад"), () => ShowRecords(false));
    }

    private static string FormatTime(float seconds)
    {
        if (seconds < 0f) return "--:--";
        int total = (int)seconds;
        return $"{total / 60:00}:{total % 60:00}";
    }

    private string RecordsText()
    {
        string survival = Loc.T("Survival best: ", "Лучшее выживание: ") + FormatTime(SaveData.BestSurvival);
        string sync = CloudSync.StatusLabel();
        return survival + "\n\n" + sync + (_leaderboard.Length > 0 ? "\n\n" + _leaderboard : "");
    }

    public void SetLeaderboard(string text)
    {
        _leaderboard = text;
        RefreshTexts();
    }

    private void BuildControlsPanel()
    {
        _controlsPanel = BuildPanel(out var box, () => Loc.T("CONTROLS", "УПРАВЛЕНИЕ"), 420, 28, 0.98f, 8);
        void AddBinding(string action, Func<string> label)
        {
            AddButton(box, () => label() + ": " + (_awaitAction == action
                ? Loc.T("press a key...", "нажмите клавишу...")
                : SaveData.ActionLabel(action)), () => { _awaitAction = action; RefreshTexts(); }, 38);
        }

        AddBinding("forward", () => Loc.T("Move forward", "Идти вперёд"));
        AddBinding("back", () => Loc.T("Move back", "Идти назад"));
        AddBinding("left", () => Loc.T("Strafe left", "Шаг влево"));
        AddBinding("right", () => Loc.T("Strafe right", "Шаг вправо"));
        AddBinding("sprint", () => Loc.T("Sprint", "Бег"));
        AddBinding("jump", () => Loc.T("Jump", "Прыжок"));
        AddBinding("crouch", () => Loc.T("Crouch", "Присед"));
        AddBinding("use", () => Loc.T("Use", "Действие"));
        AddBinding("drop", () => Loc.T("Drop decoy", "Бросить приманку"));
        AddButton(box, () => Loc.T("Reset to defaults", "Сбросить по умолчанию"), () =>
        {
            _awaitAction = null;
            SaveData.ResetKeys();
            OnBindingsChanged?.Invoke();
            RefreshTexts();
        }, 38);
        AddButton(box, () => Loc.T("Back", "Назад"), CloseControls, 38);
    }

    public override void _Input(InputEvent @event)
    {
        if (!ControlsVisible || @event is not InputEventKey { Pressed: true } key) return;
        bool cancel = @event.IsActionPressed("pause");
        if (_awaitAction == null && !cancel) return;

        GetViewport().SetInputAsHandled();
        if (key.Echo) return;
        if (_awaitAction == null)
        {
            CloseControls();
            return;
        }
        if (!cancel)
        {
            if (!SaveData.SetKey(_awaitAction, key.Keycode)) return;
            OnBindingsChanged?.Invoke();
        }
        _awaitAction = null;
        RefreshTexts();
    }

    private void ShowPanel(Control panel, bool show)
    {
        panel.Visible = show;
        if (!show) return;
        GetViewport().GuiReleaseFocus();
        RefreshTexts();
    }

    public void ShowControls(bool show)
    {
        _awaitAction = null;
        ShowPanel(_controlsPanel, show);
    }

    public void CloseControls() => ShowControls(false);
    public void ShowRecords(bool show)
    {
        if (_syncButton != null) _syncButton.Visible = CloudSync.BoardConfigured;
        if (show && CloudSync.BoardConfigured)
        {
            _leaderboard = Loc.T("Loading online records...", "Загрузка онлайн-рекордов...");
            OnRequestRecords?.Invoke();
        }
        ShowPanel(_recordsPanel, show);
    }
    public void ShowSettings(bool show) => ShowPanel(_settingsPanel, show);
    public void CloseSettings() => ShowSettings(false);
    public void ShowPause(bool show) => ShowPanel(_pauseMenu, show);
    public void ShowMain(bool show) => ShowPanel(_mainMenu, show);

    public void RefreshTexts()
    {
        foreach (var refresh in _refreshText) refresh();
    }
}
