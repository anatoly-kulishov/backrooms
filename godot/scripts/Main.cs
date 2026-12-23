using System;
using System.Collections.Generic;
using Backrooms.Audio;
using Backrooms.Game;
using Backrooms.Player;
using Backrooms.Render;
using Backrooms.UI;
using Backrooms.World;
using Godot;

namespace Backrooms;

public partial class Main : Node3D
{
    private PlayerController _player;
    private InteractionSystem _interact;
    private CampaignController _campaign;
    private Being _being;
    private Presences _presences;
    private GameHud _hud;
    private GameMenus _menus;
    private AudioManager _audio;
    private GeneratedWorld _generated;
    private CloudSync _cloud;
    private PostFx _postFx;
    private bool _caught;
    private bool _paused;
    private bool _menuOpen;
    private bool _survival;
    private float _survivalTime;
    private int _survivalChases;
    private readonly HashSet<(int, int)> _survivalRooms = new();
    private StageBuilder _stageBuilder;
    private bool _stageEnded;
    private int _stageTalkIndex;
    private PrologueWorld _prologueWorld;
    private bool _prologueFalling;
    private float _prologueFallTime;
    private Godot.Environment _env;
    private EncounterSystem _encounters;
    private float _noclipCooldown;
    private BeingNav _nav;
    private float _farHuntTimer = 24f;
    private float _levelTime;
    private TouchControls _touch;

    public override void _Ready()
    {
        SaveData.Load();
        TelegramBridge.Ready();
        switch (OS.GetEnvironment("BACKROOMS_LEVEL"))
        {
            case "level1":
                BuildStageLevel();
                break;
            case "prologue":
                BuildPrologueLevel();
                break;
            default:
                BuildLevel0();
                break;
        }

        ApplySettings();
        _menuOpen = _survival && (OS.GetEnvironment("BACKROOMS_MENU") == "1"
            || (OS.GetEnvironment("BACKROOMS_VIEW").Length == 0
                && OS.GetEnvironment("BACKROOMS_SHOT").Length == 0
                && OS.GetEnvironment("BACKROOMS_SKIP_MENU") != "1"));
        _menus.ShowMain(_menuOpen);
        UpdateInputState();
        if (OS.GetEnvironment("BACKROOMS_SHOT") is { Length: > 0 } shotPath)
            CaptureScreenshot(shotPath);
    }

    private void BuildLevel0()
    {
        // Like src/start.ts, keep campaign scenes behind an explicit developer override.
        _survival = OS.GetEnvironment("BACKROOMS_SURVIVAL") != "0";
        BuildEnvironment();
        var core = CorePlan.Create(42);
        new LevelBuilder().Build(this, core);
        Props.Build(this, core);
        SetPieces.Build(this);
        GraffitiLayer.Build(this);
        var furniture = new FurnitureLayer(this);
        furniture.FurnishCell(1, -1, 42);
        furniture.FurnishCell(2, -1, 42);
        CoreLamps.Build(this, out var lamps);
        _generated = new GeneratedWorld(this, furniture);

        _interact = new InteractionSystem(lamps) { Survival = _survival };
        _interact.BuildDevices(this);

        BuildPlayerAndUi(new Vector3(Level0.Spawn.X, Level0.Spawn.Y, Level0.Spawn.Z), Level0.Spawn.Yaw);
        _hud.Bind(_interact);
        _menus.OnPlay += () =>
        {
            _menuOpen = false;
            _menus.ShowMain(false);
            UpdateInputState();
        };
        _interact.OnCue += HandleCue;
        _cloud = new CloudSync();
        AddChild(_cloud);

        _campaign = new CampaignController(_interact, _player, _survival);
        if (!_survival) _campaign.BuildShiftGate(this);
        _campaign.OnMessage += _hud.ShowToast;
        _campaign.OnEnding += (title, body) =>
        {
            UpdateInputState();
            SaveData.RecordLevel("level0", _levelTime);
            _hud.ShowEnding(title, body);
        };
        _campaign.OnCue += HandleCue;

        _nav = new BeingNav(core);
        _being = new Being(_nav, this, new Vector3(5 * Level0.Cell, 0, Level0.Cell));
        _being.OnCaught += HandleCaught;
        _being.OnChaseStart += () => { if (_survival) _survivalChases++; };
        _presences = new Presences(_nav);
        _presences.Build(this);
        _encounters = new EncounterSystem();
        _encounters.OnMessage += _hud.ShowToast;
        _encounters.OnInvestigate += pos => _being.Investigate(pos);
        _encounters.OnBlackout += dim => _generated.SetBlackout(dim);
    }

    private void BuildStageLevel()
    {
        BuildEnvironment(stage: true);
        _stageBuilder = new StageBuilder(this);
        BuildPlayerAndUi(_stageBuilder.Plan.Start, _stageBuilder.Plan.StartYaw);
        _hud.HideSignals();
        RefreshObjective();
        _hud.ShowToast(Loc.T("Freight depot. Find the lift past the racks.", "Грузовой склад. Найдите лифт за стеллажами."));
        _being = new Being(new BeingNav(_stageBuilder.Plan), this, new Vector3(3 * Level0.Cell, 0, 0));
        _being.OnCaught += HandleCaught;
    }

    private void BuildPrologueLevel()
    {
        BuildEnvironment(prologue: true);
        _prologueWorld = new PrologueWorld(this);
        BuildPlayerAndUi(_prologueWorld.Spawn, 0f);
        _hud.HideSignals();
        RefreshObjective();
        _hud.ShowToast(PrologueGoal());
    }

    private static string PrologueGoal() =>
        Loc.T("The store closed an hour ago. Walk to the service door at the far end.",
            "Магазин закрылся час назад. Идите к служебной двери в дальнем конце.");

    private void BuildPlayerAndUi(Vector3 spawn, float yaw)
    {
        float pitch = -0.05f;
        if (OS.GetEnvironment("BACKROOMS_VIEW") is { Length: > 0 } view)
        {
            var parts = view.Split(',');
            if (parts.Length >= 3)
            {
                spawn = new Vector3(parts[0].ToFloat(), parts[1].ToFloat(), parts[2].ToFloat());
                if (parts.Length >= 4) yaw = parts[3].ToFloat();
                if (parts.Length >= 5) pitch = parts[4].ToFloat();
            }
        }
        _player = new PlayerController { Name = "Player", Position = spawn };
        _player.Configure(yaw, pitch);
        AddChild(_player);

        _postFx = new PostFx();
        AddChild(_postFx);
        _hud = new GameHud();
        AddChild(_hud);
        if (TouchControls.IsSupported)
        {
            _hud.SetTouch(true);
            _touch = new TouchControls { Name = "TouchControls" };
            _hud.AddChild(_touch);
            _touch.PauseRequested += () => SetPaused(true);
            _player.BindTouch(_touch);
        }

        _audio = new AudioManager { CaptionsEnabled = SaveData.Captions, StandeeEnabled = _interact != null };
        AddChild(_audio);
        _audio.OnCaption += _hud.ShowCaption;

        BuildMenus();
    }

    private void BuildMenus()
    {
        _menus = new GameMenus();
        AddChild(_menus);
        _menus.OnResume += () => SetPaused(false);
        _menus.OnRestart += RestartRun;
        _hud.OnRetry += RestartRun;
        _menus.OnBindingsChanged += _hud.RefreshLocalized;
        _menus.OnToggleLanguage += () =>
        {
            SaveData.ToggleLanguage();
            _menus.RefreshTexts();
            _hud.RefreshLocalized();
            RefreshObjective();
        };
        _menus.OnToggleCaptions += () =>
        {
            SaveData.ToggleCaptions();
            _audio.CaptionsEnabled = SaveData.Captions;
            _menus.RefreshTexts();
        };
        _menus.OnQuit += () => Quit();
        _menus.OnCycleQuality += () => { SaveData.CycleQuality(); ApplySettings(); };
        _menus.OnCycleSensitivity += () => { SaveData.CycleSensitivity(); ApplySettings(); };
        _menus.OnCycleFieldOfView += () => { SaveData.CycleFieldOfView(); ApplySettings(); };
        _menus.OnToggleReducedFlashes += () => { SaveData.ToggleReducedFlashes(); ApplySettings(); };
        _menus.OnCycleVolume += () => { SaveData.CycleVolume(); ApplySettings(); };
    }

    private void UpdateFarHunt(double delta)
    {
        if (_being.Caught || _being.CurrentState == Being.State.Chase) return;
        int ix = Mathf.RoundToInt(_player.GlobalPosition.X / Level0.Cell);
        int iz = Mathf.RoundToInt(_player.GlobalPosition.Z / Level0.Cell);
        int tier = GeneratedWorld.DepthStage(ix, iz);
        if (tier < 1) return;
        _farHuntTimer -= (float)delta;
        if (_farHuntTimer > 0f) return;
        _farHuntTimer = tier >= 2 ? 14f : 22f;
        (int dx, int dz)[] offsets = { (3, 1), (-3, 2), (2, -4), (-4, -1), (4, -2), (1, 4), (-2, 3), (4, 1) };
        foreach (var (dx, dz) in offsets)
        {
            int tx = ix + dx, tz = iz + dz;
            if (GeneratedWorld.IsAuthored(tx, tz)) continue;
            _being.ResetPosition(new Vector3(tx * Level0.Cell, 0, tz * Level0.Cell));
            _audio.Caption(Loc.T("Something heavy moves closer through the halls.", "Что-то тяжёлое приближается по залам."), 2.6f);
            return;
        }
    }

    private void UpdateWaypoint()
    {
        if (_survival) return;
        string targetId;
        string label;
        var signals = _interact.Signals;
        if (signals.Count >= 2)
        {
            if (!_campaign.Sealed)
            {
                targetId = "exit";
                label = Loc.T("Close the loop", "Замкните петлю");
            }
            else if (!_interact.RadioOn)
            {
                targetId = "radio";
                label = Loc.T("Radio in the starting room", "Радио в стартовой комнате");
            }
            else if (!_interact.CrtOn)
            {
                targetId = "crt";
                label = Loc.T("TV in the starting room", "Телевизор в стартовой комнате");
            }
            else
            {
                targetId = "exit";
                label = Loc.T("Blue tape door", "Дверь из синего скотча");
            }
        }
        else if (!_interact.HasSignal("voice"))
        {
            targetId = "story-voice";
            label = Loc.T("Record the voice", "Записать голос");
        }
        else if (!_interact.HasSignal("screen"))
        {
            targetId = "story-crt";
            label = Loc.T("Clear the interference", "Погасить помехи");
        }
        else
        {
            targetId = "exit";
            label = Loc.T("Blue tape door", "Дверь из синего скотча");
        }

        Vector3 target;
        if (targetId == "exit")
        {
            target = new Vector3(0, 0, -Level0.Cell / 2f + Level0.Wall / 2f + 0.38f);
        }
        else
        {
            var spot = _interact.FindSpot(targetId);
            if (spot == null)
            {
                _hud.SetWaypoint("");
                return;
            }
            target = spot.Position;
        }
        var feet = _player.GlobalPosition;
        float dx = target.X - feet.X, dz = target.Z - feet.Z;
        float straight = Mathf.Sqrt(dx * dx + dz * dz);
        int cellX = Mathf.RoundToInt(feet.X / Level0.Cell);
        int cellZ = Mathf.RoundToInt(feet.Z / Level0.Cell);
        float hideRange = GeneratedWorld.IsAuthored(cellX, cellZ) ? 16f : 8f;
        if (straight < hideRange)
        {
            _hud.SetWaypoint("");
            return;
        }
        var route = _nav.FindPath(feet, target, _campaign.Sealed);
        if (route.Count == 0)
        {
            _hud.SetWaypoint("");
            return;
        }
        float distance = 0f;
        var previous = feet;
        Vector3? aim = null;
        foreach (var point in route)
        {
            distance += previous.DistanceTo(point);
            if (aim == null && previous.DistanceTo(point) > 0.75f) aim = point;
            previous = point;
        }
        if (distance <= 0.01f) distance = straight;
        var aimPoint = aim ?? target;
        float aimX = aimPoint.X - feet.X, aimZ = aimPoint.Z - feet.Z;
        float yaw = _player.Rotation.Y;
        float forward = -aimX * Mathf.Sin(yaw) - aimZ * Mathf.Cos(yaw);
        float right = aimX * Mathf.Cos(yaw) - aimZ * Mathf.Sin(yaw);
        float bearing = Mathf.Atan2(right, forward);
        int arrowIndex = ((Mathf.RoundToInt(bearing / (Mathf.Pi / 4f)) % 8) + 8) % 8;
        string[] arrows = { "↑", "↗", "→", "↘", "↓", "↙", "←", "↖" };
        int metres = Mathf.Max(1, Mathf.RoundToInt(distance));
        _hud.SetWaypoint($"{arrows[arrowIndex]} {metres} m  {label}");
    }

    private void TryNoclip()
    {
        if (_noclipCooldown > 0f || !_player.MovingForward) return;
        var feet = _player.GlobalPosition;
        var look = _player.LookDirection;
        var spot = GeneratedNoclip.Hit(feet.X, feet.Z, look.X, look.Z);
        if (spot == null) return;
        _noclipCooldown = 1.4f;
        _player.Warp(spot.Exit, _player.Rotation.Y);
        _hud.ShowToast(Loc.T("You slip through the wall. The rooms fold behind you.",
            "Вы проскальзываете сквозь стену. Комнаты складываются позади."));
        _audio.PlayCue("fold");
    }

    private static float FlatDistance(Vector3 a, Vector3 b)
    {
        float dx = a.X - b.X, dz = a.Z - b.Z;
        return Mathf.Sqrt(dx * dx + dz * dz);
    }

    private void ProcessStage(double delta)
    {
        if (Input.IsActionJustPressed("use")) StageUse();
        if (_stageEnded) return;
        _levelTime += (float)delta;
        _stageBuilder.Update(delta);
        _being.Update(delta, _player, null, false, _hud.ShowToast, 0f);
        if (_caught) return;
        UpdateAmbience(delta);

        var feet = _player.GlobalPosition;
        float returnDistance = FlatDistance(feet, StagePlan.ReturnDoor);
        float npcDistance = FlatDistance(feet, _stageBuilder.NpcPosition);
        if (returnDistance < 2.4f)
        {
            _hud.SetPrompt(Loc.T("Try the white door", "Попробовать белую дверь"));
        }
        else if (npcDistance < 2.4f)
        {
            _hud.SetPrompt(Loc.T("Talk to the survivor", "Поговорить с выжившей"));
        }
        else
        {
            _hud.SetPrompt("");
        }

        if (FlatDistance(feet, _stageBuilder.Plan.Exit) < 1.4f)
        {
            FinishStage(false);
        }
    }

    private void StageUse()
    {
        var feet = _player.GlobalPosition;
        if (FlatDistance(feet, StagePlan.ReturnDoor) < 2.4f)
        {
            FinishStage(true);
            return;
        }
        if (FlatDistance(feet, _stageBuilder.NpcPosition) < 2.4f)
        {
            string[] lines =
            {
                Loc.T("Eli: The yellow line starts here. It turns at the pillars and ends at the freight lift.",
                    "Эли: Жёлтая дорожка начинается здесь. Она поворачивает у колонн и ведёт к грузовому лифту."),
                Loc.T("Eli: The lift is running. Stand near the motor if you need to hide the sound of your steps.",
                    "Эли: Лифт работает. Встаньте рядом с мотором, чтобы заглушить шаги."),
                Loc.T("Eli: Do not follow the tall shape into the aisles. It listens for boots, not breath.",
                    "Эли: Не идите за высокой фигурой в стеллажи. Она слышит сапоги, а не дыхание."),
            };
            _hud.ShowToast(lines[_stageTalkIndex % lines.Length]);
            _stageTalkIndex++;
            _audio.PlayCue("click");
            _stageBuilder.TriggerFlicker();
        }
    }

    private void FinishStage(bool realExit)
    {
        if (_stageEnded) return;
        _stageEnded = true;
        UpdateInputState();
        _audio.PlayCue(realExit ? "open" : "signal");
        if (!realExit) SaveData.RecordLevel("level1", _levelTime);
        if (realExit)
        {
            _hud.ShowEnding(Loc.T("THE WAY BACK", "ОБРАТНЫЙ ПУТЬ"),
                Loc.T("You step through the white door into an empty stockroom. The clock has not moved. The hum stops, but your tape still shows rooms that are not there.",
                    "Вы шагаете в белую дверь и оказываетесь в пустом складе. Часы не сдвинулись. Гул стихает, но кассета всё ещё показывает комнаты, которых нет."));
        }
        else
        {
            _hud.ShowEnding(Loc.T("LEVEL COMPLETE", "УРОВЕНЬ ПРОЙДЕН"),
                Loc.T("The freight lift descends. The hum of the depot fades behind its doors.",
                    "Грузовой лифт опускается. Гул склада стихает за его дверями."));
        }
    }

    private void ProcessPrologue(double delta)
    {
        _prologueWorld.Update(delta, _player.GlobalPosition.Z);
        _audio.Update(delta, _player, null);
        _postFx.Update(delta, 0f);
        if (_prologueFalling)
        {
            _prologueFallTime += (float)delta;
            float k = Mathf.Min(1f, _prologueFallTime / 1.55f);
            float drop = k * k * 5.4f;
            _player.FallPose(drop, -k * 0.42f, k * 0.38f);
            if (drop >= 2.2f)
            {
                OS.SetEnvironment("BACKROOMS_LEVEL", "level0");
                OS.SetEnvironment("BACKROOMS_SURVIVAL", "1");
                RestartRun();
            }
            return;
        }
        if (_player.GlobalPosition.Z < _prologueWorld.FallTriggerZ)
        {
            _prologueFalling = true;
            _prologueFallTime = 0f;
            UpdateInputState();
            _audio.PlayCue("fold");
        }
    }

    private void ApplySettings()
    {
        _player.ApplySettings(SaveData.FieldOfView);
        _audio.Volume = SaveData.Volume;
        _postFx.ReducedFlashes = SaveData.ReducedFlashes;
        _env.SsaoEnabled = SaveData.Quality >= 1;
        _env.GlowEnabled = SaveData.Quality >= 1;
        _env.ReflectedLightSource = SaveData.Quality == 0
            ? Godot.Environment.ReflectionSource.Disabled
            : Godot.Environment.ReflectionSource.Sky;
        GetViewport().Scaling3DScale = SaveData.Quality == 0 ? 0.7f : SaveData.Quality == 1 ? 0.85f : 1f;
        _menus.RefreshTexts();
    }

    private bool Ended => _caught || _campaign?.Ended == true || _stageEnded;

    private void UpdateInputState()
    {
        bool playing = !_menuOpen && !_paused && !Ended && !_prologueFalling;
        _player.SetPhysicsProcess(playing);
        _player.SetProcessUnhandledInput(playing);
        _hud.Visible = !_menuOpen && !_paused;
        _touch?.SetGameplayVisible(playing);
        Input.MouseMode = playing && _touch == null ? Input.MouseModeEnum.Captured : Input.MouseModeEnum.Visible;
        if (playing) _player.ResetLookGuard();
        _audio?.SetMenuMusic(_menuOpen && !_paused);
    }

    private void SetPaused(bool paused)
    {
        _paused = paused;
        if (paused) _hud.CloseJournal();
        _menus.ShowPause(paused);
        UpdateInputState();
    }

    private void RestartRun()
    {
        OS.SetEnvironment("BACKROOMS_MENU", "0");
        OS.SetEnvironment("BACKROOMS_SKIP_MENU", "1");
        GetTree().ReloadCurrentScene();
    }

    public override void _UnhandledInput(InputEvent @event)
    {
        if (Ended || _prologueFalling) return;
        if (@event.IsActionPressed("pause"))
        {
            if (_menus.ControlsVisible) _menus.CloseControls();
            else if (_menus.SettingsVisible) _menus.CloseSettings();
            else if (_menus.RecordsVisible) _menus.ShowRecords(false);
            else if (!_menuOpen) SetPaused(!_paused);
            return;
        }

        if (!_menuOpen && !_paused && _interact != null && @event.IsActionPressed("journal"))
            _hud.ToggleJournal();
    }

    public override void _Process(double delta)
    {
        if (_menuOpen || _paused || Ended) return;
        if (_prologueWorld != null) ProcessPrologue(delta);
        else if (_stageBuilder != null) ProcessStage(delta);
        else ProcessLevel0(delta);
    }

    private void ProcessLevel0(double delta)
    {
        if (Input.IsActionJustPressed("use"))
        {
            _interact.UseTarget(_player.EyePosition, _player.LookDirection);
            if (_campaign.Ended) return;
        }

        _levelTime += (float)delta;
        if (_generated.Update(_player.GlobalPosition.X, _player.GlobalPosition.Z))
            _presences.SyncCells(_generated.LoadedCells, this);
        _campaign.Update(delta);
        if (_campaign.Ended) return;
        float pressure = _survival ? _survivalTime / 90f : 0f;
        _noclipCooldown = Mathf.Max(0f, _noclipCooldown - (float)delta);
        _encounters.Update(delta, _player.GlobalPosition.X, _player.GlobalPosition.Z, pressure);
        if (!_survival) TryNoclip();
        _being.Update(delta, _player, _interact, _campaign.Sealed, _hud.ShowToast, pressure);
        if (_caught) return;
        _presences.Update(delta, _player, _hud.ShowToast);
        UpdateAmbience(delta);
        UpdateFarHunt(delta);
        UpdateWaypoint();

        var id = _interact.TargetId(_player.EyePosition, _player.LookDirection);
        _hud.SetPrompt(_interact.PromptFor(id));

        if (_survival)
        {
            _survivalTime += (float)delta;
            _survivalRooms.Add((
                Mathf.RoundToInt(_player.GlobalPosition.X / Level0.Cell),
                Mathf.RoundToInt(_player.GlobalPosition.Z / Level0.Cell)));
        }
        RefreshObjective();
    }

    private void UpdateAmbience(double delta)
    {
        bool sealedPassage = _campaign?.Sealed == true;
        float noclipDistance = 99f;
        if (_stageBuilder != null)
        {
            noclipDistance = FlatDistance(_player.GlobalPosition, _stageBuilder.Plan.Exit);
        }
        else
        {
            int cx = Mathf.RoundToInt(_player.GlobalPosition.X / Level0.Cell);
            int cz = Mathf.RoundToInt(_player.GlobalPosition.Z / Level0.Cell);
            for (int dx = -1; dx <= 1; dx++)
            {
                for (int dz = -1; dz <= 1; dz++)
                {
                    var spot = GeneratedNoclip.InCell(cx + dx, cz + dz);
                    if (spot == null) continue;
                    noclipDistance = Mathf.Min(noclipDistance, FlatDistance(_player.GlobalPosition, spot.Trigger));
                }
            }
        }
        float wingDistance = FlatDistance(_player.GlobalPosition, new Vector3(5 * Level0.Cell, 0, Level0.Cell));
        _audio.Update(delta, _player, _being, sealedPassage, noclipDistance, wingDistance);
        float tension = _being.CurrentState == Being.State.Chase
            ? 1f
            : Mathf.Clamp(1f - _player.GlobalPosition.DistanceTo(_being.Position) / 10f, 0f, 1f);
        _postFx.Update(delta, tension);
    }

    private void RefreshObjective()
    {
        if (_prologueWorld != null)
        {
            _hud.SetObjective(PrologueGoal());
        }
        else if (_stageBuilder != null)
        {
            _hud.SetObjective(Loc.T("Reach the freight lift at the end of the yellow line.",
                "Дойдите до грузового лифта в конце жёлтой дорожки."));
        }
        else if (_survival)
        {
            string best = SaveData.BestSurvival < 0f ? "--:--" : FormatTime(SaveData.BestSurvival);
            string en = $"Survival {FormatTime(_survivalTime)}  rooms {_survivalRooms.Count}  chases {_survivalChases}  best {best}";
            string ru = $"Выживание {FormatTime(_survivalTime)}  комнат {_survivalRooms.Count}  погонь {_survivalChases}  рекорд {best}";
            _hud.SetObjective(Loc.T(en, ru));
        }
        else if (_campaign != null)
        {
            _hud.SetObjective(_campaign.Objective());
        }
    }

    private static string FormatTime(float seconds)
    {
        int total = Mathf.Max(0, (int)seconds);
        return $"{total / 60:00}:{total % 60:00}";
    }

    private void HandleCue(string cue)
    {
        if (cue == "voice")
        {
            _audio.PlayGreeter();
            return;
        }
        _audio.PlayCue(cue);
    }

    private void HandleCaught()
    {
        _caught = true;
        UpdateInputState();
        _audio.PlayCue("deny");
        if (_survival)
        {
            SaveData.RecordSurvival(_survivalTime);
            _cloud?.SubmitSurvival(_survivalTime, _survivalRooms.Count, _survivalChases);
            _hud.ShowEnding(Loc.T("SURVIVAL ENDED", "ВЫЖИВАНИЕ ЗАВЕРШЕНО"),
                Loc.T($"Time {FormatTime(_survivalTime)}  rooms {_survivalRooms.Count}  chases {_survivalChases}\nBest {FormatTime(SaveData.BestSurvival)}",
                    $"Время {FormatTime(_survivalTime)}  комнат {_survivalRooms.Count}  погонь {_survivalChases}\nРекорд {FormatTime(SaveData.BestSurvival)}"));
        }
        else
        {
            _audio.Caption(Loc.T("It catches you.", "Оно настигает вас."), 2f);
            _hud.ShowEnding(Loc.T("IT FOUND YOU", "ВАС НАШЛИ"),
                Loc.T("The tall figure catches you in the yellow halls. It does not let go.",
                    "Высокая фигура настигает вас в жёлтых коридорах. Она не отпускает."));
        }
    }

    private void BuildEnvironment(bool stage = false, bool prologue = false)
    {
        var bg = prologue ? new Color("#0b0e12") : stage ? new Color("#1b2628") : new Color("#16140e");
        var env = new Godot.Environment
        {
            BackgroundMode = Godot.Environment.BGMode.Color,
            BackgroundColor = bg,
            AmbientLightSource = Godot.Environment.AmbientSource.Color,
            AmbientLightColor = prologue ? new Color("#b9c6d6") : stage ? new Color("#c8ecff") : new Color("#fff2c8"),
            AmbientLightEnergy = prologue ? 0.42f : stage ? 0.85f : 0.2f,
            FogEnabled = true,
            FogMode = Godot.Environment.FogModeEnum.Exponential,
            FogDensity = prologue ? 0.012f : stage ? 0.072f : 0.038f,
            FogLightColor = bg,
            FogLightEnergy = 1f,
            FogSunScatter = 0f,
            TonemapMode = Godot.Environment.ToneMapper.Aces,
            TonemapExposure = prologue ? 1.08f : stage ? 1.15f : 1.03f,
            GlowEnabled = true,
            GlowIntensity = 0.55f,
            GlowStrength = 1.0f,
            GlowBloom = 0.15f,
            GlowHdrThreshold = 0.86f,
            GlowHdrScale = 1f,
            GlowBlendMode = Godot.Environment.GlowBlendModeEnum.Additive,
            SsaoEnabled = true,
            SsaoRadius = 1.1f,
            SsaoIntensity = 1.4f,
        };
        // Soft neutral radiance for metal and wet PBR surfaces, like RoomEnvironment in the web build.
        var skyMat = new ProceduralSkyMaterial
        {
            SkyTopColor = prologue ? new Color("#5b6a7c") : stage ? new Color("#7d8a8f") : new Color("#93886c"),
            SkyHorizonColor = prologue ? new Color("#9fb0c4") : stage ? new Color("#c8d4d6") : new Color("#d8c9a0"),
            GroundHorizonColor = prologue ? new Color("#59636b") : stage ? new Color("#6a7476") : new Color("#6e644c"),
            GroundBottomColor = prologue ? new Color("#343b40") : stage ? new Color("#3c4445") : new Color("#3e3729"),
            SkyEnergyMultiplier = prologue ? 0.6f : stage ? 0.85f : 0.5f,
            GroundEnergyMultiplier = 0.45f,
            SunAngleMax = 30f,
        };
        env.Sky = new Sky { SkyMaterial = skyMat, RadianceSize = Sky.RadianceSizeEnum.Size128 };
        env.ReflectedLightSource = Godot.Environment.ReflectionSource.Sky;
        _env = env;
        var worldEnv = new WorldEnvironment { Environment = env };
        AddChild(worldEnv);
    }

    private async void CaptureScreenshot(string path)
    {
        await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
        await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
        await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
        using var image = GetViewport().GetTexture().GetImage();
        var result = image.SavePng(path);
        if (result == Error.Ok) GD.Print($"Screenshot saved: {path}");
        else GD.PushError($"Could not save screenshot to {path}: {result}");
        Quit(result == Error.Ok ? 0 : 1);
    }

    private async void Quit(int exitCode = 0)
    {
        SetProcess(false);
        _audio.StopAll();
        // Keep the mixer alive briefly so it can retire the stopped MP3 playbacks.
        var tree = GetTree();
        await ToSignal(tree.CreateTimer(0.1), SceneTreeTimer.SignalName.Timeout);
        tree.Quit(exitCode);
    }
}
